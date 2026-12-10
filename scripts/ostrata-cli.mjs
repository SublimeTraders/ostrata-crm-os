#!/usr/bin/env node
/**
 * Ostrata CRM OS operator CLI.
 *
 * Commands: status | logs | update | backup | restore | create-admin | doctor | configure
 */

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, copyFileSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

function loadEnv() {
  /** @type {Record<string, string>} */
  const env = {};
  for (const name of [".env", ".env.local"]) {
    const path = resolve(ROOT, name);
    if (!existsSync(path)) continue;
    for (const line of readFileSync(path, "utf8").split(/\r?\n/)) {
      if (!line || line.trimStart().startsWith("#")) continue;
      const eq = line.indexOf("=");
      if (eq === -1) continue;
      const key = line.slice(0, eq).trim();
      let value = line.slice(eq + 1);
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (env[key] === undefined) env[key] = value;
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
  return env;
}

function which(bin) {
  const res = spawnSync("sh", ["-c", `command -v ${bin}`], { encoding: "utf8" });
  return res.status === 0 ? res.stdout.trim() : null;
}

function composeCmd() {
  if (which("docker")) {
    const probe = spawnSync("docker", ["compose", "version"], {
      encoding: "utf8",
      stdio: "pipe",
    });
    if (probe.status === 0) return { bin: "docker", prefix: ["compose"] };
  }
  if (which("docker-compose")) return { bin: "docker-compose", prefix: [] };
  return null;
}

function profileFromEnv(env) {
  const raw =
    env.COMPOSE_PROFILES ||
    process.env.COMPOSE_PROFILES ||
    env.OSTRATA_COMPOSE_PROFILE ||
    process.env.OSTRATA_COMPOSE_PROFILE ||
    "external";
  return raw.split(",")[0].trim() || "external";
}

function runCompose(composeArgs, opts = {}) {
  const compose = composeCmd();
  if (!compose) {
    console.error("error: Docker Compose not available");
    process.exit(1);
  }
  const profile = opts.profile;
  const args = [...compose.prefix];
  if (profile) args.push("--profile", profile);
  args.push(...composeArgs);
  const res = spawnSync(compose.bin, args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: opts.stdio ?? "inherit",
    env: process.env,
  });
  return res;
}

function usage() {
  console.log(`Ostrata CRM OS CLI

Usage: ostrata <command> [options]

Commands:
  status                 Show compose service status
  logs [service]         Tail logs (optional service name)
  update                 Pull images / git and recreate containers
  backup                 Run backup job (or pg_dump fallback)
  restore <file>         Restore from a backup archive
  create-admin           Bootstrap a platform admin user
  doctor                 Run diagnostics
  configure              Re-run install wizard (config only)

Global:
  --help, -h             Show this help
`);
}

async function cmdStatus(env) {
  const profile = profileFromEnv(env);
  console.log(`Profile: ${profile}\n`);
  const res = runCompose(["ps"], { profile });
  process.exit(res.status ?? 1);
}

async function cmdLogs(env, argv) {
  const profile = profileFromEnv(env);
  const service = argv[0];
  const args = ["logs", "-f", "--tail", "200"];
  if (service) args.push(service);
  const res = runCompose(args, { profile });
  process.exit(res.status ?? 1);
}

async function cmdUpdate(env) {
  const profile = profileFromEnv(env);
  console.log("== git pull ==");
  if (existsSync(resolve(ROOT, ".git"))) {
    spawnSync("git", ["pull", "--ff-only"], { cwd: ROOT, stdio: "inherit" });
  }
  console.log("\n== compose pull ==");
  runCompose(["pull"], { profile });
  console.log("\n== compose up ==");
  const res = runCompose(["up", "-d"], { profile });
  if (res.status === 0) {
    console.log("\nUpdate complete. Run: ostrata doctor");
  }
  process.exit(res.status ?? 1);
}

async function cmdBackup(env) {
  const backupDir = resolve(ROOT, "backups");
  mkdirSync(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const out = join(backupDir, `ostrata-backup-${stamp}`);

  // Prefer a compose service named "backup" if defined.
  const compose = composeCmd();
  if (compose) {
    const cfg = spawnSync(
      compose.bin,
      [...compose.prefix, "config", "--services"],
      { cwd: ROOT, encoding: "utf8", stdio: "pipe" },
    );
    if (cfg.status === 0 && cfg.stdout.split(/\s+/).includes("backup")) {
      console.log("Running compose backup service…");
      const res = runCompose(["run", "--rm", "backup"], {
        profile: profileFromEnv(env),
      });
      process.exit(res.status ?? 1);
    }
  }

  // Fallback: copy .env + attempt pg_dump from postgres service.
  mkdirSync(out, { recursive: true });
  if (existsSync(resolve(ROOT, ".env"))) {
    copyFileSync(resolve(ROOT, ".env"), join(out, ".env"));
  }
  const dump = runCompose(
    [
      "exec",
      "-T",
      "db",
      "pg_dump",
      "-U",
      process.env.POSTGRES_USER || "postgres",
      process.env.POSTGRES_DB || "postgres",
    ],
    { profile: profileFromEnv(env), stdio: ["ignore", "pipe", "inherit"] },
  );
  if (dump.status === 0 && dump.stdout) {
    const { writeFileSync } = await import("node:fs");
    writeFileSync(join(out, "database.sql"), dump.stdout);
    console.log(`Wrote ${join(out, "database.sql")}`);
  } else {
    console.warn(
      "No db service dump (expected for Supabase Cloud). Copied .env only — dump your Supabase project from the dashboard or use official backups.",
    );
  }
  console.log(`Backup folder: ${out}`);
  console.log("See docs/operations/backups-restore.md");
}

async function cmdRestore(env, argv) {
  const file = argv[0];
  if (!file) {
    console.error("usage: ostrata restore <backup-dir-or-sql>");
    process.exit(1);
  }
  const target = resolve(process.cwd(), file);
  if (!existsSync(target)) {
    console.error(`error: not found: ${target}`);
    process.exit(1);
  }

  let sqlPath = target;
  if (!target.endsWith(".sql")) {
    const candidate = join(target, "database.sql");
    if (existsSync(candidate)) sqlPath = candidate;
    else {
      console.error("error: expected a .sql file or a directory containing database.sql");
      process.exit(1);
    }
  }

  console.warn("Restoring will overwrite database data. Ctrl+C to abort (5s)…");
  await new Promise((r) => setTimeout(r, 5000));

  const sql = readFileSync(sqlPath);
  const compose = composeCmd();
  if (!compose) {
    console.error("error: Docker Compose required for restore");
    process.exit(1);
  }
  const res = spawnSync(
    compose.bin,
    [
      ...compose.prefix,
      "--profile",
      profileFromEnv(env),
      "exec",
      "-T",
      "db",
      "psql",
      "-U",
      process.env.POSTGRES_USER || "postgres",
      "-d",
      process.env.POSTGRES_DB || "postgres",
    ],
    { cwd: ROOT, input: sql, stdio: ["pipe", "inherit", "inherit"] },
  );
  process.exit(res.status ?? 1);
}

async function cmdCreateAdmin(argv) {
  const res = spawnSync(
    process.execPath,
    [resolve(ROOT, "scripts/bootstrap-admin.mjs"), ...argv],
    { cwd: ROOT, stdio: "inherit", env: process.env },
  );
  process.exit(res.status ?? 1);
}

async function cmdDoctor(env) {
  console.log("Ostrata doctor\n");
  const checks = [];

  checks.push(["docker", Boolean(which("docker"))]);
  checks.push(["compose", Boolean(composeCmd())]);
  checks.push([".env", existsSync(resolve(ROOT, ".env"))]);
  checks.push([
    "NEXT_PUBLIC_SITE_URL",
    Boolean(env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL),
  ]);
  checks.push([
    "NEXT_PUBLIC_SUPABASE_URL",
    Boolean(env.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL),
  ]);
  checks.push([
    "SUPABASE_SERVICE_ROLE_KEY",
    Boolean(env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY),
  ]);
  checks.push([
    "CRON_SECRET",
    Boolean(env.CRON_SECRET || process.env.CRON_SECRET),
  ]);
  checks.push([
    "INTEGRATION_TOKEN_ENCRYPTION_KEY",
    Boolean(
      env.INTEGRATION_TOKEN_ENCRYPTION_KEY ||
        process.env.INTEGRATION_TOKEN_ENCRYPTION_KEY,
    ),
  ]);

  const site = (env.NEXT_PUBLIC_SITE_URL || process.env.NEXT_PUBLIC_SITE_URL || "").replace(
    /\/$/,
    "",
  );
  let healthOk = false;
  if (site) {
    try {
      const res = await fetch(`${site}/api/health`, {
        signal: AbortSignal.timeout(8000),
      });
      healthOk = res.ok;
      const body = await res.text();
      console.log(`Health ${res.status}: ${body.slice(0, 300)}\n`);
    } catch (err) {
      console.log(`Health: unreachable (${err instanceof Error ? err.message : err})\n`);
    }
  }
  checks.push(["/api/health", healthOk]);

  if (composeCmd()) {
    const ps = runCompose(["ps"], {
      profile: profileFromEnv(env),
      stdio: "pipe",
    });
    if (ps.stdout) console.log(ps.stdout);
  }

  let failed = 0;
  for (const [name, ok] of checks) {
    console.log(`${ok ? "✓" : "✗"} ${name}`);
    if (!ok) failed += 1;
  }

  console.log(
    `\nEmail provider: ${env.EMAIL_PROVIDER || process.env.EMAIL_PROVIDER || "(default/console)"}`,
  );
  console.log(`Compose profile: ${profileFromEnv(env)}`);
  console.log(`Docs: docs/troubleshooting.md`);

  // Machine-readable block for GitHub bug reports
  console.log("\n--- ostrata doctor (paste into bug reports) ---");
  console.log(
    JSON.stringify(
      {
        profile: profileFromEnv(env),
        siteUrlSet: Boolean(site),
        healthOk,
        emailProvider: env.EMAIL_PROVIDER || process.env.EMAIL_PROVIDER || null,
        failed,
      },
      null,
      2,
    ),
  );
  console.log("--- end ---");

  process.exit(failed > 0 ? 1 : 0);
}

async function cmdConfigure(argv) {
  const res = spawnSync(
    process.execPath,
    [resolve(ROOT, "scripts/install.mjs"), "--skip-start", ...argv],
    { cwd: ROOT, stdio: "inherit", env: process.env },
  );
  process.exit(res.status ?? 1);
}

async function main() {
  const argv = process.argv.slice(2);
  const cmd = argv[0];
  if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "help") {
    usage();
    process.exit(cmd ? 0 : 1);
  }

  process.chdir(ROOT);
  const env = loadEnv();
  const rest = argv.slice(1);

  switch (cmd) {
    case "status":
      await cmdStatus(env);
      break;
    case "logs":
      await cmdLogs(env, rest);
      break;
    case "update":
      await cmdUpdate(env);
      break;
    case "backup":
      await cmdBackup(env);
      break;
    case "restore":
      await cmdRestore(env, rest);
      break;
    case "create-admin":
      await cmdCreateAdmin(rest);
      break;
    case "doctor":
      await cmdDoctor(env);
      break;
    case "configure":
      await cmdConfigure(rest);
      break;
    default:
      console.error(`Unknown command: ${cmd}`);
      usage();
      process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
