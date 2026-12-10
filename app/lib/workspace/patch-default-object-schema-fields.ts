import type { SupabaseClient } from "@supabase/supabase-js";

import { toApiName } from "@/lib/workspace/api-name";
import { CONTACTS_REMOVED_FIELD_API_NAMES } from "@/lib/workspace/contacts-schema";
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
import { canonicalStandardObjectApiName } from "@/lib/operations/format-object-label";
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
import { ADDRESS_FIELD_TYPE } from "@/lib/workspace/address-field";
import { COUNTRY_FIELD_TYPE } from "@/lib/workspace/country-field";
import {
  getSelectOptionsForField,
  isSelectFieldType,
  mergeMissingSelectOptions,
  normalizeSelectFieldType,
  SELECT_FIELD_TYPE,
} from "@/lib/workspace/select-field";
import { buildSystemField, serializeSchemaField } from "@/lib/workspace/schema-field-builders";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";
import {
  mergeSchemaDefinitionMeta,
  parseSchemaDefinitionDocument,
  serializeSchemaDefinitionDocument,
} from "@/lib/workspace/schema-definition-document";
import {
  applyLookupTargetsFromTemplate,
  lookupConfigForTemplateField,
  wireStandardObjectLookupFields,
} from "@/lib/workspace/wire-standard-object-lookups";
import { canConvertFieldType } from "@/lib/workspace/field-type-constraints";

const REMOVED_FIELDS_BY_OBJECT: Record<string, readonly string[]> = {
  Contacts: [...CONTACTS_REMOVED_FIELD_API_NAMES],
  Deals: ["value", "company_name"],
};

function templateToSystemField(
  field: DefaultObjectSchemaFieldTemplate,
  at: string,
  workspaceCurrency: string,
  schemaIdsByName: Map<string, string>,
): SchemaFieldDefinition {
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
      type === "auto_number" ? normalizeAutoNumberFormat(field.autoNumberFormat) : undefined,
    autoNumberStart:
      type === "auto_number" ? normalizeAutoNumberStart(field.autoNumberStart) : undefined,
    at,
  });
}

function buildCanonicalFields(
  template: DefaultObjectSchemaTemplate,
  at: string,
  workspaceCurrency: string,
  schemaIdsByName: Map<string, string>,
): SchemaFieldDefinition[] {
  const fields = [...template.fields];
  if (
    templateIncludesOwnerField(template.name) &&
    !fields.some((field) => (field.apiName ?? toApiName(field.name)) === OWNER_FIELD_TEMPLATE.apiName)
  ) {
    fields.push(OWNER_FIELD_TEMPLATE);
  }
  return fields.map((field) =>
    templateToSystemField(field, at, workspaceCurrency, schemaIdsByName),
  );
}

function mergeCanonicalFields(
  existing: SchemaFieldDefinition[],
  canonical: SchemaFieldDefinition[],
  removedApiNames: Set<string>,
  at: string,
): SchemaFieldDefinition[] {
  const canonicalByApi = new Map(canonical.map((field) => [field.apiName, field]));
  const existingByApi = new Map(existing.map((field) => [field.apiName, field]));
  const next: SchemaFieldDefinition[] = [];

  for (const field of existing) {
    if (removedApiNames.has(field.apiName)) {
      continue;
    }

    const canonicalField = canonicalByApi.get(field.apiName);
    if (
      field.apiName === "address" &&
      canonicalField &&
      field.type !== ADDRESS_FIELD_TYPE
    ) {
      next.push({
        ...canonicalField,
        createdBy: field.createdBy,
        createdAt: field.createdAt,
        updatedAt: at,
        updatedBy: "system",
      });
      continue;
    }

    if (
      field.apiName === "country" &&
      canonicalField &&
      field.type !== COUNTRY_FIELD_TYPE
    ) {
      next.push({
        ...canonicalField,
        createdBy: field.createdBy,
        createdAt: field.createdAt,
        updatedAt: at,
        updatedBy: "system",
      });
      continue;
    }

    if (
      field.apiName === "industry" &&
      canonicalField &&
      field.type !== SELECT_FIELD_TYPE
    ) {
      next.push({
        ...canonicalField,
        createdBy: field.createdBy,
        createdAt: field.createdAt,
        updatedAt: at,
        updatedBy: "system",
      });
      continue;
    }

    if (
      field.apiName === "contact_source" &&
      canonicalField &&
      field.createdBy !== "system"
    ) {
      const mergedOptions = mergeMissingSelectOptions(
        getSelectOptionsForField(field),
        canonicalField.selectOptions ?? [],
      );
      next.push({
        ...canonicalField,
        selectOptions: mergedOptions,
        createdBy: "system",
        createdAt: field.createdAt,
        updatedAt: at,
        updatedBy: "system",
      });
      continue;
    }

    if (
      canonicalField &&
      field.createdBy === "system" &&
      field.type !== canonicalField.type &&
      canConvertFieldType(field.type, canonicalField.type)
    ) {
      next.push({
        ...canonicalField,
        createdBy: field.createdBy,
        createdAt: field.createdAt,
        updatedAt: at,
        updatedBy: "system",
      });
      continue;
    }

    if (
      canonicalField &&
      field.createdBy === "system" &&
      field.required !== canonicalField.required
    ) {
      next.push({
        ...field,
        required: canonicalField.required,
        updatedAt: at,
        updatedBy: "system",
      });
      continue;
    }

    if (
      canonicalField &&
      field.createdBy === "system" &&
      Boolean(field.hiddenFromLayout) !== Boolean(canonicalField.hiddenFromLayout)
    ) {
      next.push({
        ...field,
        hiddenFromLayout: canonicalField.hiddenFromLayout ? true : undefined,
        updatedAt: at,
        updatedBy: "system",
      });
      continue;
    }

    if (
      canonicalField &&
      canonicalField.type === "lookup" &&
      field.apiName === canonicalField.apiName
    ) {
      const targetId = canonicalField.lookup?.targetSchemaId;
      const needsLookupRepair =
        field.type !== "lookup" ||
        !field.lookup?.targetSchemaId ||
        (targetId != null && field.lookup.targetSchemaId !== targetId);

      if (needsLookupRepair && targetId) {
        next.push({
          ...canonicalField,
          createdBy: field.createdBy,
          createdAt: field.createdAt,
          updatedAt: at,
          updatedBy: "system",
        });
        continue;
      }
    }

    next.push(field);
  }

  for (const canonicalField of canonical) {
    if (existingByApi.has(canonicalField.apiName)) {
      continue;
    }
    if (removedApiNames.has(canonicalField.apiName)) {
      continue;
    }
    next.push(canonicalField);
  }

  return next;
}

/**
 * Adds missing standard fields to default CRM objects and removes deprecated ones.
 * Idempotent — safe to run on every schema list.
 */
export async function patchDefaultObjectSchemaFields(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ ok: true; patched: number } | { ok: false; error: string }> {
  const { data: rows, error: fetchError } = await supabase
    .from("custom_object_schemas")
    .select(SCHEMA_BASE_SELECT)
    .eq("org_id", organizationId);

  if (fetchError) {
    console.error("[workspace] patchDefaultObjectSchemaFields fetch", fetchError);
    return { ok: false, error: fetchError.message };
  }

  const templateByName = new Map(DEFAULT_OBJECT_SCHEMAS.map((schema) => [schema.name, schema]));
  const templateByApiName = new Map(
    DEFAULT_OBJECT_SCHEMAS.map((schema) => [toApiName(schema.name), schema]),
  );
  const workspaceCurrency = await getWorkspaceDefaultCurrency(supabase, organizationId);
  const schemaIdsByName = new Map(
    (rows ?? []).map((row) => [row.name, row.id] as const),
  );
  let patched = 0;
  const now = new Date().toISOString();

  for (const row of rows ?? []) {
    const rowApiName =
      ("api_name" in row && typeof row.api_name === "string" && row.api_name.trim()) ||
      toApiName(row.name);
    const template =
      templateByName.get(row.name) ??
      templateByApiName.get(rowApiName.trim().toLowerCase()) ??
      templateByApiName.get(canonicalStandardObjectApiName(row.name)) ??
      templateByApiName.get(canonicalStandardObjectApiName(rowApiName));
    if (!template) {
      continue;
    }

    const { fields: existing, meta } = parseSchemaDefinitionDocument(row.schema_definition, {
      objectName: row.name,
    });

    const canonical = buildCanonicalFields(template, now, workspaceCurrency, schemaIdsByName);
    const removed = new Set(
      REMOVED_FIELDS_BY_OBJECT[template.name] ?? REMOVED_FIELDS_BY_OBJECT[row.name] ?? [],
    );
    const merged = mergeCanonicalFields(existing, canonical, removed, now);
    const withLookups = applyLookupTargetsFromTemplate(merged, template, schemaIdsByName, now);
    const canonicalByApi = new Map(canonical.map((field) => [field.apiName, field]));
    const withPicklistSeeds = withLookups.map((field) => {
      const canonicalField = canonicalByApi.get(field.apiName);
      if (
        !canonicalField?.selectOptions?.length ||
        !isSelectFieldType(field.type)
      ) {
        return field;
      }

      const mergedOptions = mergeMissingSelectOptions(
        getSelectOptionsForField(field),
        canonicalField.selectOptions,
      );
      const currentOptions = getSelectOptionsForField(field);
      if (
        mergedOptions.length === currentOptions.length &&
        mergedOptions.every(
          (option, index) =>
            option.apiName === currentOptions[index]?.apiName &&
            option.label === currentOptions[index]?.label,
        )
      ) {
        return field;
      }

      return {
        ...normalizeSelectFieldType(field),
        selectOptions: mergedOptions,
        updatedAt: now,
        updatedBy: "system",
      };
    });
    const nextFields = withPicklistSeeds.map((field) => {
      if (field.type !== "currency" || field.createdBy !== "system") {
        return field;
      }
      const code = field.currencyCode;
      if (code === workspaceCurrency) {
        return field;
      }
      return {
        ...field,
        currencyCode: normalizeCurrencyCode(undefined, workspaceCurrency),
        updatedAt: now,
        updatedBy: "system",
      };
    });

    const changed =
      nextFields.length !== existing.length ||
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
      console.error("[workspace] patchDefaultObjectSchemaFields update", updateError);
      return { ok: false, error: updateError.message };
    }

    patched += 1;
  }

  const wire = await wireStandardObjectLookupFields(supabase, organizationId);
  if (!wire.ok) {
    return { ok: false, error: wire.error };
  }

  return { ok: true, patched: patched + wire.wired };
}
