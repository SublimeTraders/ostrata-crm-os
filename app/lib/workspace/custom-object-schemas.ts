import type { SupabaseClient } from "@supabase/supabase-js";

import { ensureStandardViewsForOrg } from "@/lib/standard-views/ensure-standard-views";
import { toApiName } from "@/lib/workspace/api-name";
import { organizationMissingDefaultSchemas } from "@/lib/workspace/backfill-default-object-schemas";
import {
  hasCustomObjectSchemaMetadataColumns,
  SCHEMA_BASE_SELECT,
  SCHEMA_METADATA_SELECT,
} from "@/lib/workspace/custom-object-schema-columns";
import { dedupeCustomObjectSchemasForOrg } from "@/lib/workspace/dedupe-custom-object-schemas";
import { isStandardSchemaApiName } from "@/lib/workspace/schema-label-locale";
import { ensureDefaultObjectSchemasForOrg } from "@/lib/workspace/ensure-default-object-schemas";
import { patchDefaultObjectSchemaFields } from "@/lib/workspace/patch-default-object-schema-fields";
import { pruneLegacyContactsSchemaFields } from "@/lib/workspace/prune-contacts-schema-fields";
import { normalizeSelectFieldsForOrg } from "@/lib/workspace/normalize-select-fields";
import { parseSchemaDefinitionDocument } from "@/lib/workspace/schema-definition-document";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

export type CustomObjectSchemaListItem = {
  id: string;
  name: string;
  apiName: string;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  isDefault: boolean;
  attachmentsEnabled: boolean;
  fields: SchemaFieldDefinition[];
};

/** Default CRM objects (Contacts, Deals, …) cannot be deleted from Setup. */
export function isUserDeletableObject(schema: Pick<CustomObjectSchemaListItem, "isDefault">): boolean {
  return !schema.isDefault;
}

type SchemaRow = {
  id: string;
  name: string;
  api_name?: string | null;
  created_by?: string | null;
  created_at?: string | null;
  updated_by?: string | null;
  updated_at?: string | null;
  schema_definition: unknown;
};

function mapSchemaRow(row: SchemaRow): CustomObjectSchemaListItem {
  const apiName = row.api_name?.trim() || toApiName(row.name);
  const isDefault = isStandardSchemaApiName(apiName);
  const { fields, meta } = parseSchemaDefinitionDocument(row.schema_definition, {
    objectName: row.name,
    objectCreatedAt: row.created_at ?? undefined,
    objectUpdatedAt: row.updated_at ?? undefined,
  });

  const createdAt = row.created_at ?? meta?.createdAt ?? null;
  const updatedAt = row.updated_at ?? meta?.updatedAt ?? null;

  return {
    id: row.id,
    name: row.name,
    apiName,
    createdBy: row.created_by ?? meta?.createdBy ?? null,
    updatedBy: row.updated_by ?? meta?.updatedBy ?? null,
    createdAt,
    updatedAt,
    isDefault,
    attachmentsEnabled: meta?.attachmentsEnabled ?? true,
    fields,
  };
}

async function selectCustomObjectSchemas(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ data: SchemaRow[]; error: string | null }> {
  const hasMetadata = await hasCustomObjectSchemaMetadataColumns(supabase);

  if (hasMetadata) {
    const { data, error } = await supabase
      .from("custom_object_schemas")
      .select(SCHEMA_METADATA_SELECT)
      .eq("org_id", organizationId)
      .order("name", { ascending: true });

    if (error) {
      return { data: [], error: error.message };
    }

    return { data: (data ?? []) as SchemaRow[], error: null };
  }

  const { data, error } = await supabase
    .from("custom_object_schemas")
    .select(SCHEMA_BASE_SELECT)
    .eq("org_id", organizationId)
    .order("name", { ascending: true });

  if (error) {
    return { data: [], error: error.message };
  }

  return { data: (data ?? []) as SchemaRow[], error: null };
}

async function selectCustomObjectSchemaById(
  supabase: SupabaseClient,
  organizationId: string,
  schemaId: string,
): Promise<{ data: SchemaRow | null; error: string | null }> {
  const hasMetadata = await hasCustomObjectSchemaMetadataColumns(supabase);

  if (hasMetadata) {
    const { data, error } = await supabase
      .from("custom_object_schemas")
      .select(SCHEMA_METADATA_SELECT)
      .eq("org_id", organizationId)
      .eq("id", schemaId)
      .maybeSingle();

    if (error) {
      return { data: null, error: error.message };
    }

    return { data: (data as SchemaRow | null) ?? null, error: null };
  }

  const { data, error } = await supabase
    .from("custom_object_schemas")
    .select(SCHEMA_BASE_SELECT)
    .eq("org_id", organizationId)
    .eq("id", schemaId)
    .maybeSingle();

  if (error) {
    return { data: null, error: error.message };
  }

  return { data: (data as SchemaRow | null) ?? null, error: null };
}

/**
 * Raw schema list — performs NO field maintenance (prune/normalize/patch).
 * Use only where field definitions don't matter (e.g. API-name collision
 * checks). Record-facing read paths must use
 * {@link listCustomObjectSchemasEnsuringDefaults} or {@link getCustomObjectSchema}
 * so every caller sees the same maintained field set.
 */
export async function listCustomObjectSchemas(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ data: CustomObjectSchemaListItem[]; error: string | null }> {
  const { data, error } = await selectCustomObjectSchemas(supabase, organizationId);

  if (error) {
    return { data: [], error };
  }

  return { data: data.map(mapSchemaRow), error: null };
}

async function ensureDefaultSchemaMaintenance(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<void> {
  await pruneLegacyContactsSchemaFields(supabase, organizationId);
  await normalizeSelectFieldsForOrg(supabase, organizationId);
  await patchDefaultObjectSchemaFields(supabase, organizationId);
}

export async function getCustomObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  schemaId: string,
): Promise<{ data: CustomObjectSchemaListItem | null; error: string | null }> {
  await ensureDefaultSchemaMaintenance(supabase, organizationId);

  const { data, error } = await selectCustomObjectSchemaById(
    supabase,
    organizationId,
    schemaId,
  );

  if (error) {
    return { data: null, error };
  }

  if (!data) {
    return { data: null, error: null };
  }

  return { data: mapSchemaRow(data), error: null };
}

/**
 * Lists object schemas, backfilling standard objects when any default is missing
 * (covers workspaces created before default seeding existed).
 */
export async function listCustomObjectSchemasEnsuringDefaults(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ data: CustomObjectSchemaListItem[]; error: string | null }> {
  await pruneLegacyContactsSchemaFields(supabase, organizationId);
  await normalizeSelectFieldsForOrg(supabase, organizationId);

  let result = await listCustomObjectSchemas(supabase, organizationId);
  if (result.error) {
    return result;
  }

  const uniqueNames = [...new Set(result.data.map((s) => s.name))];
  const uniqueApiNames = [...new Set(result.data.map((s) => s.apiName))];
  const needsDedupe = uniqueNames.length !== result.data.length;
  const needsSeed = organizationMissingDefaultSchemas(uniqueNames, uniqueApiNames);

  if (needsDedupe || needsSeed) {
    await ensureDefaultObjectSchemasForOrg(organizationId, supabase);
    result = await listCustomObjectSchemas(supabase, organizationId);
    if (result.error) {
      return result;
    }
  }

  const patch = await patchDefaultObjectSchemaFields(supabase, organizationId);
  const { backfillOwnerFieldOnCustomObjects } = await import(
    "@/lib/workspace/backfill-owner-field-on-custom-objects"
  );
  await backfillOwnerFieldOnCustomObjects(supabase, organizationId);
  const { backfillRecordOwnersAndAssignees } = await import(
    "@/lib/workspace/user-lookup"
  );
  await backfillRecordOwnersAndAssignees(supabase, organizationId);

  if (patch.ok && patch.patched > 0) {
    const refreshed = await listCustomObjectSchemas(supabase, organizationId);
    await ensureStandardViewsForOrg(organizationId, supabase);
    return refreshed;
  }

  await ensureStandardViewsForOrg(organizationId, supabase);
  return result;
}

/** Repair duplicate object rows for one workspace (service role recommended). */
export async function repairCustomObjectSchemasForOrg(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ ok: boolean; error: string | null }> {
  const dedupe = await dedupeCustomObjectSchemasForOrg(supabase, organizationId);
  if (!dedupe.ok) {
    return { ok: false, error: dedupe.error };
  }
  return { ok: true, error: null };
}
