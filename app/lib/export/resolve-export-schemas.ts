import type { SupabaseClient } from "@supabase/supabase-js";

import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";

export async function resolveExportSchemas(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    includeAllObjects: boolean;
    schemaIds: string[];
  },
): Promise<{ ok: true; schemas: CustomObjectSchemaListItem[] } | { ok: false; error: string }> {
  const listed = await listCustomObjectSchemasEnsuringDefaults(supabase, input.organizationId);
  if (listed.error) {
    return { ok: false, error: listed.error };
  }

  if (input.includeAllObjects) {
    return { ok: true, schemas: listed.data };
  }

  const idSet = new Set(input.schemaIds);
  const schemas = listed.data.filter((schema) => idSet.has(schema.id));
  if (schemas.length === 0) {
    return { ok: false, error: "Select at least one object to export." };
  }

  return { ok: true, schemas };
}
