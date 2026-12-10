#!/usr/bin/env node
/**
 * Ostrata CRM OS interactive installer.
 *
 * Usage:
 *   node scripts/install.mjs
 *   node scripts/install.mjs --non-interactive --env-file ./my.env
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";
import { createRequire } from "node:module";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DEFAULT_PORTS = [80, 443, 3000];

function parseArgs(argv) {
  const out = {
    nonInteractive: false,
    envFile: null,
    skipStart: false,
    profile: null,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--non-interactive") out.nonInteractive = true;
    else if (a === "--env-file" || a === "--dotenv") out.envFile = argv[++i];
    else if (a === "--skip-start") out.skipStart = true;
    else if (a === "--profile") out.profile = argv[++i];
    else if (a === "--help" || a === "-h") {
      console.log(`Ostrata CRM OS installer

Usage:
  node scripts/install.mjs
  node scripts/install.mjs --non-interactive --env-file path/to.env [--profile external|bundled] [--skip-start]

Options:
  --non-interactive   Do not prompt; require --env-file (or existing .env)
  --env-file PATH     Copy this file to ./.env before start (alias: --dotenv)
  --profile NAME      Compose profile: external (default) or bundled
  --skip-start        Write config only; do not docker compose up
`);
      process.exit(0);
    }
  }
  return out;
}

function run(cmd, args, opts = {}) {
  const res = spawnSync(cmd, args, {
    cwd: ROOT,
    encoding: "utf8",
    stdio: opts.stdio ?? "inherit",
    env: { ...process.env, ...opts.env },
  });
  return res;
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

function portLikelyFree(port) {
  // Best-effort: try binding via node net if available; else skip.
  try {
    const require = createRequire(import.meta.url);
    const net = require("node:net");
    return new Promise((resolvePromise) => {
      const server = net.createServer();
      server.once("error", () => resolvePromise(false));
      server.once("listening", () => {
        server.close(() => resolvePromise(true));
      });
      server.listen(port, "0.0.0.0");
    });
  } catch {
    return Promise.resolve(true);
  }
}

async function preflight() {
  console.log("\n== Preflight ==\n");
  const issues = [];

  if (!which("docker")) {
    issues.push("Docker is not installed or not on PATH.");
  } else {
    const info = spawnSync("docker", ["info"], { encoding: "utf8", stdio: "pipe" });
    if (info.status !== 0) {
      issues.push("Docker daemon is not reachable (is Docker Desktop / dockerd running?).");
    } else {
      console.log("✓ Docker");
    }
  }

  const compose = composeCmd();
  if (!compose) {
    issues.push("Docker Compose is not available (need `docker compose` or `docker-compose`).");
  } else {
    console.log(`✓ Compose (${compose.bin} ${compose.prefix.join(" ")})`);
  }

  for (const port of DEFAULT_PORTS) {
    const free = await portLikelyFree(port);
    if (!free) {
      console.log(`⚠ Port ${port} appears in use (may be fine if already running Ostrata).`);
    } else {
      console.log(`✓ Port ${port} looks free`);
    }
  }

  if (!existsSync(resolve(ROOT, "docker-compose.yml")) && !existsSync(resolve(ROOT, "compose.yaml"))) {
    console.log(
      "⚠ No docker-compose.yml / compose.yaml at repo root yet — start will fail until Compose is present.",
    );
  }

  if (issues.length) {
    for (const i of issues) console.error(`✗ ${i}`);
    process.exit(1);
  }
}

function parseEnvFile(path) {
  /** @type {Record<string, string>} */
  const env = {};
  if (!path || !existsSync(path)) return env;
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
    env[key] = value;
  }
  return env;
}

function serializeEnv(env) {
  const order = [
    "COMPOSE_PROFILES",
    "DOMAIN",
    "APP_URL",
    "NEXT_PUBLIC_SITE_URL",
    "NEXT_PUBLIC_SUPABASE_URL",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "DATABASE_URL",
    "CRON_SECRET",
    "INTEGRATION_TOKEN_ENCRYPTION_KEY",
    "EMAIL_PROVIDER",
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_USER",
    "SMTP_PASS",
    "SMTP_FROM",
    "BREVO_API_KEY",
    "BREVO_SENDER_EMAIL",
    "AI_GATEWAY_ENABLED",
    "AI_GATEWAY_API_KEY",
    "OPENAI_API_KEY",
    "ANTHROPIC_API_KEY",
    "GOOGLE_GENERATIVE_AI_API_KEY",
    "DASHSCOPE_API_KEY",
    "COMPOSIO_API_KEY",
    "TELEGRAM_BOT_TOKEN",
    "TELEGRAM_WEBHOOK_SECRET",
    "GOOGLE_INTEGRATIONS_CLIENT_ID",
    "GOOGLE_INTEGRATIONS_CLIENT_SECRET",
    "OSTRATA_EDITION",
    "SOURCE_CODE_URL",
  ];
  const keys = [...new Set([...order, ...Object.keys(env)])];
  const lines = [
    "# Generated by Ostrata CRM OS installer",
    `# ${new Date().toISOString()}`,
    "",
  ];
  for (const key of keys) {
    if (env[key] === undefined || env[key] === "") continue;
    lines.push(`${key}=${env[key]}`);
  }
  lines.push("");
  return lines.join("\n");
}

async function ask(rl, question, defaultValue = "") {
  const suffix = defaultValue !== "" ? ` [${defaultValue}]` : "";
  const answer = (await rl.question(`${question}${suffix}: `)).trim();
  return answer || defaultValue;
}

async function askChoice(rl, question, choices, defaultValue) {
  const label = choices.map((c) => (c === defaultValue ? `${c}*` : c)).join(" / ");
  for (;;) {
    const answer = (await ask(rl, `${question} (${label})`, defaultValue)).toLowerCase();
    const hit = choices.find((c) => c.toLowerCase() === answer);
    if (hit) return hit;
    console.log(`Please choose one of: ${choices.join(", ")}`);
  }
}

async function interactiveWizard() {
  const rl = createInterface({ input, output });
  /** @type {Record<string, string>} */
  const env = {
    OSTRATA_EDITION: "self_hosted",
    SOURCE_CODE_URL: "https://github.com/SublimeTraders/ostrata-crm-os",
  };

  try {
    console.log("\n== Deploy mode ==\n");
    console.log("  external — Supabase Cloud (recommended)");
    console.log("  bundled  — Postgres (and related services) via Compose\n");
    const mode = await askChoice(rl, "Mode", ["external", "bundled"], "external");
    env.COMPOSE_PROFILES = mode;

    console.log("\n== Public URL ==\n");
    const hostMode = await askChoice(rl, "Access", ["localhost", "domain"], "localhost");
    if (hostMode === "localhost") {
      env.DOMAIN = ":80";
      env.NEXT_PUBLIC_SITE_URL = await ask(rl, "Site URL", "http://localhost");
      env.APP_URL = "http://app:3000";
    } else {
      const domain = await ask(rl, "Domain (e.g. crm.example.com)");
      if (!domain) throw new Error("Domain is required");
      const host = domain.replace(/^https?:\/\//, "").replace(/\/$/, "");
      env.DOMAIN = host;
      const scheme = await askChoice(rl, "Scheme", ["https", "http"], "https");
      env.NEXT_PUBLIC_SITE_URL = `${scheme}://${host}`;
      env.APP_URL = "http://app:3000";
    }

    console.log("\n== Database / Supabase ==\n");
    if (mode === "external") {
      env.NEXT_PUBLIC_SUPABASE_URL = await ask(rl, "Supabase project URL");
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY = await ask(rl, "Supabase anon key");
      env.SUPABASE_SERVICE_ROLE_KEY = await ask(rl, "Supabase service role key");
      if (
        !env.NEXT_PUBLIC_SUPABASE_URL ||
        !env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
        !env.SUPABASE_SERVICE_ROLE_KEY
      ) {
        throw new Error("Supabase URL, anon key, and service role key are required for external mode");
      }
    } else {
      console.log("Bundled mode: Compose will provision Postgres; set Supabase-compatible URLs after start if needed.");
      env.NEXT_PUBLIC_SUPABASE_URL =
        env.NEXT_PUBLIC_SUPABASE_URL ||
        (await ask(rl, "App Supabase URL (Kong / API)", "http://localhost:8000"));
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY = await ask(
        rl,
        "Anon key (leave blank to fill later)",
        "",
      );
      env.SUPABASE_SERVICE_ROLE_KEY = await ask(
        rl,
        "Service role key (leave blank to fill later)",
        "",
      );
    }

    console.log("\n== Email ==\n");
    const email = await askChoice(
      rl,
      "Email provider",
      ["smtp", "brevo", "console", "skip"],
      "console",
    );
    if (email === "skip" || email === "console") {
      env.EMAIL_PROVIDER = "console";
    } else if (email === "smtp") {
      env.EMAIL_PROVIDER = "smtp";
      env.SMTP_HOST = await ask(rl, "SMTP host");
      env.SMTP_PORT = await ask(rl, "SMTP port", "587");
      env.SMTP_USER = await ask(rl, "SMTP user", "");
      env.SMTP_PASS = await ask(rl, "SMTP password", "");
      env.SMTP_FROM = await ask(rl, "From address", "Ostrata <noreply@example.com>");
    } else if (email === "brevo") {
      env.EMAIL_PROVIDER = "brevo";
      env.BREVO_API_KEY = await ask(rl, "Brevo API key");
      env.BREVO_SENDER_EMAIL = await ask(rl, "Brevo sender email");
    }

    console.log("\n== AI providers (optional) ==\n");
    const ai = await askChoice(rl, "Configure AI keys now?", ["skip", "yes"], "skip");
    if (ai === "yes") {
      env.OPENAI_API_KEY = await ask(rl, "OPENAI_API_KEY", "");
      env.ANTHROPIC_API_KEY = await ask(rl, "ANTHROPIC_API_KEY", "");
      env.GOOGLE_GENERATIVE_AI_API_KEY = await ask(rl, "GOOGLE_GENERATIVE_AI_API_KEY", "");
      env.DASHSCOPE_API_KEY = await ask(rl, "DASHSCOPE_API_KEY", "");
      const gw = await askChoice(rl, "Enable AI Gateway?", ["no", "yes"], "no");
      if (gw === "yes") {
        env.AI_GATEWAY_ENABLED = "1";
        env.AI_GATEWAY_API_KEY = await ask(rl, "AI_GATEWAY_API_KEY", "");
      }
    }

    console.log("\n== Integrations (optional, skipped by default) ==\n");
    const integ = await askChoice(rl, "Configure integrations?", ["skip", "yes"], "skip");
    if (integ === "yes") {
      env.COMPOSIO_API_KEY = await ask(rl, "COMPOSIO_API_KEY", "");
      env.TELEGRAM_BOT_TOKEN = await ask(rl, "TELEGRAM_BOT_TOKEN", "");
      env.TELEGRAM_WEBHOOK_SECRET = await ask(rl, "TELEGRAM_WEBHOOK_SECRET", "");
      env.GOOGLE_INTEGRATIONS_CLIENT_ID = await ask(rl, "GOOGLE_INTEGRATIONS_CLIENT_ID", "");
      env.GOOGLE_INTEGRATIONS_CLIENT_SECRET = await ask(
        rl,
        "GOOGLE_INTEGRATIONS_CLIENT_SECRET",
        "",
      );
    }

    return env;
  } finally {
    rl.close();
  }
}

function ensureSecrets(envPath) {
  // Use --out (not --env-file): Node.js may steal --env-file as its own flag.
  const res = run(
    process.execPath,
    [resolve(ROOT, "scripts/generate-secrets.mjs"), "--out", envPath],
    { stdio: "inherit" },
  );
  if (res.status !== 0) {
    throw new Error("generate-secrets failed");
  }
}

function startCompose(profile) {
  const compose = composeCmd();
  if (!compose) throw new Error("Docker Compose not available");
  const file = existsSync(resolve(ROOT, "docker-compose.yml"))
    ? "docker-compose.yml"
    : existsSync(resolve(ROOT, "compose.yaml"))
      ? "compose.yaml"
      : null;
  if (!file) {
    throw new Error("docker-compose.yml not found — add Compose files before starting");
  }
  console.log(`\n== Starting stack (profile: ${profile}) ==\n`);
  const args = [...compose.prefix, "--profile", profile, "up", "-d"];
  const res = run(compose.bin, args);
  if (res.status !== 0) {
    throw new Error("docker compose up failed");
  }
}

async function waitForHealth(siteUrl, timeoutMs = 180_000) {
  const base = siteUrl.replace(/\/$/, "");
  const healthUrl = `${base}/api/health`;
  console.log(`\n== Waiting for health: ${healthUrl} ==\n`);
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(healthUrl, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        console.log("✓ Health check passed");
        return true;
      }
      const body = await res.text();
      console.log(`… ${res.status} ${body.slice(0, 120)}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.log(`… ${msg}`);
    }
    await new Promise((r) => setTimeout(r, 4000));
  }
  console.warn("⚠ Timed out waiting for health — check `./ostrata logs` and `./ostrata doctor`");
  return false;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  process.chdir(ROOT);

  console.log("Ostrata CRM OS installer");
  console.log("Hosted alternative: https://ostrata.io\n");

  await preflight();

  /** @type {Record<string, string>} */
  let env = {};

  if (args.nonInteractive) {
    const source = args.envFile
      ? resolve(process.cwd(), args.envFile)
      : resolve(ROOT, ".env");
    if (!existsSync(source)) {
      console.error("error: --non-interactive requires --env-file or an existing .env");
      process.exit(1);
    }
    if (args.envFile) {
      copyFileSync(source, resolve(ROOT, ".env"));
      console.log(`Copied ${source} → .env`);
    }
    env = parseEnvFile(resolve(ROOT, ".env"));
    if (args.profile) env.COMPOSE_PROFILES = args.profile;
    if (!env.COMPOSE_PROFILES) env.COMPOSE_PROFILES = "external";
    if (!env.OSTRATA_EDITION) env.OSTRATA_EDITION = "self_hosted";
    if (!env.SOURCE_CODE_URL) {
      env.SOURCE_CODE_URL = "https://github.com/SublimeTraders/ostrata-crm-os";
    }
    if (!env.APP_URL) env.APP_URL = "http://app:3000";
    writeFileSync(resolve(ROOT, ".env"), serializeEnv(env), "utf8");
  } else {
    if (args.envFile && existsSync(resolve(process.cwd(), args.envFile))) {
      env = { ...parseEnvFile(resolve(process.cwd(), args.envFile)) };
      console.log(`Loaded defaults from ${args.envFile}`);
    }
    const wizardEnv = await interactiveWizard();
    env = { ...env, ...wizardEnv };
    writeFileSync(resolve(ROOT, ".env"), serializeEnv(env), "utf8");
    console.log("\nWrote .env");
  }

  ensureSecrets(resolve(ROOT, ".env"));
  env = parseEnvFile(resolve(ROOT, ".env"));

  const profile =
    args.profile ||
    (env.COMPOSE_PROFILES || "external").split(",")[0].trim() ||
    "external";
  const siteUrl = env.NEXT_PUBLIC_SITE_URL || "http://localhost";

  if (!args.skipStart) {
    startCompose(profile);
    await waitForHealth(siteUrl);
  }

  const setupUrl = `${siteUrl.replace(/\/$/, "")}/setup`;
  console.log(`
========================================================================
  Ostrata CRM OS is ready for initial setup.

  Open:  ${setupUrl}

  Or create an admin from the CLI:
    ./ostrata create-admin --email you@example.com

  Ops:
    ./ostrata status
    ./ostrata doctor
    ./ostrata logs

  Docs: docs/install/index.md
  Hosted: https://ostrata.io
========================================================================
`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
