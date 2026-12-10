import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";

import { bumpOrganizationSchemaVersion } from "@/lib/ai/schema-version";
import { isValidApiName, normalizeApiName, toApiName } from "@/lib/workspace/api-name";
import {
  canHideFieldFromLayout,
  normalizeSchemaFieldLayoutVisibility,
} from "@/lib/workspace/layout-field-visibility";
import {
  isObjectApiNameTaken,
  loadWorkspaceApiNameIndex,
} from "@/lib/workspace/workspace-api-names";
import {
  buildCustomObjectSchemaInsert,
  hasCustomObjectSchemaMetadataColumns,
  SCHEMA_BASE_SELECT,
  SCHEMA_METADATA_SELECT,
  updateCustomObjectSchemaRow,
} from "@/lib/workspace/custom-object-schema-columns";
import {
  canConvertFieldType,
  defaultMaxLengthForType,
} from "@/lib/workspace/field-type-constraints";
import {
  normalizeAutoNumberFormat,
  normalizeAutoNumberStart,
} from "@/lib/workspace/auto-number-field";
import {
  isValidCurrencyCode,
  normalizeCurrencyCode,
  normalizeCurrencyDecimals,
} from "@/lib/workspace/currency-field";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";
import type { FieldType } from "@/lib/workspace/field-types";
import { buildUserField } from "@/lib/workspace/schema-field-builders";
import {
  applySchemaFieldOrder,
  canEditSelectFieldOptions,
  isUserDeletableField,
  isUserModifiableField,
  type LookupFieldConfig,
  type SchemaFieldDefinition,
} from "@/lib/workspace/schema-definition";
import {
  normalizeSelectFieldType,
  SELECT_FIELD_TYPE,
  validateSelectOptions,
  type SelectFieldOption,
} from "@/lib/workspace/select-field";
import {
  mergeSchemaDefinitionMeta,
  parseSchemaDefinitionDocument,
  serializeSchemaDefinitionDocument,
} from "@/lib/workspace/schema-definition-document";
import { isStandardSchemaApiName } from "@/lib/workspace/schema-label-locale";
import { buildStandardCustomObjectFields } from "@/lib/workspace/standard-custom-object-fields";
import { findUsersSchemaId } from "@/lib/workspace/users-schema";

type SchemaRowIdentity = { name: string; api_name?: string | null };

function schemaRowApiName(row: SchemaRowIdentity): string {
  return row.api_name?.trim() || toApiName(row.name);
}

function isStandardObjectSchemaRow(row: SchemaRowIdentity): boolean {
  return isStandardSchemaApiName(schemaRowApiName(row));
}

const SCHEMA_MUTATION_MAX_ATTEMPTS = 12;

type SchemaDocumentRow = {
  name: string;
  api_name?: string | null;
  schema_definition: unknown;
  updated_at?: string | null;
};

type SchemaDocumentTransformOutcome<T> =
  | {
      write: {
        nextFields: SchemaFieldDefinition[];
        patch?: { name?: string; api_name?: string };
      };
      result: T;
    }
  | { write?: undefined; result: T };

/**
 * Optimistic-concurrency read-transform-write on a schema document.
 *
 * All mutations of `schema_definition` must go through this helper: the write
 * is conditional on `updated_at` being unchanged since the read, and the
 * transform re-runs on a fresh snapshot whenever the conditional write loses a
 * race. Without this, concurrent add/remove/update field calls clobber each
 * other's writes (stale snapshot resurrection / silent field loss).
 *
 * The transform must be synchronous; do async pre-work before calling.
 * Returning `write: undefined` ends the loop without writing (validation
 * errors and no-op successes).
 */
async function mutateSchemaDocument<T>(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  logLabel: string,
  transform: (
    fields: SchemaFieldDefinition[],
    row: SchemaRowIdentity,
  ) => SchemaDocumentTransformOutcome<T>,
  mapUpdateError?: (error: PostgrestError) => T | undefined,
): Promise<T | { ok: false; error: "not_found" | "conflict" | "unknown" }> {
  const hasMetadata = await hasCustomObjectSchemaMetadataColumns(supabase);

  for (let attempt = 0; attempt < SCHEMA_MUTATION_MAX_ATTEMPTS; attempt++) {
    if (attempt > 0) {
      // Jittered backoff de-synchronizes competing writers; without it,
      // N callers in lockstep need N rounds and the last ones starve.
      const maxDelayMs = Math.min(25 * 2 ** (attempt - 1), 200);
      await new Promise((resolve) => setTimeout(resolve, Math.random() * maxDelayMs));
    }

    const fetched = hasMetadata
      ? await supabase
          .from("custom_object_schemas")
          .select(SCHEMA_METADATA_SELECT)
          .eq("id", schemaId)
          .eq("org_id", organizationId)
          .maybeSingle()
      : await supabase
          .from("custom_object_schemas")
          .select(SCHEMA_BASE_SELECT)
          .eq("id", schemaId)
          .eq("org_id", organizationId)
          .maybeSingle();

    const row = fetched.data as SchemaDocumentRow | null;
    if (fetched.error || !row) {
      return { ok: false, error: fetched.error ? "unknown" : "not_found" };
    }

    const { fields, meta } = parseSchemaDefinitionDocument(row.schema_definition, {
      objectName: row.name,
    });

    const outcome = transform(fields, { name: row.name, api_name: row.api_name });
    if (!outcome.write) {
      return outcome.result;
    }

    const expectedUpdatedAt: string | null | undefined = hasMetadata
      ? typeof row.updated_at === "string"
        ? row.updated_at
        : null
      : undefined;

    // Written updated_at must be strictly greater than the snapshot value:
    // two same-millisecond writes would otherwise produce identical timestamps
    // and let a stale writer's compare-and-swap match (ABA).
    const expectedMs = expectedUpdatedAt ? new Date(expectedUpdatedAt).getTime() : Number.NEGATIVE_INFINITY;
    const nowMs = Date.now();
    const now = new Date(nowMs > expectedMs ? nowMs : expectedMs + 1).toISOString();

    const { error: updateError, matched } = await updateCustomObjectSchemaRow(
      supabase,
      schemaId,
      organizationId,
      {
        ...outcome.write.patch,
        schema_definition: serializeSchemaDefinitionDocument(
          outcome.write.nextFields,
          mergeSchemaDefinitionMeta(meta, { updatedBy: userId, updatedAt: now }),
        ),
        updated_at: now,
        updated_by: userId,
      },
      expectedUpdatedAt !== undefined ? { expectedUpdatedAt } : undefined,
    );

    if (updateError) {
      const mapped = mapUpdateError?.(updateError);
      if (mapped !== undefined) {
        return mapped;
      }
      console.error(`[workspace] ${logLabel}`, updateError);
      return { ok: false, error: "unknown" };
    }

    if (matched) {
      return outcome.result;
    }
  }

  return { ok: false, error: "conflict" };
}

export type CreateCustomObjectResult =
  | { ok: true; id: string }
  | {
      ok: false;
      error: "invalid_name" | "invalid_api_name" | "duplicate_name" | "duplicate_api_name" | "unknown";
    };

export type CreateSchemaFieldResult =
  | { ok: true; apiName: string }
  | {
      ok: false;
      error:
        | "not_found"
        | "invalid_name"
        | "invalid_api_name"
        | "duplicate_field"
        | "duplicate_api_name"
        | "invalid_lookup"
        | "invalid_options"
        | "invalid_currency"
        | "conflict"
        | "unknown";
    };

export type UpdateObjectApiNameResult =
  | { ok: true; apiName: string }
  | {
      ok: false;
      error:
        | "not_found"
        | "invalid_api_name"
        | "duplicate_api_name"
        | "not_modifiable"
        | "conflict"
        | "unknown";
    };

export type UpdateObjectNameResult =
  | { ok: true; name: string }
  | {
      ok: false;
      error:
        | "not_found"
        | "invalid_name"
        | "duplicate_name"
        | "not_modifiable"
        | "conflict"
        | "unknown";
    };

export type UpdateFieldApiNameResult =
  | { ok: true; apiName: string }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_modifiable"
        | "invalid_api_name"
        | "duplicate_api_name"
        | "conflict"
        | "unknown";
    };

export type UpdateFieldNameResult =
  | { ok: true; name: string }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_modifiable"
        | "invalid_name"
        | "duplicate_field"
        | "conflict"
        | "unknown";
    };

export async function createCustomObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  displayName: string,
  apiNameInput?: string,
  attachmentsEnabled = true,
): Promise<CreateCustomObjectResult> {
  const name = displayName.trim();
  if (!name) {
    return { ok: false, error: "invalid_name" };
  }

  const apiName = normalizeApiName(apiNameInput?.trim() || toApiName(name));
  if (!isValidApiName(apiName)) {
    return { ok: false, error: "invalid_api_name" };
  }

  const { index, error: indexError } = await loadWorkspaceApiNameIndex(supabase, organizationId);
  if (indexError) {
    return { ok: false, error: "unknown" };
  }
  if (isObjectApiNameTaken(apiName, index)) {
    return { ok: false, error: "duplicate_api_name" };
  }
  const now = new Date().toISOString();
  const { data: schemaRows } = await supabase
    .from("custom_object_schemas")
    .select("id, name, api_name")
    .eq("org_id", organizationId);
  const usersSchemaId = findUsersSchemaId(
    (schemaRows ?? []).map((row) => ({
      id: row.id as string,
      name: row.name as string,
      apiName: typeof row.api_name === "string" ? row.api_name : undefined,
    })),
  );
  const fields = buildStandardCustomObjectFields({ usersSchemaId });

  const objectMeta = {
    createdBy: userId,
    updatedBy: userId,
    createdAt: now,
    updatedAt: now,
    attachmentsEnabled,
  };

  const hasMetadata = await hasCustomObjectSchemaMetadataColumns(supabase);
  const { data, error } = await buildCustomObjectSchemaInsert(
    supabase,
    {
      org_id: organizationId,
      name,
      api_name: apiName,
      schema_definition: serializeSchemaDefinitionDocument(fields, objectMeta),
      created_by: userId,
      updated_by: userId,
      created_at: now,
      updated_at: now,
    },
    hasMetadata,
  )
    .select("id")
    .single();

  if (error) {
    if (error.code === "23505") {
      const message = error.message?.toLowerCase() ?? "";
      if (message.includes("api_name")) {
        return { ok: false, error: "duplicate_api_name" };
      }
      return { ok: false, error: "duplicate_name" };
    }
    console.error("[workspace] createCustomObjectSchema", error);
    return { ok: false, error: "unknown" };
  }

  if (!data?.id) {
    return { ok: false, error: "unknown" };
  }

  await bumpOrganizationSchemaVersion(supabase, organizationId);

  return { ok: true, id: data.id };
}

export async function updateCustomObjectApiName(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  apiNameInput: string,
): Promise<UpdateObjectApiNameResult> {
  const apiName = normalizeApiName(apiNameInput);
  if (!isValidApiName(apiName)) {
    return { ok: false, error: "invalid_api_name" };
  }

  const { index, error: indexError } = await loadWorkspaceApiNameIndex(supabase, organizationId);
  if (indexError) {
    return { ok: false, error: "unknown" };
  }

  if (isObjectApiNameTaken(apiName, index, { excludeObjectSchemaId: schemaId })) {
    return { ok: false, error: "duplicate_api_name" };
  }

  return mutateSchemaDocument<UpdateObjectApiNameResult>(
    supabase,
    organizationId,
    userId,
    schemaId,
    "updateCustomObjectApiName",
    (fields, row) => {
      if (isStandardObjectSchemaRow(row)) {
        return { result: { ok: false, error: "not_modifiable" } };
      }
      return {
        write: { nextFields: fields, patch: { api_name: apiName } },
        result: { ok: true, apiName },
      };
    },
    (updateError) =>
      updateError.code === "23505"
        ? { ok: false, error: "duplicate_api_name" }
        : undefined,
  );
}

export async function updateCustomObjectName(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  displayName: string,
): Promise<UpdateObjectNameResult> {
  const name = displayName.trim();
  if (!name) {
    return { ok: false, error: "invalid_name" };
  }

  return mutateSchemaDocument<UpdateObjectNameResult>(
    supabase,
    organizationId,
    userId,
    schemaId,
    "updateCustomObjectName",
    (fields, row) => {
      if (row.name === name) {
        return { result: { ok: true, name } };
      }
      return {
        write: { nextFields: fields, patch: { name } },
        result: { ok: true, name },
      };
    },
    (updateError) =>
      updateError.code === "23505" ? { ok: false, error: "duplicate_name" } : undefined,
  );
}

export async function appendFieldToObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  input: {
    name: string;
    apiName?: string;
    type: FieldType;
    required: boolean;
    lookup?: LookupFieldConfig;
    selectOptions?: SelectFieldOption[];
    currencyCode?: string;
    autoNumberFormat?: string;
    autoNumberStart?: number;
  },
): Promise<CreateSchemaFieldResult> {
  const displayName = input.name.trim();
  if (!displayName) {
    return { ok: false, error: "invalid_name" };
  }

  if (input.type === "lookup" && !input.lookup?.targetSchemaId) {
    return { ok: false, error: "invalid_lookup" };
  }

  const selectOptions =
    input.type === SELECT_FIELD_TYPE ? (input.selectOptions ?? []) : undefined;

  if (selectOptions) {
    const validation = validateSelectOptions(selectOptions);
    if (!validation.ok) {
      return { ok: false, error: "invalid_options" };
    }
  }

  if (input.type === "currency") {
    const code = input.currencyCode?.trim().toUpperCase();
    if (code && !isValidCurrencyCode(code)) {
      return { ok: false, error: "invalid_currency" };
    }
  }

  const apiName = normalizeApiName(input.apiName?.trim() || toApiName(displayName));
  if (!isValidApiName(apiName)) {
    return { ok: false, error: "invalid_api_name" };
  }

  const workspaceCurrency =
    input.type === "currency"
      ? await getWorkspaceDefaultCurrency(supabase, organizationId)
      : undefined;

  return mutateSchemaDocument<CreateSchemaFieldResult>(
    supabase,
    organizationId,
    userId,
    schemaId,
    "appendFieldToObjectSchema",
    (existing) => {
      const duplicateDisplay = existing.some(
        (field) => field.name.toLowerCase() === displayName.toLowerCase(),
      );
      if (duplicateDisplay) {
        return { result: { ok: false, error: "duplicate_field" } };
      }

      const duplicateApiOnObject = existing.some(
        (field) => field.apiName.toLowerCase() === apiName.toLowerCase(),
      );
      if (duplicateApiOnObject) {
        return { result: { ok: false, error: "duplicate_api_name" } };
      }

      const newField: SchemaFieldDefinition = buildUserField({
        name: displayName,
        apiName,
        type: input.type,
        required: input.required,
        createdBy: userId,
        lookup: input.lookup,
        selectOptions:
          input.type === SELECT_FIELD_TYPE
            ? selectOptions?.map((option) => ({
                label: option.label.trim(),
                apiName: option.apiName.trim(),
              }))
            : undefined,
        currencyCode:
          input.type === "currency"
            ? normalizeCurrencyCode(input.currencyCode, workspaceCurrency)
            : undefined,
        autoNumberFormat:
          input.type === "auto_number"
            ? normalizeAutoNumberFormat(input.autoNumberFormat)
            : undefined,
        autoNumberStart:
          input.type === "auto_number"
            ? normalizeAutoNumberStart(input.autoNumberStart)
            : undefined,
      });

      return {
        write: { nextFields: [...existing, newField] },
        result: { ok: true, apiName },
      };
    },
  );
}

export async function updateFieldApiNameOnObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  fieldApiName: string,
  apiNameInput: string,
): Promise<UpdateFieldApiNameResult> {
  const apiName = normalizeApiName(apiNameInput);
  if (!isValidApiName(apiName)) {
    return { ok: false, error: "invalid_api_name" };
  }

  return mutateSchemaDocument<UpdateFieldApiNameResult>(
    supabase,
    organizationId,
    userId,
    schemaId,
    "updateFieldApiNameOnObjectSchema",
    (existing, row) => {
      const index = existing.findIndex((field) => field.apiName === fieldApiName);
      if (index === -1) {
        return { result: { ok: false, error: "not_found" } };
      }

      const target = existing[index];
      if (isStandardObjectSchemaRow(row) || !isUserModifiableField(target)) {
        return { result: { ok: false, error: "not_modifiable" } };
      }

      if (apiName.toLowerCase() === fieldApiName.toLowerCase()) {
        return { result: { ok: true, apiName: target.apiName } };
      }

      const duplicateOnObject = existing.some(
        (field, i) => i !== index && field.apiName.toLowerCase() === apiName.toLowerCase(),
      );
      if (duplicateOnObject) {
        return { result: { ok: false, error: "duplicate_api_name" } };
      }

      const now = new Date().toISOString();
      const nextFields = [...existing];
      nextFields[index] = { ...target, apiName, updatedAt: now, updatedBy: userId };

      return { write: { nextFields }, result: { ok: true, apiName } };
    },
  );
}

export async function updateFieldNameOnObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  fieldApiName: string,
  displayName: string,
): Promise<UpdateFieldNameResult> {
  const name = displayName.trim();
  if (!name) {
    return { ok: false, error: "invalid_name" };
  }

  return mutateSchemaDocument<UpdateFieldNameResult>(
    supabase,
    organizationId,
    userId,
    schemaId,
    "updateFieldNameOnObjectSchema",
    (existing) => {
      const index = existing.findIndex((field) => field.apiName === fieldApiName);
      if (index === -1) {
        return { result: { ok: false, error: "not_found" } };
      }

      const target = existing[index];

      if (name === target.name) {
        return { result: { ok: true, name: target.name } };
      }

      const duplicateOnObject = existing.some(
        (field, i) => i !== index && field.name.toLowerCase() === name.toLowerCase(),
      );
      if (duplicateOnObject) {
        return { result: { ok: false, error: "duplicate_field" } };
      }

      const now = new Date().toISOString();
      const nextFields = [...existing];
      nextFields[index] = { ...target, name, updatedAt: now, updatedBy: userId };

      return { write: { nextFields }, result: { ok: true, name } };
    },
  );
}

export type ChangeSchemaFieldTypeResult =
  | { ok: true }
  | {
      ok: false;
      error: "not_found" | "not_modifiable" | "invalid_conversion" | "conflict" | "unknown";
    };

export async function changeFieldTypeOnObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  fieldApiName: string,
  newType: FieldType,
): Promise<ChangeSchemaFieldTypeResult> {
  return mutateSchemaDocument<ChangeSchemaFieldTypeResult>(
    supabase,
    organizationId,
    userId,
    schemaId,
    "changeFieldTypeOnObjectSchema",
    (existing) => {
      const index = existing.findIndex((field) => field.apiName === fieldApiName);
      if (index === -1) {
        return { result: { ok: false, error: "not_found" } };
      }

      const target = existing[index];
      if (!isUserModifiableField(target)) {
        return { result: { ok: false, error: "not_modifiable" } };
      }

      if (!canConvertFieldType(target.type, newType)) {
        return { result: { ok: false, error: "invalid_conversion" } };
      }

      const now = new Date().toISOString();
      const nextFields = [...existing];
      nextFields[index] = {
        ...target,
        type: newType,
        maxLength: defaultMaxLengthForType(newType),
        updatedAt: now,
        updatedBy: userId,
      };

      return { write: { nextFields }, result: { ok: true } };
    },
  );
}

export type UpdateSelectFieldOptionsResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_select"
        | "invalid_options"
        | "duplicate_api_name"
        | "conflict"
        | "unknown";
    };

export async function updateSelectFieldOptionsOnObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  fieldApiName: string,
  options: SelectFieldOption[],
): Promise<UpdateSelectFieldOptionsResult> {
  const validation = validateSelectOptions(options);
  if (!validation.ok) {
    return { ok: false, error: "invalid_options" };
  }

  return mutateSchemaDocument<UpdateSelectFieldOptionsResult>(
    supabase,
    organizationId,
    userId,
    schemaId,
    "updateSelectFieldOptionsOnObjectSchema",
    (existing) => {
      const index = existing.findIndex((field) => field.apiName === fieldApiName);
      if (index === -1) {
        return { result: { ok: false, error: "not_found" } };
      }

      const target = normalizeSelectFieldType(existing[index]!);
      if (!canEditSelectFieldOptions(target)) {
        return { result: { ok: false, error: "not_select" } };
      }

      const normalizedOptions = options.map((option) => ({
        label: option.label.trim(),
        apiName: option.apiName.trim(),
      }));

      const now = new Date().toISOString();
      const nextFields = [...existing];
      nextFields[index] = {
        ...target,
        type: SELECT_FIELD_TYPE,
        selectOptions: normalizedOptions,
        maxLength: null,
        updatedAt: now,
        updatedBy: userId,
      };

      return { write: { nextFields }, result: { ok: true } };
    },
  );
}

export type UpdateCurrencyFieldCodeResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_currency"
        | "invalid_currency"
        | "invalid_decimals"
        | "conflict"
        | "unknown";
    };

export async function updateCurrencyCodeOnObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  fieldApiName: string,
  currencyCode: string,
  currencyDecimals?: number,
): Promise<UpdateCurrencyFieldCodeResult> {
  const normalized = currencyCode.trim().toUpperCase();
  if (!isValidCurrencyCode(normalized)) {
    return { ok: false, error: "invalid_currency" };
  }

  if (currencyDecimals !== undefined && !Number.isFinite(currencyDecimals)) {
    return { ok: false, error: "invalid_decimals" };
  }

  const normalizedDecimals =
    currencyDecimals !== undefined ? normalizeCurrencyDecimals(currencyDecimals) : undefined;

  return mutateSchemaDocument<UpdateCurrencyFieldCodeResult>(
    supabase,
    organizationId,
    userId,
    schemaId,
    "updateCurrencyCodeOnObjectSchema",
    (existing) => {
      const index = existing.findIndex((field) => field.apiName === fieldApiName);
      if (index === -1) {
        return { result: { ok: false, error: "not_found" } };
      }

      const target = existing[index]!;
      if (target.type !== "currency") {
        return { result: { ok: false, error: "not_currency" } };
      }

      const now = new Date().toISOString();
      const nextFields = [...existing];
      nextFields[index] = {
        ...target,
        currencyCode: normalized,
        ...(normalizedDecimals !== undefined ? { currencyDecimals: normalizedDecimals } : {}),
        updatedAt: now,
        updatedBy: userId,
      };

      return { write: { nextFields }, result: { ok: true } };
    },
  );
}

export type DeleteSchemaFieldResult =
  | { ok: true }
  | {
      ok: false;
      error: "not_found" | "not_deletable" | "conflict" | "unknown";
    };

export type ReorderObjectSchemaFieldsResult =
  | { ok: true }
  | {
      ok: false;
      error: "not_found" | "invalid_order" | "conflict" | "unknown";
    };

export type UpdateFieldLayoutVisibilityResult =
  | { ok: true; hiddenFromLayout: boolean }
  | {
      ok: false;
      error: "not_found" | "required_field_cannot_hide" | "conflict" | "unknown";
    };

export async function updateFieldLayoutVisibilityOnObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  fieldApiName: string,
  hiddenFromLayout: boolean,
): Promise<UpdateFieldLayoutVisibilityResult> {
  return mutateSchemaDocument<UpdateFieldLayoutVisibilityResult>(
    supabase,
    organizationId,
    userId,
    schemaId,
    "updateFieldLayoutVisibilityOnObjectSchema",
    (existing) => {
      const index = existing.findIndex((field) => field.apiName === fieldApiName);
      if (index === -1) {
        return { result: { ok: false, error: "not_found" } };
      }

      const target = existing[index]!;

      if (hiddenFromLayout && !canHideFieldFromLayout(target)) {
        return { result: { ok: false, error: "required_field_cannot_hide" } };
      }

      const nextHidden = hiddenFromLayout === true;
      if (Boolean(target.hiddenFromLayout) === nextHidden) {
        return { result: { ok: true, hiddenFromLayout: nextHidden } };
      }

      const now = new Date().toISOString();
      const nextFields = [...existing];
      nextFields[index] = normalizeSchemaFieldLayoutVisibility({
        ...target,
        hiddenFromLayout: nextHidden ? true : undefined,
        updatedAt: now,
        updatedBy: userId,
      });

      return { write: { nextFields }, result: { ok: true, hiddenFromLayout: nextHidden } };
    },
  );
}

export async function reorderFieldsOnObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  orderedFieldApiNames: string[],
): Promise<ReorderObjectSchemaFieldsResult> {
  return mutateSchemaDocument<ReorderObjectSchemaFieldsResult>(
    supabase,
    organizationId,
    userId,
    schemaId,
    "reorderFieldsOnObjectSchema",
    (existing) => {
      const merged = applySchemaFieldOrder(existing, orderedFieldApiNames);
      if ("error" in merged) {
        return { result: { ok: false, error: merged.error } };
      }

      return { write: { nextFields: merged.fields }, result: { ok: true } };
    },
  );
}

export async function removeFieldFromObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  schemaId: string,
  fieldApiName: string,
): Promise<DeleteSchemaFieldResult> {
  return mutateSchemaDocument<DeleteSchemaFieldResult>(
    supabase,
    organizationId,
    userId,
    schemaId,
    "removeFieldFromObjectSchema",
    (existing) => {
      const target = existing.find((field) => field.apiName === fieldApiName);
      if (!target) {
        return { result: { ok: false, error: "not_found" } };
      }

      if (!isUserDeletableField(target)) {
        return { result: { ok: false, error: "not_deletable" } };
      }

      return {
        write: { nextFields: existing.filter((field) => field.apiName !== fieldApiName) },
        result: { ok: true },
      };
    },
  );
}

export type DeleteCustomObjectResult =
  | { ok: true; recordsDeleted: number }
  | {
      ok: false;
      error: "not_found" | "not_deletable" | "unknown";
    };

const LINK_DELETE_CHUNK = 100;

async function deleteObjectLinksForRecordIds(
  supabase: SupabaseClient,
  organizationId: string,
  recordIds: string[],
): Promise<{ ok: true } | { ok: false; error: "unknown" }> {
  for (let offset = 0; offset < recordIds.length; offset += LINK_DELETE_CHUNK) {
    const chunk = recordIds.slice(offset, offset + LINK_DELETE_CHUNK);

    const { error: fromError } = await supabase
      .from("object_links")
      .delete()
      .eq("org_id", organizationId)
      .in("from_record_id", chunk);

    if (fromError) {
      console.error("[workspace] deleteObjectLinksForRecordIds from", fromError);
      return { ok: false, error: "unknown" };
    }

    const { error: toError } = await supabase
      .from("object_links")
      .delete()
      .eq("org_id", organizationId)
      .in("to_record_id", chunk);

    if (toError) {
      console.error("[workspace] deleteObjectLinksForRecordIds to", toError);
      return { ok: false, error: "unknown" };
    }
  }

  return { ok: true };
}

export async function deleteCustomObjectSchema(
  supabase: SupabaseClient,
  organizationId: string,
  schemaId: string,
  options: { isDefault: boolean },
): Promise<DeleteCustomObjectResult> {
  if (options.isDefault) {
    return { ok: false, error: "not_deletable" };
  }

  const { data: schemaRow, error: schemaLookupError } = await supabase
    .from("custom_object_schemas")
    .select("id")
    .eq("id", schemaId)
    .eq("org_id", organizationId)
    .maybeSingle();

  if (schemaLookupError) {
    console.error("[workspace] deleteCustomObjectSchema lookup", schemaLookupError);
    return { ok: false, error: "unknown" };
  }

  if (!schemaRow) {
    return { ok: false, error: "not_found" };
  }

  const { data: records, error: recordsError } = await supabase
    .from("custom_records")
    .select("id")
    .eq("schema_id", schemaId)
    .eq("org_id", organizationId);

  if (recordsError) {
    console.error("[workspace] deleteCustomObjectSchema records", recordsError);
    return { ok: false, error: "unknown" };
  }

  const recordIds = (records ?? []).map((row) => row.id);

  if (recordIds.length > 0) {
    const links = await deleteObjectLinksForRecordIds(supabase, organizationId, recordIds);
    if (!links.ok) {
      return links;
    }

    const { error: recordsDeleteError } = await supabase
      .from("custom_records")
      .delete()
      .eq("schema_id", schemaId)
      .eq("org_id", organizationId);

    if (recordsDeleteError) {
      console.error("[workspace] deleteCustomObjectSchema records delete", recordsDeleteError);
      return { ok: false, error: "unknown" };
    }
  }

  const { error: schemaDeleteError } = await supabase
    .from("custom_object_schemas")
    .delete()
    .eq("id", schemaId)
    .eq("org_id", organizationId);

  if (schemaDeleteError) {
    console.error("[workspace] deleteCustomObjectSchema schema delete", schemaDeleteError);
    return { ok: false, error: "unknown" };
  }

  await bumpOrganizationSchemaVersion(supabase, organizationId);

  return { ok: true, recordsDeleted: recordIds.length };
}
