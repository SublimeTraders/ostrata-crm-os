/**
 * One-time backfill: seed Contacts, Companies, Deals, Tasks for all existing workspaces.
 *
 * Usage (from ostrata/):
 *   npm run backfill:default-schemas
 */

import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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

function selectType(...options) {
  return `select: ${options.join(" · ")}`;
}

const DEFAULT_OBJECT_SCHEMAS = [
  {
    name: "Contacts",
    fields: [
      { name: "name", type: "text", required: true },
      { name: "email", type: "text", required: true },
      { name: "phone", type: "text", required: false },
      { name: "company", type: "text", required: false },
    ],
  },
  {
    name: "Companies",
    fields: [
      { name: "name", type: "text", required: true },
      { name: "website", type: "text", required: false },
      { name: "industry", type: "text", required: false },
      { name: "employee_count", type: "number", required: false },
    ],
  },
  {
    name: "Deals",
    fields: [
      { name: "name", type: "text", required: true },
      { name: "value", type: "number", required: false },
      {
        name: "stage",
        type: selectType(
          "Discovery",
          "Proposal",
          "Negotiation",
          "Closed Won",
          "Closed Lost",
        ),
        required: false,
      },
      { name: "close_date", type: "date", required: false },
      { name: "contact_name", type: "text", required: false },
      { name: "company_name", type: "text", required: false },
    ],
  },
  {
    name: "Tasks",
    fields: [
      { name: "title", type: "text", required: true },
      { name: "due_date", type: "date", required: false },
      { name: "status", type: selectType("Open", "In Progress", "Done"), required: false },
      { name: "priority", type: selectType("Low", "Medium", "High"), required: false },
      { name: "related_to", type: "text", required: false },
    ],
  },
];

async function dedupeCustomObjectSchemasForOrg(supabase, organizationId) {
  const { data: schemas, error: listError } = await supabase
    .from("custom_object_schemas")
    .select("id, name")
    .eq("org_id", organizationId)
    .order("id", { ascending: true });

  if (listError) {
    return { ok: false, error: listError.message, removed: 0 };
  }

  const keeperByName = new Map();
  const duplicateIds = [];

  for (const row of schemas ?? []) {
    const keeper = keeperByName.get(row.name);
    if (!keeper) {
      keeperByName.set(row.name, row.id);
      continue;
    }
    duplicateIds.push({ id: row.id, keeperId: keeper });
  }

  for (const { id, keeperId } of duplicateIds) {
    await supabase.from("custom_records").update({ schema_id: keeperId }).eq("schema_id", id);
    const { error } = await supabase.from("custom_object_schemas").delete().eq("id", id);
    if (error) return { ok: false, error: error.message, removed: 0 };
  }

  return { ok: true, removed: duplicateIds.length };
}

async function seedDefaultObjectSchemas(supabase, organizationId) {
  const dedupe = await dedupeCustomObjectSchemasForOrg(supabase, organizationId);
  if (!dedupe.ok) {
    return { ok: false, error: dedupe.error, inserted: 0 };
  }

  const { data: existing, error: lookupError } = await supabase
    .from("custom_object_schemas")
    .select("name")
    .eq("org_id", organizationId);

  if (lookupError) {
    return { ok: false, error: lookupError.message, inserted: 0 };
  }

  const existingNames = new Set((existing ?? []).map((row) => row.name));
  const rows = DEFAULT_OBJECT_SCHEMAS.filter((schema) => !existingNames.has(schema.name)).map(
    (schema) => ({
      org_id: organizationId,
      name: schema.name,
      schema_definition: schema.fields,
    }),
  );

  if (rows.length === 0) {
    return { ok: true, inserted: 0 };
  }

  const { error: insertError } = await supabase.from("custom_object_schemas").insert(rows);
  if (insertError) {
    return { ok: false, error: insertError.message, inserted: 0 };
  }

  return { ok: true, inserted: rows.length, removed: dedupe.removed };
}

async function main() {
  loadEnvLocal();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
    process.exit(1);
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: organizations, error: orgError } = await supabase
    .from("organizations")
    .select("id, name")
    .order("created_at", { ascending: true });

  if (orgError) {
    console.error("Could not load organizations:", orgError.message);
    process.exit(1);
  }

  if (!organizations?.length) {
    console.log("No organizations to backfill.");
    process.exit(0);
  }

  let totalInserted = 0;
  let failures = 0;

  let totalRemoved = 0;

  for (const org of organizations) {
    const result = await seedDefaultObjectSchemas(supabase, org.id);
    if (!result.ok) {
      failures += 1;
      console.error(`✗ ${org.name} (${org.id}): ${result.error}`);
      continue;
    }
    totalInserted += result.inserted;
    totalRemoved += result.removed ?? 0;
    const parts = [];
    if (result.removed) parts.push(`removed ${result.removed} duplicate(s)`);
    if (result.inserted) parts.push(`inserted ${result.inserted} object(s)`);
    console.log(`✓ ${org.name}: ${parts.length ? parts.join(", ") : "already complete"}`);
  }

  console.log("");
  console.log(
    `Done. ${organizations.length} workspace(s), ${totalRemoved} duplicate(s) removed, ${totalInserted} schema row(s) inserted, ${failures} failure(s).`,
  );

  process.exit(failures > 0 ? 1 : 0);
}

main();
