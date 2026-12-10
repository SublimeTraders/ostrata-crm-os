/**
 * Grant platform admin access to an existing auth user (password or Google).
 *
 * Usage (from ostrata/):
 *   node ./scripts/grant-platform-admin.mjs you@gmail.com
 *   PLAYWRIGHT_PLATFORM_ADMIN_EMAIL=you@gmail.com node ./scripts/grant-platform-admin.mjs
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** Keep in sync with FULL_PLATFORM_ADMIN_PERMISSIONS in lib/admin/platform-admin-permissions.ts */
const FULL_PLATFORM_ADMIN_PERMISSIONS = {
  organizations: true,
  accounts: true,
  pricing: true,
  feedback: true,
  seo: true,
  aiPrompts: true,
  communications: true,
  admins: true,
};

function loadEnvLocal() {
  const path = resolve(process.cwd(), ".env.local");
  try {
    const raw = readFileSync(path, "utf8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    console.warn("No .env.local found; using process environment.");
  }
}

async function findAuthUserByEmail(supabase, email) {
  const target = email.trim().toLowerCase();
  let page = 1;
  for (;;) {
    const { data, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: 200,
    });
    if (error) {
      throw error;
    }
    const batch = data.users ?? [];
    const match = batch.find((user) => (user.email ?? "").toLowerCase() === target);
    if (match) {
      return match;
    }
    if (batch.length < 200) {
      return null;
    }
    page += 1;
  }
}

async function main() {
  loadEnvLocal();

  const email =
    process.argv[2]?.trim() ||
    process.env.PLAYWRIGHT_PLATFORM_ADMIN_EMAIL?.trim() ||
    process.env.PLAYWRIGHT_TEST_EMAIL?.trim();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!email) {
    console.error("Usage: node ./scripts/grant-platform-admin.mjs <email>");
    console.error("Or set PLAYWRIGHT_PLATFORM_ADMIN_EMAIL in .env.local");
    process.exit(1);
  }

  if (!url || !key) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    process.exit(1);
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const user = await findAuthUserByEmail(supabase, email);
  if (!user) {
    console.error(`No auth user found for ${email}.`);
    console.error("Sign in once with Google (or email) on localhost so Supabase creates the user.");
    process.exit(1);
  }

  const providers = (user.app_metadata?.providers ?? []).join(", ") || "unknown";
  const { error } = await supabase.from("platform_admins").upsert(
    {
      user_id: user.id,
      permissions: FULL_PLATFORM_ADMIN_PERMISSIONS,
    },
    { onConflict: "user_id" },
  );

  if (error) {
    console.error("Could not grant platform admin:", error.message);
    process.exit(1);
  }

  console.log(`Granted platform admin to ${email}`);
  console.log(`  user_id: ${user.id}`);
  console.log(`  providers: ${providers}`);
  console.log("");
  console.log("Next:");
  console.log("  1. Sign in on http://localhost:3000 with that account");
  console.log("  2. Open /admin/organizations to confirm access");
  console.log("  3. For Playwright (Google): npm run test:e2e:platform-admin:google");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
