import type { SupabaseClient } from "@supabase/supabase-js";

import { toApiName } from "@/lib/workspace/api-name";
import { DEFAULT_OBJECT_SCHEMAS } from "@/lib/workspace/default-object-schemas";
import { dedupeCustomObjectSchemasForOrg } from "@/lib/workspace/dedupe-custom-object-schemas";
import { seedDefaultObjectSchemas } from "@/lib/workspace/seed-default-object-schemas";

export type BackfillDefaultObjectSchemasResult = {
  ok: boolean;
  organizationsProcessed: number;
  schemasInserted: number;
  failures: { organizationId: string; organizationName: string; error: string }[];
};

/** One-time (or repeatable) backfill: seed missing standard objects for every workspace. */
export async function backfillDefaultObjectSchemasForAllOrganizations(
  supabase: SupabaseClient,
): Promise<BackfillDefaultObjectSchemasResult> {
  const { data: organizations, error: orgError } = await supabase
    .from("organizations")
    .select("id, name")
    .order("created_at", { ascending: true });

  if (orgError) {
    return {
      ok: false,
      organizationsProcessed: 0,
      schemasInserted: 0,
      failures: [
        {
          organizationId: "",
          organizationName: "",
          error: orgError.message,
        },
      ],
    };
  }

  let schemasInserted = 0;
  const failures: BackfillDefaultObjectSchemasResult["failures"] = [];

  for (const org of organizations ?? []) {
    const dedupe = await dedupeCustomObjectSchemasForOrg(supabase, org.id);
    if (!dedupe.ok) {
      failures.push({
        organizationId: org.id,
        organizationName: org.name,
        error: dedupe.error,
      });
      continue;
    }

    const result = await seedDefaultObjectSchemas(supabase, org.id);
    if (!result.ok) {
      failures.push({
        organizationId: org.id,
        organizationName: org.name,
        error: result.error,
      });
      continue;
    }
    schemasInserted += result.inserted;
  }

  return {
    ok: failures.length === 0,
    organizationsProcessed: organizations?.length ?? 0,
    schemasInserted,
    failures,
  };
}

export function organizationMissingDefaultSchemas(
  schemaNames: readonly string[],
  schemaApiNames: readonly string[] = [],
): boolean {
  const presentNames = new Set(schemaNames);
  const presentApiNames = new Set(schemaApiNames);
  return DEFAULT_OBJECT_SCHEMAS.some(
    (schema) =>
      !presentNames.has(schema.name) && !presentApiNames.has(toApiName(schema.name)),
  );
}
