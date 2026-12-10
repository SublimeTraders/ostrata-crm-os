#!/usr/bin/env node
/**
 * Generate / merge self-host secrets into .env (mode 0600).
 *
 *   node scripts/generate-secrets.mjs [--force] [--out path]
 *
 * Never overwrites existing non-empty values unless --force.
 * Note: do not use a flag named --env-file (Node.js steals that option).
 *
 * Produces:
 *   POSTGRES_PASSWORD, JWT_SECRET, ANON_KEY, SERVICE_ROLE_KEY,
 *   NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
 *   CRON_SECRET, INTEGRATION_TOKEN_ENCRYPTION_KEY
 */

import { createHmac, randomBytes } from "node:crypto";
import {
  chmodSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OSS_ROOT = resolve(__dirname, "..");

function parseArgs(argv) {
  const out = { force: false, envFile: join(OSS_ROOT, ".env") };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--force") out.force = true;
    else if (a === "--out" || a === "--dotenv") {
      out.envFile = resolve(argv[++i]);
    } else if (a.startsWith("--out=")) {
      out.envFile = resolve(a.slice("--out=".length));
    } else if (a === "--help" || a === "-h") {
      console.log(
        "Usage: node scripts/generate-secrets.mjs [--force] [--out path]"
      );
      process.exit(0);
    } else {
      console.error(`Unknown arg: ${a}`);
      process.exit(1);
    }
  }
  return out;
}

function b64url(buf) {
  return Buffer.from(buf)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function randomUrlSafe(bytes) {
  return b64url(randomBytes(bytes));
}

/** Standard Supabase-shaped HS256 JWT (role claim). */
function signSupabaseJwt(secret, role, expiresInSeconds = 60 * 60 * 24 * 365 * 10) {
  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const payload = {
    role,
    iss: "supabase",
    iat: now,
    exp: now + expiresInSeconds,
  };
  const h = b64url(JSON.stringify(header));
  const p = b64url(JSON.stringify(payload));
  const data = `${h}.${p}`;
  const sig = createHmac("sha256", secret).update(data).digest();
  return `${data}.${b64url(sig)}`;
}

function parseEnvFile(text) {
  /** @type {Map<string, { key: string, value: string, hasValue: boolean }>} */
  const map = new Map();
  const lines = text.split(/\r?\n/);
  const order = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      order.push({ type: "raw", raw });
      continue;
    }
    const eq = raw.indexOf("=");
    if (eq === -1) {
      order.push({ type: "raw", raw });
      continue;
    }
    const key = raw.slice(0, eq).trim();
    let value = raw.slice(eq + 1);
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    const hasValue = value.length > 0;
    map.set(key, { key, value, hasValue });
    order.push({ type: "kv", key });
  }
  return { map, order };
}

function serializeEnv(map, order, appendedKeys) {
  const seen = new Set();
  const out = [];
  for (const item of order) {
    if (item.type === "raw") {
      out.push(item.raw);
      continue;
    }
    const entry = map.get(item.key);
    if (!entry) continue;
    seen.add(item.key);
    out.push(`${entry.key}=${entry.value}`);
  }
  for (const key of appendedKeys) {
    if (seen.has(key)) continue;
    const entry = map.get(key);
    if (!entry) continue;
    out.push(`${entry.key}=${entry.value}`);
  }
  if (out.length === 0 || out[out.length - 1] !== "") out.push("");
  return out.join("\n");
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const existingText = existsSync(args.envFile)
    ? readFileSync(args.envFile, "utf8")
    : "";
  const { map, order } = parseEnvFile(existingText);
  /** @type {string[]} */
  const appendedKeys = [];

  const hasNonEmpty = (key) => {
    const e = map.get(key);
    return Boolean(e && e.hasValue && e.value.trim() !== "");
  };

  const put = (key, value) => {
    const existed = map.has(key);
    map.set(key, { key, value, hasValue: true });
    if (!existed && !order.some((o) => o.type === "kv" && o.key === key)) {
      appendedKeys.push(key);
    }
  };

  const ensure = (key, factory) => {
    if (!args.force && hasNonEmpty(key)) return map.get(key).value;
    const value = typeof factory === "function" ? factory() : factory;
    put(key, value);
    return value;
  };

  const postgresPassword = ensure("POSTGRES_PASSWORD", () => randomUrlSafe(24));
  const jwtSecret = ensure("JWT_SECRET", () => randomUrlSafe(48));

  // Always derive JWT API keys from the active JWT_SECRET when missing or --force.
  const anonKey = ensure("ANON_KEY", () => signSupabaseJwt(jwtSecret, "anon"));
  const serviceKey = ensure("SERVICE_ROLE_KEY", () =>
    signSupabaseJwt(jwtSecret, "service_role")
  );
  // If JWT_SECRET was force-rotated, also rotate role JWTs even if ensure short-circuited oddly.
  if (args.force) {
    put("ANON_KEY", signSupabaseJwt(jwtSecret, "anon"));
    put("SERVICE_ROLE_KEY", signSupabaseJwt(jwtSecret, "service_role"));
  }

  const finalAnon = map.get("ANON_KEY").value;
  const finalService = map.get("SERVICE_ROLE_KEY").value;
  ensure("NEXT_PUBLIC_SUPABASE_ANON_KEY", () => finalAnon);
  ensure("SUPABASE_SERVICE_ROLE_KEY", () => finalService);
  if (args.force) {
    put("NEXT_PUBLIC_SUPABASE_ANON_KEY", finalAnon);
    put("SUPABASE_SERVICE_ROLE_KEY", finalService);
  }

  ensure("CRON_SECRET", () => randomUrlSafe(32));
  ensure("INTEGRATION_TOKEN_ENCRYPTION_KEY", () =>
    randomBytes(32).toString("hex")
  );
  ensure("POSTGRES_DB", "postgres");
  ensure("POSTGRES_USER", "postgres");
  ensure("COMPOSE_PROFILES", "external");

  if (!hasNonEmpty("DATABASE_URL")) {
    put(
      "DATABASE_URL",
      `postgresql://postgres:${postgresPassword}@db:5432/postgres`
    );
  }

  // Silence unused when not force path
  void anonKey;
  void serviceKey;

  const text = serializeEnv(map, order, appendedKeys);
  writeFileSync(args.envFile, text, "utf8");
  try {
    chmodSync(args.envFile, 0o600);
  } catch {
    // ignore on platforms without chmod
  }

  console.log(`Wrote secrets to ${args.envFile} (mode 0600 when supported).`);
  console.log(
    args.force
      ? "(--force: existing values were replaced)"
      : "(existing non-empty values were preserved)"
  );
  console.log(
    "Tip: COMPOSE_PROFILES=external is the recommended v0.1 happy path."
  );
}

main();
