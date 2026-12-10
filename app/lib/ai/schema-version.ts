import type { SupabaseClient } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

/** Bumps org schema_version and clears Pilot schema prompt cache after schema mutations. */
export async function bumpOrganizationSchemaVersion(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<void> {
  const { data: row, error: readError } = await supabase
    .from("organizations")
    .select("schema_version")
    .eq("id", organizationId)
    .maybeSingle();

  if (readError || !row) {
    console.error("[schema-version] bump read", readError);
    return;
  }

  const current =
    typeof row.schema_version === "number" && row.schema_version > 0
      ? row.schema_version
      : 1;

  const { error: updateError } = await supabase
    .from("organizations")
    .update({ schema_version: current + 1 })
    .eq("id", organizationId);

  if (updateError) {
    console.error("[schema-version] bump update", updateError);
    return;
  }

  await clearPilotSchemaContextCache(organizationId, supabase);
}

export async function clearPilotSchemaContextCache(
  organizationId: string,
  supabase?: SupabaseClient,
): Promise<void> {
  const client = supabase ?? createServiceRoleClient();
  const { error } = await client
    .from("pilot_schema_context_cache")
    .delete()
    .eq("organization_id", organizationId);

  if (error) {
    console.error("[schema-version] clear cache", error);
  }
}

export async function getOrganizationSchemaVersion(
  organizationId: string,
): Promise<number> {
  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("organizations")
    .select("schema_version")
    .eq("id", organizationId)
    .maybeSingle();

  if (error) {
    console.error("[schema-version] read", error);
    return 1;
  }

  const version = data?.schema_version;
  return typeof version === "number" && version > 0 ? version : 1;
}
