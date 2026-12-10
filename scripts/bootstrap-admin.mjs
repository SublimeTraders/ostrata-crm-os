#!/usr/bin/env node
/**
 * Create or confirm a Supabase Auth user and grant full platform admin.
 *
 * Requires env: NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY
 * (loaded from .env / .env.local if present).
 *
 * Uses the Auth Admin + PostgREST HTTP APIs (no npm dependency).
 *
 * Usage:
 *   node scripts/bootstrap-admin.mjs --email admin@example.com --password '...' [--instance-name "My CRM"]
 *   node scripts/bootstrap-admin.mjs --email admin@example.com --confirm-only
 */

import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

/**
 * Full platform admin permission set — keep in sync with private
 * lib/admin/platform-admin-permissions.ts FULL_PLATFORM_ADMIN_PERMISSIONS.
 */
export const FULL_PLATFORM_ADMIN_PERMISSIONS = {
  organizations: true,
  accounts: true,
  pricing: true,
  discountCodes: true,
  feedback: true,
  seo: true,
  blog: true,
  aiPrompts: true,
  communications: true,
  admins: true,
  aiCredits: true,
};

function loadEnvFiles() {
  for (const name of [".env", ".env.local", "app/.env.local"]) {
    const path = resolve(process.cwd(), name);
    if (!existsSync(path)) continue;
    const text = readFileSync(path, "utf8");
    for (const line of text.split(/\r?\n/)) {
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
      if (process.env[key] === undefined) {
        process.env[key] = value;
      }
    }
  }
}

function parseArgs(argv) {
  const out = {
    email: null,
    password: null,
    instanceName: "Ostrata",
    confirmOnly: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--email") out.email = argv[++i];
    else if (a === "--password") out.password = argv[++i];
    else if (a === "--instance-name") out.instanceName = argv[++i];
    else if (a === "--confirm-only") out.confirmOnly = true;
    else if (a === "--help" || a === "-h") {
      console.log(`Usage:
  node scripts/bootstrap-admin.mjs --email <email> --password <password> [--instance-name Name]
  node scripts/bootstrap-admin.mjs --email <email> --confirm-only
`);
      process.exit(0);
    }
  }
  return out;
}

async function promptMissing(args) {
  if (args.email && (args.confirmOnly || args.password)) return args;
  if (!process.stdin.isTTY) {
    throw new Error("Missing --email / --password (non-interactive)");
  }
  const rl = createInterface({ input, output });
  try {
    if (!args.email) {
      args.email = (await rl.question("Admin email: ")).trim();
    }
    if (!args.confirmOnly && !args.password) {
      args.password = (await rl.question("Admin password (min 8 chars): ")).trim();
    }
  } finally {
    rl.close();
  }
  return args;
}

function serviceHeaders(serviceKey) {
  return {
    apikey: serviceKey,
    Authorization: `Bearer ${serviceKey}`,
    "Content-Type": "application/json",
  };
}

async function findUserByEmail(baseUrl, serviceKey, email) {
  let page = 1;
  const perPage = 200;
  for (;;) {
    const res = await fetch(
      `${baseUrl}/auth/v1/admin/users?page=${page}&per_page=${perPage}`,
      { headers: serviceHeaders(serviceKey) },
    );
    if (!res.ok) {
      throw new Error(`listUsers failed: ${res.status} ${await res.text()}`);
    }
    const data = await res.json();
    const users = data.users ?? data ?? [];
    const list = Array.isArray(users) ? users : [];
    const hit = list.find((u) => (u.email || "").toLowerCase() === email);
    if (hit) return hit;
    if (list.length < perPage) return null;
    page += 1;
    if (page > 50) return null;
  }
}

async function createUser(baseUrl, serviceKey, body) {
  const res = await fetch(`${baseUrl}/auth/v1/admin/users`, {
    method: "POST",
    headers: serviceHeaders(serviceKey),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`createUser failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

async function updateUser(baseUrl, serviceKey, userId, body) {
  const res = await fetch(`${baseUrl}/auth/v1/admin/users/${userId}`, {
    method: "PUT",
    headers: serviceHeaders(serviceKey),
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`updateUser failed: ${res.status} ${await res.text()}`);
  }
  return res.json();
}

async function upsertRow(baseUrl, serviceKey, table, row, onConflict) {
  const res = await fetch(
    `${baseUrl}/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`,
    {
      method: "POST",
      headers: {
        ...serviceHeaders(serviceKey),
        Prefer: "resolution=merge-duplicates,return=minimal",
      },
      body: JSON.stringify(row),
    },
  );
  if (!res.ok) {
    throw new Error(`${table} upsert failed: ${res.status} ${await res.text()}`);
  }
}

async function main() {
  loadEnvFiles();
  let args = parseArgs(process.argv.slice(2));
  args = await promptMissing(args);

  const email = (args.email || "").trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.error("error: valid --email is required");
    process.exit(1);
  }
  if (!args.confirmOnly && (!args.password || args.password.length < 8)) {
    console.error("error: --password must be at least 8 characters");
    process.exit(1);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()?.replace(/\/$/, "");
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) {
    console.error(
      "error: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required",
    );
    process.exit(1);
  }

  const now = new Date().toISOString();
  let userId;

  const existing = await findUserByEmail(url, key, email);
  if (existing) {
    userId = existing.id;
    if (!args.confirmOnly) {
      await updateUser(url, key, userId, {
        password: args.password,
        email_confirm: true,
      });
      console.log(`Updated password and confirmed email for ${email}`);
    } else {
      await updateUser(url, key, userId, { email_confirm: true });
      console.log(`Confirmed email for existing user ${email}`);
    }
  } else {
    if (args.confirmOnly) {
      console.error(`error: no user found for ${email}`);
      process.exit(1);
    }
    const data = await createUser(url, key, {
      email,
      password: args.password,
      email_confirm: true,
      user_metadata: {
        instance_name: args.instanceName,
        first_name: "Admin",
        last_name: String(args.instanceName).slice(0, 64),
      },
    });
    userId = data.id || data.user?.id;
    if (!userId) {
      console.error("error: createUser returned no user id", data);
      process.exit(1);
    }
    console.log(`Created user ${email} (${userId})`);
  }

  await upsertRow(
    url,
    key,
    "platform_admins",
    {
      user_id: userId,
      permissions: FULL_PLATFORM_ADMIN_PERMISSIONS,
      invited_by: null,
      updated_at: now,
    },
    "user_id",
  );

  await upsertRow(
    url,
    key,
    "profiles",
    { user_id: userId, status: "active", updated_at: now },
    "user_id",
  );

  console.log(`Granted full platform admin to ${email}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
