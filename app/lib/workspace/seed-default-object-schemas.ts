import type { SupabaseClient } from "@supabase/supabase-js";

import { toApiName } from "@/lib/workspace/api-name";
import {
  normalizeAutoNumberFormat,
  normalizeAutoNumberStart,
} from "@/lib/workspace/auto-number-field";
import {
  CURRENCY_FIELD_TYPE,
  normalizeCurrencyCode,
  normalizeCurrencyDecimals,
} from "@/lib/workspace/currency-field";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";
import {
  buildCustomObjectSchemaInsert,
  hasCustomObjectSchemaMetadataColumns,
} from "@/lib/workspace/custom-object-schema-columns";
import { DEFAULT_OBJECT_SCHEMAS, OWNER_FIELD_TEMPLATE, templateIncludesOwnerField } from "@/lib/workspace/default-object-schemas";
import { dedupeCustomObjectSchemasForOrg } from "@/lib/workspace/dedupe-custom-object-schemas";
import { ADDRESS_FIELD_TYPE } from "@/lib/workspace/address-field";
import { COUNTRY_FIELD_TYPE } from "@/lib/workspace/country-field";
import { SELECT_FIELD_TYPE } from "@/lib/workspace/select-field";
import { buildSystemField, serializeSchemaField } from "@/lib/workspace/schema-field-builders";
import {
  lookupConfigForTemplateField,
  wireStandardObjectLookupFields,
} from "@/lib/workspace/wire-standard-object-lookups";
import { OWNER_FIELD_API_NAME } from "@/lib/workspace/users-schema";

export type SeedDefaultObjectSchemasResult =
  | { ok: true; inserted: number }
  | { ok: false; error: string };

/**
 * Inserts standard CRM objects for a new workspace.
 * Skips any object whose name already exists for the org (idempotent).
 */
export async function seedDefaultObjectSchemas(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<SeedDefaultObjectSchemasResult> {
  const dedupe = await dedupeCustomObjectSchemasForOrg(supabase, organizationId);
  if (!dedupe.ok) {
    return { ok: false, error: dedupe.error };
  }

  const { data: existing, error: lookupError } = await supabase
    .from("custom_object_schemas")
    .select("id, name, api_name")
    .eq("org_id", organizationId);

  if (lookupError) {
    return { ok: false, error: lookupError.message };
  }

  const existingNames = new Set((existing ?? []).map((row) => row.name));
  const existingApiNames = new Set(
    (existing ?? [])
      .map((row) => (typeof row.api_name === "string" ? row.api_name : ""))
      .filter(Boolean),
  );

  const now = new Date().toISOString();
  const workspaceCurrency = await getWorkspaceDefaultCurrency(supabase, organizationId);

  const missingSchemas = DEFAULT_OBJECT_SCHEMAS.filter(
    (schema) => !existingNames.has(schema.name) && !existingApiNames.has(toApiName(schema.name)),
  );
  if (missingSchemas.length === 0) {
    return { ok: true, inserted: 0 };
  }

  let inserted = 0;

  function buildFields(
    schema: (typeof DEFAULT_OBJECT_SCHEMAS)[number],
    schemaIdsByName: Map<string, string>,
  ) {
    const templateFields = [...schema.fields];
    if (
      templateIncludesOwnerField(schema.name) &&
      !templateFields.some(
        (field) => (field.apiName ?? toApiName(field.name)) === OWNER_FIELD_API_NAME,
      )
    ) {
      templateFields.push(OWNER_FIELD_TEMPLATE);
    }

    return templateFields.map((field) => {
      const apiName = field.apiName ?? toApiName(field.name);
      const type = field.selectOptions
        ? SELECT_FIELD_TYPE
        : field.type === CURRENCY_FIELD_TYPE
          ? CURRENCY_FIELD_TYPE
          : field.type === COUNTRY_FIELD_TYPE
            ? COUNTRY_FIELD_TYPE
            : field.type === ADDRESS_FIELD_TYPE
              ? ADDRESS_FIELD_TYPE
              : field.type;

      const lookup = lookupConfigForTemplateField(field, schemaIdsByName);

      return buildSystemField({
        name: field.name,
        apiName,
        type,
        required: field.required,
        hiddenFromLayout: field.hiddenFromLayout,
        lookup,
        selectOptions: field.selectOptions ? [...field.selectOptions] : undefined,
        currencyCode:
          type === CURRENCY_FIELD_TYPE
            ? normalizeCurrencyCode(field.currencyCode, workspaceCurrency)
            : undefined,
        currencyDecimals:
          type === CURRENCY_FIELD_TYPE
            ? normalizeCurrencyDecimals(field.currencyDecimals)
            : undefined,
        autoNumberFormat:
          type === "auto_number"
            ? normalizeAutoNumberFormat(field.autoNumberFormat)
            : undefined,
        autoNumberStart:
          type === "auto_number" ? normalizeAutoNumberStart(field.autoNumberStart) : undefined,
        at: now,
      });
    });
  }

  async function insertTemplate(
    schema: (typeof DEFAULT_OBJECT_SCHEMAS)[number],
    schemaIdsByName: Map<string, string>,
  ) {
    const fields = buildFields(schema, schemaIdsByName);
    const hasMetadata = await hasCustomObjectSchemaMetadataColumns(supabase);
    const { data, error: insertError } = await buildCustomObjectSchemaInsert(
      supabase,
      {
        org_id: organizationId,
        name: schema.name,
        api_name: toApiName(schema.name),
        schema_definition: fields.map(serializeSchemaField),
        created_by: null,
        created_at: now,
        updated_at: now,
      },
      hasMetadata,
    )
      .select("id")
      .single();

    if (insertError) {
      if (insertError.code === "23505") {
        return { ok: true as const };
      }
      return { ok: false as const, error: insertError.message };
    }

    if (data?.id) {
      schemaIdsByName.set(schema.name, data.id);
    }

    inserted += 1;
    return { ok: true as const };
  }

  const schemaIdsByName = new Map<string, string>(
    (existing ?? []).map((row) => [row.name, row.id] as const),
  );

  const pending = [...missingSchemas];
  const insertionQueue: (typeof DEFAULT_OBJECT_SCHEMAS)[number][] = [];
  while (pending.length > 0) {
    const ready = pending.filter((schema) => {
      const fields = [...schema.fields];
      if (templateIncludesOwnerField(schema.name)) {
        fields.push(OWNER_FIELD_TEMPLATE);
      }
      return fields.every(
        (field) =>
          field.type !== "lookup" ||
          !field.lookupTargetObjectName ||
          schemaIdsByName.has(field.lookupTargetObjectName) ||
          !missingSchemas.some((candidate) => candidate.name === field.lookupTargetObjectName),
      );
    });

    if (ready.length === 0) {
      insertionQueue.push(...pending);
      break;
    }

    for (const schema of ready) {
      insertionQueue.push(schema);
      pending.splice(pending.indexOf(schema), 1);
    }
  }

  for (const schema of insertionQueue) {
    const result = await insertTemplate(schema, schemaIdsByName);
    if (!result.ok) {
      return { ok: false, error: result.error };
    }
  }

  const wire = await wireStandardObjectLookupFields(supabase, organizationId);
  if (!wire.ok) {
    return { ok: false, error: wire.error };
  }

  return { ok: true, inserted };
}
