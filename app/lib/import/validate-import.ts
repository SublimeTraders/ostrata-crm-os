import type { SupabaseClient } from "@supabase/supabase-js";

import {
  autoNumberMappingWarning,
  listImportMappableFields,
} from "@/lib/import/import-field-rules";
import {
  findExistingRecordMatch,
  loadMatchIndex,
  resolveDuplicateAction,
} from "@/lib/import/match-records";
import { normalizeNameForMatch } from "@/lib/import/normalize-match";
import type {
  ImportColumnMapping,
  ImportDuplicateMode,
  ImportEmbeddedObjectConfig,
  ImportJobConfig,
  ImportSchemaSnapshot,
  ImportValidationError,
  ImportValidationResult,
  ImportValidationSummary,
  ImportWarning,
  ParsedImportFile,
} from "@/lib/import/types";
import { getMissingRequiredFields } from "@/lib/operations/field-values";
import { normalizePilotRecordValuesForSave } from "@/lib/operations/normalize-pilot-record-values";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { isLookupField } from "@/lib/workspace/object-links";
import { getSelectOptionsForField, isPicklistFieldType } from "@/lib/workspace/select-field";

const EVENTS_OBJECT_NAME = "Events";

function mapRowValues(
  row: Record<string, string>,
  mappings: ImportColumnMapping[],
): Record<string, string> {
  const values: Record<string, string> = {};
  for (const mapping of mappings) {
    const raw = row[mapping.fileColumn];
    if (raw == null) {
      continue;
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      continue;
    }
    values[mapping.fieldApiName] = trimmed;
  }
  return values;
}

function validateSelectValues(
  schema: CustomObjectSchemaListItem,
  values: Record<string, string>,
  row: number,
): ImportValidationError[] {
  const errors: ImportValidationError[] = [];
  for (const field of schema.fields) {
    if (!isPicklistFieldType(field.type)) {
      continue;
    }
    const raw = values[field.apiName]?.trim();
    if (!raw) {
      continue;
    }
    const options = getSelectOptionsForField(field);
    const match = options.some(
      (option) =>
        option.label.toLowerCase() === raw.toLowerCase() ||
        option.apiName.toLowerCase() === raw.toLowerCase(),
    );
    if (!match) {
      errors.push({
        row,
        column: field.name,
        message: `Invalid value "${raw}" for ${field.name}. Use a listed option.`,
      });
    }
  }
  return errors;
}

function collectMappingWarnings(input: {
  parsed: ParsedImportFile;
  schema: CustomObjectSchemaListItem;
  mappings: ImportColumnMapping[];
}): ImportWarning[] {
  const warnings: ImportWarning[] = [];
  const fieldByApi = new Map(input.schema.fields.map((field) => [field.apiName, field]));

  for (const mapping of input.mappings) {
    const field = fieldByApi.get(mapping.fieldApiName);
    if (!field) {
      continue;
    }
    const samples = input.parsed.rows.map((row) => row[mapping.fileColumn] ?? "").filter(Boolean);
    const message = autoNumberMappingWarning({
      fileColumn: mapping.fileColumn,
      field,
      sampleValues: samples,
    });
    if (message) {
      warnings.push({
        code: "auto_number_column",
        message,
        fileColumn: mapping.fileColumn,
        fieldApiName: mapping.fieldApiName,
      });
    }
  }

  return warnings;
}

function buildEmbeddedRows(input: {
  parsed: ParsedImportFile;
  embedded: ImportEmbeddedObjectConfig;
}): Map<string, Record<string, string>> {
  const rows = new Map<string, Record<string, string>>();
  for (const row of input.parsed.rows) {
    const key = row[input.embedded.matchKeyColumn]?.trim();
    if (!key) {
      continue;
    }
    const normalized = normalizeNameForMatch(key);
    if (rows.has(normalized)) {
      continue;
    }
    rows.set(normalized, mapRowValues(row, input.embedded.mappings));
  }
  return rows;
}

async function validateObjectRows(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  rows: Array<{ rowNumber: number; values: Record<string, string> }>;
  duplicateMode: ImportDuplicateMode;
  matchIndex?: Awaited<ReturnType<typeof loadMatchIndex>>;
}): Promise<{
  errors: ImportValidationError[];
  creates: number;
  updates: number;
  skips: number;
}> {
  const errors: ImportValidationError[] = [];
  let creates = 0;
  let updates = 0;
  let skips = 0;

  const index =
    input.matchIndex ??
    (await loadMatchIndex(input.supabase, input.organizationId, input.schema));

  for (const item of input.rows) {
    const normalized = normalizePilotRecordValuesForSave(input.schema.fields, item.values);
    const missing = getMissingRequiredFields(input.schema, normalized);
    if (missing.length > 0) {
      errors.push({
        row: item.rowNumber,
        message: `Missing required fields: ${missing.map((field) => field.name).join(", ")}.`,
      });
      continue;
    }

    errors.push(...validateSelectValues(input.schema, normalized, item.rowNumber));

    const existing = await findExistingRecordMatch(input.supabase, {
      organizationId: input.organizationId,
      schema: input.schema,
      values: normalized,
      index,
    });
    const action = resolveDuplicateAction(input.duplicateMode, existing);
    if (action === "create") {
      creates += 1;
    } else if (action === "update") {
      updates += 1;
    } else {
      skips += 1;
    }
  }

  return { errors, creates, updates, skips };
}

export async function validateImportJob(input: {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  parsed: ParsedImportFile;
  primarySchema: CustomObjectSchemaListItem;
  embeddedSchema?: CustomObjectSchemaListItem | null;
  duplicateMode: ImportDuplicateMode;
  config: ImportJobConfig;
}): Promise<ImportValidationResult> {
  const errors: ImportValidationError[] = [];
  const warnings = collectMappingWarnings({
    parsed: input.parsed,
    schema: input.primarySchema,
    mappings: input.config.primaryMappings,
  });

  if (input.embeddedSchema && input.config.embedded?.enabled) {
    warnings.push(
      ...collectMappingWarnings({
        parsed: input.parsed,
        schema: input.embeddedSchema,
        mappings: input.config.embedded.mappings,
      }),
    );
  }

  if (input.primarySchema.name === EVENTS_OBJECT_NAME) {
    const { data: calendarRow } = await input.supabase
      .from("user_composio_connections")
      .select("id")
      .eq("user_id", input.userId)
      .eq("toolkit", "googlecalendar")
      .eq("status", "active")
      .limit(1)
      .maybeSingle();
    if (!calendarRow) {
      warnings.push({
        code: "events_calendar_disconnected",
        message:
          "Google Calendar is not connected for your account. Events will import into OSTRATA but may not sync until you connect Calendar in Personal → Connect.",
      });
    }
  }

  const requiredMapped = new Set(
    input.config.primaryMappings.map((mapping) => mapping.fieldApiName),
  );
  const requiredFields = listImportMappableFields(input.primarySchema).filter(
    (field) => field.required,
  );
  for (const field of requiredFields) {
    if (!requiredMapped.has(field.apiName) && !isLookupField(field)) {
      errors.push({
        row: 0,
        message: `Required field "${field.name}" is not mapped to any column.`,
      });
    }
  }

  let embeddedCreates = 0;
  let embeddedUpdates = 0;
  let embeddedSkips = 0;

  if (input.embeddedSchema && input.config.embedded?.enabled) {
    const embedded = input.config.embedded;
    if (!embedded.matchKeyColumn.trim()) {
      errors.push({ row: 0, message: "Choose a column to identify related records." });
    }
    if (!embedded.linkFieldApiName.trim()) {
      errors.push({ row: 0, message: "Choose the lookup field that links to the related object." });
    }
    if (!embedded.mappings.length) {
      errors.push({ row: 0, message: "Map at least one column to the related object." });
    } else {
      const embeddedRows = buildEmbeddedRows({
        parsed: input.parsed,
        embedded,
      });
      const embeddedValidationRows = [...embeddedRows.entries()].map(
        ([key, values], index) => ({
          rowNumber: index + 1,
          values: {
            ...values,
            name: values.name?.trim() || key,
          },
        }),
      );

      const embeddedResult = await validateObjectRows({
        supabase: input.supabase,
        organizationId: input.organizationId,
        schema: input.embeddedSchema,
        rows: embeddedValidationRows,
        duplicateMode: input.duplicateMode,
      });
      errors.push(...embeddedResult.errors);
      embeddedCreates = embeddedResult.creates;
      embeddedUpdates = embeddedResult.updates;
      embeddedSkips = embeddedResult.skips;
    }
  }

  const primaryRows = input.parsed.rows.map((row, index) => ({
    rowNumber: index + 1,
    values: mapRowValues(row, input.config.primaryMappings),
  }));

  const primaryResult = await validateObjectRows({
    supabase: input.supabase,
    organizationId: input.organizationId,
    schema: input.primarySchema,
    rows: primaryRows,
    duplicateMode: input.duplicateMode,
  });
  errors.push(...primaryResult.errors);

  const summary: ImportValidationSummary = {
    totalRows: input.parsed.rows.length,
    primaryCreates: primaryResult.creates,
    primaryUpdates: primaryResult.updates,
    primarySkips: primaryResult.skips,
    embeddedCreates,
    embeddedUpdates,
    embeddedSkips,
  };

  return {
    ok: errors.length === 0,
    errors,
    summary,
    warnings: [...warnings, ...(input.config.warnings ?? [])],
  };
}

export function buildSchemaSnapshot(input: {
  primary: CustomObjectSchemaListItem;
  embedded?: CustomObjectSchemaListItem | null;
}): ImportSchemaSnapshot {
  const toItem = (schema: CustomObjectSchemaListItem) => ({
    id: schema.id,
    name: schema.name,
    apiName: schema.apiName,
    fields: schema.fields.map((field) => ({
      apiName: field.apiName,
      name: field.name,
      type: field.type,
      required: Boolean(field.required),
    })),
  });

  return {
    primary: toItem(input.primary),
    embedded: input.embedded ? toItem(input.embedded) : undefined,
  };
}

export { mapRowValues, buildEmbeddedRows };
