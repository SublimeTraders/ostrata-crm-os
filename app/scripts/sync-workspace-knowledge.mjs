#!/usr/bin/env node
/**
 * Sync workspace knowledge index.
 *
 * Usage:
 *   node scripts/sync-workspace-knowledge.mjs --org <organization-uuid> [--drive]
 */
import { createClient } from "@supabase/supabase-js";

const orgArgIndex = process.argv.indexOf("--org");
const organizationId = orgArgIndex >= 0 ? process.argv[orgArgIndex + 1] : null;
const driveOnly = process.argv.includes("--drive");

if (!organizationId) {
  console.error(
    "Usage: node scripts/sync-workspace-knowledge.mjs --org <organization-uuid> [--drive]",
  );
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim() ?? "http://localhost:3000";
const cronSecret = process.env.CRON_SECRET?.trim();

if (!url || !serviceKey) {
  console.error("Set NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(1);
}

if (driveOnly) {
  if (!cronSecret) {
    console.error("Set CRON_SECRET to trigger drive sync via API, or import sync module in a TS runner.");
    process.exit(1);
  }

  const response = await fetch(`${appUrl}/api/cron/sync-drive-knowledge`, {
    method: "GET",
    headers: {
      authorization: `Bearer ${cronSecret}`,
      "x-drive-sync-org": organizationId,
    },
  });

  console.log("Drive sync trigger status:", response.status);
  console.log(await response.text());
  process.exit(response.ok ? 0 : 1);
}

const supabase = createClient(url, serviceKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const { data: schemas, error: schemaError } = await supabase
  .from("custom_object_schemas")
  .select("id, name")
  .eq("organization_id", organizationId);

if (schemaError) {
  console.error("Could not load schemas:", schemaError.message);
  process.exit(1);
}

console.log(
  `Workspace ${organizationId}: ${schemas?.length ?? 0} schemas. Use --drive to bulk-index Google Drive for Pilot RAG.`,
);
