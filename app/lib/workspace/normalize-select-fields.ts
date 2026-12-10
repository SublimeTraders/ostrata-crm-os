import type { SupabaseClient } from "@supabase/supabase-js";

import {
  SCHEMA_BASE_SELECT,
  updateCustomObjectSchemaRow,
} from "@/lib/workspace/custom-object-schema-columns";
import {
  DEAL_STAGE_SELECT_OPTIONS,
  getSelectOptionsForField,
  isSelectFieldType,
  normalizeSelectFieldType,
  SELECT_FIELD_TYPE,
} from "@/lib/workspace/select-field";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import {
  mergeSchemaDefinitionMeta,
  parseSchemaDefinitionDocument,
  serializeSchemaDefinitionDocument,
} from "@/lib/workspace/schema-definition-document";

const LEGACY_DEAL_STAGE_LABELS = [
  "Discovery",
  "Proposal",
  "Negotiation",
  "Closed Won",
  "Closed Lost",
];

function fieldNeedsNormalization(field: SchemaFieldDefinition): boolean {
  if (!isSelectFieldType(field.type)) {
    return false;
  }

  if (field.type.startsWith("select:")) {
    return true;
  }

  if (field.type === SELECT_FIELD_TYPE && !field.selectOptions?.length) {
    return true;
  }

  return false;
}

function upgradeDealsStageIfLegacySeed(
  field: SchemaFieldDefinition,
  objectName: string,
): SchemaFieldDefinition {
  if (objectName !== "Deals" || field.apiName !== "stage") {
    return field;
  }

  const labels = getSelectOptionsForField(field).map((option) => option.label);
  const isLegacySeed =
    labels.length === LEGACY_DEAL_STAGE_LABELS.length &&
    labels.every((label, index) => label === LEGACY_DEAL_STAGE_LABELS[index]);

  if (field.type.startsWith("select:") || isLegacySeed) {
    return {
      ...field,
      type: SELECT_FIELD_TYPE,
      selectOptions: [...DEAL_STAGE_SELECT_OPTIONS],
      maxLength: null,
    };
  }

  return field;
}

function normalizeField(
  field: SchemaFieldDefinition,
  objectName: string,
): SchemaFieldDefinition {
  if (!isSelectFieldType(field.type)) {
    return field;
  }

  let next = normalizeSelectFieldType(field);
  next = upgradeDealsStageIfLegacySeed(next, objectName);
  return next;
}

function fieldsEqual(a: SchemaFieldDefinition[], b: SchemaFieldDefinition[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Converts legacy `select:` types to structured select fields (one-time safe migrations). */
export async function normalizeSelectFieldsForOrg(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ ok: true; updated: number } | { ok: false; error: string }> {
  const { data: rows, error: fetchError } = await supabase
    .from("custom_object_schemas")
    .select(SCHEMA_BASE_SELECT)
    .eq("org_id", organizationId);

  if (fetchError) {
    console.error("[workspace] normalizeSelectFieldsForOrg fetch", fetchError);
    return { ok: false, error: fetchError.message };
  }

  let updated = 0;
  const now = new Date().toISOString();

  for (const row of rows ?? []) {
    const { fields, meta } = parseSchemaDefinitionDocument(row.schema_definition, {
      objectName: row.name,
    });

    const needsWork = fields.some(
      (field) =>
        fieldNeedsNormalization(field) ||
        (row.name === "Deals" &&
          field.apiName === "stage" &&
          field.type.startsWith("select:")),
    );

    if (!needsWork) {
      continue;
    }

    const nextFields = fields.map((field) => normalizeField(field, row.name));

    if (fieldsEqual(fields, nextFields)) {
      continue;
    }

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
      console.error("[workspace] normalizeSelectFieldsForOrg update", updateError);
      return { ok: false, error: updateError.message };
    }

    updated += 1;
  }

  return { ok: true, updated };
}
