/**
 * Set Pilot AI model on all workspaces (organizations.ai_model).
 *
 * Usage (from ostrata/):
 *   npm run backfill:pilot-ai-model
 *   npm run backfill:pilot-ai-model -- --only-legacy-default
 *   npm run backfill:pilot-ai-model -- --only-legacy-qwen
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const TARGET_MODEL = "qwen3.6-flash";
const LEGACY_QWEN_MODELS = ["qwen-flash", "qwen-plus", "qwen-max", "qwen-turbo"];
const LEGACY_DEFAULT = "gpt-4o-mini";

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

async function main() {
  loadEnvLocal();
  const onlyLegacy = process.argv.includes("--only-legacy-default");
  const onlyLegacyQwen = process.argv.includes("--only-legacy-qwen");

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.");
    process.exit(1);
  }

  const supabase = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let query = supabase.from("organizations").select("id, name, ai_model");
  if (onlyLegacy) {
    query = query.eq("ai_model", LEGACY_DEFAULT);
  } else if (onlyLegacyQwen) {
    query = query.in("ai_model", LEGACY_QWEN_MODELS);
  }

  const { data: orgs, error: listError } = await query;
  if (listError) {
    console.error("Failed to list organizations:", listError.message);
    process.exit(1);
  }

  if (!orgs?.length) {
    console.log(
      onlyLegacy
        ? "No workspaces on legacy default."
        : onlyLegacyQwen
          ? "No workspaces on legacy Qwen model ids."
          : "No workspaces found.",
    );
    return;
  }

  const ids = orgs.map((o) => o.id);
  const { error: updateError } = await supabase
    .from("organizations")
    .update({ ai_model: TARGET_MODEL })
    .in("id", ids);

  if (updateError) {
    console.error("Failed to update organizations:", updateError.message);
    process.exit(1);
  }

  console.log(
    `Updated ${orgs.length} workspace(s) to ai_model=${TARGET_MODEL}` +
      (onlyLegacy ? ` (was ${LEGACY_DEFAULT})` : "") +
      (onlyLegacyQwen ? " (legacy Qwen ids)" : ""),
  );
  for (const org of orgs) {
    console.log(`  - ${org.name}: ${org.ai_model} → ${TARGET_MODEL}`);
  }
}

main();
