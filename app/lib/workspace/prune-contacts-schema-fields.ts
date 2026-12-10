import type { SupabaseClient } from "@supabase/supabase-js";

import {
  SCHEMA_BASE_SELECT,
  updateCustomObjectSchemaRow,
} from "@/lib/workspace/custom-object-schema-columns";
import {
  CONTACTS_OBJECT_NAME,
  CONTACTS_REMOVED_FIELD_API_NAMES,
} from "@/lib/workspace/contacts-schema";
import {
  mergeSchemaDefinitionMeta,
  parseSchemaDefinitionDocument,
  serializeSchemaDefinitionDocument,
} from "@/lib/workspace/schema-definition-document";

const REMOVED_FIELD_SET = new Set<string>(CONTACTS_REMOVED_FIELD_API_NAMES);

export async function pruneLegacyContactsSchemaFields(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ ok: true; pruned: boolean } | { ok: false; error: string }> {
  const { data: row, error: fetchError } = await supabase
    .from("custom_object_schemas")
    .select(SCHEMA_BASE_SELECT)
    .eq("org_id", organizationId)
    .eq("name", CONTACTS_OBJECT_NAME)
    .maybeSingle();

  if (fetchError) {
    console.error("[workspace] pruneLegacyContactsSchemaFields fetch", fetchError);
    return { ok: false, error: fetchError.message };
  }

  if (!row) {
    return { ok: true, pruned: false };
  }

  const { fields, meta } = parseSchemaDefinitionDocument(row.schema_definition, {
    objectName: row.name,
  });

  const nextFields = fields.filter((field) => !REMOVED_FIELD_SET.has(field.apiName));

  if (nextFields.length === fields.length) {
    return { ok: true, pruned: false };
  }

  const now = new Date().toISOString();

  const { error: updateError } = await updateCustomObjectSchemaRow(
    supabase,
    row.id,
    organizationId,
    {
      schema_definition: serializeSchemaDefinitionDocument(
        nextFields,
        mergeSchemaDefinitionMeta(meta, { updatedAt: now }),
      ),
      updated_at: now,
    },
  );

  if (updateError) {
    console.error("[workspace] pruneLegacyContactsSchemaFields update", updateError);
    return { ok: false, error: updateError.message };
  }

  return { ok: true, pruned: true };
}
