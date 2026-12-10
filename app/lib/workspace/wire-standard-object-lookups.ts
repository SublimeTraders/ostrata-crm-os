import type { SupabaseClient } from "@supabase/supabase-js";

import { toApiName } from "@/lib/workspace/api-name";
import {
  SCHEMA_BASE_SELECT,
  updateCustomObjectSchemaRow,
} from "@/lib/workspace/custom-object-schema-columns";
import {
  DEFAULT_OBJECT_SCHEMAS,
  OWNER_FIELD_TEMPLATE,
  templateIncludesOwnerField,
  type DefaultObjectSchemaFieldTemplate,
  type DefaultObjectSchemaTemplate,
} from "@/lib/workspace/default-object-schemas";
import type { LookupFieldConfig, SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import {
  mergeSchemaDefinitionMeta,
  parseSchemaDefinitionDocument,
  serializeSchemaDefinitionDocument,
} from "@/lib/workspace/schema-definition-document";
import { serializeSchemaField } from "@/lib/workspace/schema-field-builders";
import { OWNER_FIELD_API_NAME } from "@/lib/workspace/users-schema";

function templateFieldsForWiring(
  template: DefaultObjectSchemaTemplate,
): DefaultObjectSchemaFieldTemplate[] {
  const fields = [...template.fields];
  if (
    templateIncludesOwnerField(template.name) &&
    !fields.some((field) => (field.apiName ?? toApiName(field.name)) === OWNER_FIELD_API_NAME)
  ) {
    fields.push(OWNER_FIELD_TEMPLATE);
  }
  return fields;
}

export function lookupConfigForTemplateField(
  field: DefaultObjectSchemaFieldTemplate,
  schemaIdsByName: Map<string, string>,
): LookupFieldConfig | undefined {
  if (field.type !== "lookup" || !field.lookupTargetObjectName) {
    return undefined;
  }

  const targetSchemaId = schemaIdsByName.get(field.lookupTargetObjectName);
  if (!targetSchemaId) {
    return undefined;
  }

  return {
    targetSchemaId,
    cardinality: field.lookupCardinality === "many" ? "many" : "one",
  };
}

/** Ensures standard lookup fields reference the correct object schema id. */
export function applyLookupTargetsFromTemplate(
  fields: SchemaFieldDefinition[],
  template: DefaultObjectSchemaTemplate,
  schemaIdsByName: Map<string, string>,
  at: string,
): SchemaFieldDefinition[] {
  const templateByApi = new Map(
    templateFieldsForWiring(template).map(
      (field) => [field.apiName ?? toApiName(field.name), field] as const,
    ),
  );

  return fields.map((field) => {
    const templateField = templateByApi.get(field.apiName);
    if (!templateField || templateField.type !== "lookup") {
      return field;
    }

    const lookup = lookupConfigForTemplateField(templateField, schemaIdsByName);
    if (!lookup) {
      return field;
    }

    const isCorrect =
      field.type === "lookup" &&
      field.lookup?.targetSchemaId === lookup.targetSchemaId &&
      field.lookup.cardinality === lookup.cardinality;

    if (isCorrect) {
      return field;
    }

    return {
      ...field,
      name: templateField.name,
      type: "lookup",
      lookup,
      maxLength: null,
      updatedAt: at,
      updatedBy: "system",
    };
  });
}

/**
 * Repairs lookup target_schema_id on all standard objects for one org.
 * Safe to run after seeding or when objects were inserted before their lookup targets existed.
 */
export async function wireStandardObjectLookupFields(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ ok: true; wired: number } | { ok: false; error: string }> {
  const { data: rows, error: fetchError } = await supabase
    .from("custom_object_schemas")
    .select(SCHEMA_BASE_SELECT)
    .eq("org_id", organizationId);

  if (fetchError) {
    return { ok: false, error: fetchError.message };
  }

  const templateByName = new Map(DEFAULT_OBJECT_SCHEMAS.map((schema) => [schema.name, schema]));
  const schemaIdsByName = new Map(
    (rows ?? []).map((row) => [row.name, row.id] as const),
  );
  const now = new Date().toISOString();
  let wired = 0;

  for (const row of rows ?? []) {
    const template = templateByName.get(row.name);
    if (!template) {
      continue;
    }

    const { fields: existing, meta } = parseSchemaDefinitionDocument(row.schema_definition, {
      objectName: row.name,
    });

    const nextFields = applyLookupTargetsFromTemplate(
      existing,
      template,
      schemaIdsByName,
      now,
    );

    const changed =
      JSON.stringify(nextFields.map(serializeSchemaField)) !==
      JSON.stringify(existing.map(serializeSchemaField));

    if (!changed) {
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
      return { ok: false, error: updateError.message };
    }

    wired += 1;
  }

  return { ok: true, wired };
}
