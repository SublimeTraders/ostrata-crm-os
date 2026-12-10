import type { SupabaseClient } from "@supabase/supabase-js";

import { toApiName } from "@/lib/workspace/api-name";
import {
  updateCustomObjectSchemaRow,
} from "@/lib/workspace/custom-object-schema-columns";
import { isStandardSchemaApiName } from "@/lib/workspace/schema-label-locale";
import { buildSystemField, serializeSchemaField } from "@/lib/workspace/schema-field-builders";
import {
  mergeSchemaDefinitionMeta,
  parseSchemaDefinitionDocument,
  serializeSchemaDefinitionDocument,
} from "@/lib/workspace/schema-definition-document";
import {
  findUsersSchemaId,
  isUsersSchema,
  OWNER_FIELD_API_NAME,
} from "@/lib/workspace/users-schema";

/**
 * Ensures every non-Users custom object schema has a required Owner lookup → Users.
 */
export async function backfillOwnerFieldOnCustomObjects(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ ok: true; patched: number } | { ok: false; error: string }> {
  const { data: rows, error } = await supabase
    .from("custom_object_schemas")
    .select("id, name, api_name, schema_definition")
    .eq("org_id", organizationId);

  if (error) {
    return { ok: false, error: error.message };
  }

  const mapped = (rows ?? []).map((row) => ({
    id: row.id as string,
    name: row.name as string,
    apiName:
      typeof row.api_name === "string" && row.api_name.trim()
        ? row.api_name
        : toApiName(row.name as string),
    schema_definition: row.schema_definition,
  }));

  const usersSchemaId = findUsersSchemaId(mapped);
  if (!usersSchemaId) {
    return { ok: true, patched: 0 };
  }

  const now = new Date().toISOString();
  let patched = 0;

  for (const row of mapped) {
    if (isUsersSchema(row) || isStandardSchemaApiName(row.apiName)) {
      continue;
    }

    const { fields, meta } = parseSchemaDefinitionDocument(row.schema_definition, {
      objectName: row.name,
    });
    if (fields.some((field) => field.apiName === OWNER_FIELD_API_NAME)) {
      const existing = fields.find((field) => field.apiName === OWNER_FIELD_API_NAME);
      if (
        existing?.type === "lookup" &&
        existing.lookup?.targetSchemaId === usersSchemaId &&
        existing.required
      ) {
        continue;
      }
    }

    const ownerField = buildSystemField({
      name: "Owner",
      apiName: OWNER_FIELD_API_NAME,
      type: "lookup",
      required: true,
      lookup: { targetSchemaId: usersSchemaId, cardinality: "one" },
      at: now,
    });

    const withoutOwner = fields.filter((field) => field.apiName !== OWNER_FIELD_API_NAME);
    const nextFields = [...withoutOwner, ownerField];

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
      console.error("[backfill-owner-custom] update", updateError);
      continue;
    }
    patched += 1;
  }

  return { ok: true, patched };
}
