import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { bumpOrganizationSchemaVersion } from "@/lib/ai/schema-version";

/** Columns added by 20260517130000_custom_object_schema_metadata.sql */
export const SCHEMA_METADATA_SELECT =
  "id, name, api_name, created_by, created_at, updated_by, updated_at, schema_definition" as const;

export const SCHEMA_BASE_SELECT = "id, name, schema_definition" as const;

export function isMissingSchemaMetadataColumnError(message: string): boolean {
  return /column\s+[\w.]+\.(api_name|created_by|created_at|updated_by|updated_at)\s+does not exist/i.test(
    message,
  );
}

export function schemaMetadataAvailable(
  error: PostgrestError | null | undefined,
): boolean {
  if (!error) {
    return true;
  }
  return !isMissingSchemaMetadataColumnError(error.message);
}

let metadataColumnsCached: boolean | null = null;

/** Probes whether metadata columns exist on custom_object_schemas (caches positive results only). */
export async function hasCustomObjectSchemaMetadataColumns(
  supabase: SupabaseClient,
): Promise<boolean> {
  if (metadataColumnsCached === true) {
    return true;
  }

  const { error } = await supabase.from("custom_object_schemas").select("api_name").limit(0);

  const available = schemaMetadataAvailable(error);
  if (available) {
    metadataColumnsCached = true;
  }
  return available;
}

export function resetCustomObjectSchemaMetadataCache(): void {
  metadataColumnsCached = null;
}

export type CustomObjectSchemaInsertRow = {
  org_id: string;
  name: string;
  schema_definition: unknown;
  api_name?: string;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
};

/** Builds an insert for custom_object_schemas (call `.select()` on the result). */
export function buildCustomObjectSchemaInsert(
  supabase: SupabaseClient,
  row: CustomObjectSchemaInsertRow,
  hasMetadata: boolean,
) {
  const payload = hasMetadata
    ? row
    : {
        org_id: row.org_id,
        name: row.name,
        schema_definition: row.schema_definition,
      };

  return supabase.from("custom_object_schemas").insert(payload);
}

/** Inserts a schema row, omitting metadata columns when the migration has not been applied. */
export async function insertCustomObjectSchemaRow(
  supabase: SupabaseClient,
  row: CustomObjectSchemaInsertRow,
) {
  const hasMetadata = await hasCustomObjectSchemaMetadataColumns(supabase);
  return buildCustomObjectSchemaInsert(supabase, row, hasMetadata);
}

type SchemaRowPatch = {
  name?: string;
  schema_definition?: unknown;
  api_name?: string;
  updated_at?: string;
  updated_by?: string | null;
};

type SchemaRowUpdateOptions = {
  /** When set, the update matches only if `updated_at` still equals this value. */
  expectedUpdatedAt?: string | null;
};

/** Updates a schema row, omitting updated_at when metadata columns are unavailable. */
export async function updateCustomObjectSchemaRow(
  supabase: SupabaseClient,
  schemaId: string,
  organizationId: string,
  patch: SchemaRowPatch,
  options?: SchemaRowUpdateOptions,
): Promise<{ error: PostgrestError | null; matched: boolean }> {
  const hasMetadata = await hasCustomObjectSchemaMetadataColumns(supabase);

  if (hasMetadata) {
    let query = supabase
      .from("custom_object_schemas")
      .update(patch)
      .eq("id", schemaId)
      .eq("org_id", organizationId);

    const compareUpdatedAt = options && "expectedUpdatedAt" in options;
    if (compareUpdatedAt) {
      if (options.expectedUpdatedAt == null) {
        query = query.is("updated_at", null);
      } else {
        query = query.eq("updated_at", options.expectedUpdatedAt);
      }
      const result = await query.select("id");
      const matched = !result.error && Array.isArray(result.data) && result.data.length > 0;
      if (matched) {
        await bumpOrganizationSchemaVersion(supabase, organizationId);
      }
      return { error: result.error, matched };
    }

    const result = await query;
    if (!result.error) {
      await bumpOrganizationSchemaVersion(supabase, organizationId);
    }
    return { error: result.error, matched: !result.error };
  }

  // Base columns always exist; metadata columns (api_name, timestamps, …) may not.
  const payload: Record<string, unknown> = {};
  if (patch.name != null) {
    payload.name = patch.name;
  }
  if (patch.schema_definition != null) {
    payload.schema_definition = patch.schema_definition;
  }

  if (Object.keys(payload).length === 0) {
    return { error: null, matched: true };
  }

  const result = await supabase
    .from("custom_object_schemas")
    .update(payload)
    .eq("id", schemaId)
    .eq("org_id", organizationId);

  if (!result.error) {
    await bumpOrganizationSchemaVersion(supabase, organizationId);
  }

  return { error: result.error, matched: !result.error };
}
