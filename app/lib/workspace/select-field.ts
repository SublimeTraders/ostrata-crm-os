import { isValidApiName, toApiName } from "@/lib/workspace/api-name";
import { getCountrySelectOptions, isCountryFieldType } from "@/lib/workspace/country-field";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

export const SELECT_FIELD_TYPE = "select" as const;

export type SelectFieldOption = {
  label: string;
  apiName: string;
};

export const DEAL_STAGE_SELECT_OPTIONS: readonly SelectFieldOption[] = [
  { label: "Qualification", apiName: "qualification" },
  { label: "Solution Review", apiName: "solution_review" },
  { label: "Proposal Sent", apiName: "proposal_sent" },
  { label: "Negotiation", apiName: "negotiation" },
  { label: "Closed Won", apiName: "closed_won" },
  { label: "Closed Lost", apiName: "closed_lost" },
] as const;

/**
 * Adds canonical picklist options missing from an existing list, placed in canonical order
 * without reordering options the admin already configured.
 */
export function mergeMissingSelectOptions(
  existing: SelectFieldOption[],
  canonical: readonly SelectFieldOption[],
): SelectFieldOption[] {
  const result = [...existing];
  const apiSet = new Set(result.map((option) => option.apiName.toLowerCase()));

  for (let i = 0; i < canonical.length; i++) {
    const option = canonical[i]!;
    if (apiSet.has(option.apiName.toLowerCase())) {
      continue;
    }

    let insertAt = result.length;

    for (let j = i - 1; j >= 0; j--) {
      const previous = canonical[j]!;
      const previousIndex = result.findIndex(
        (row) => row.apiName.toLowerCase() === previous.apiName.toLowerCase(),
      );
      if (previousIndex >= 0) {
        insertAt = previousIndex + 1;
        break;
      }
    }

    if (insertAt === result.length) {
      for (let j = i + 1; j < canonical.length; j++) {
        const next = canonical[j]!;
        const nextIndex = result.findIndex(
          (row) => row.apiName.toLowerCase() === next.apiName.toLowerCase(),
        );
        if (nextIndex >= 0) {
          insertAt = nextIndex;
          break;
        }
      }
    }

    result.splice(insertAt, 0, { ...option });
    apiSet.add(option.apiName.toLowerCase());
  }

  return result;
}

export function isSelectFieldType(type: string): boolean {
  return type === SELECT_FIELD_TYPE || type.startsWith("select:");
}

/** Select and country fields store picklist values the same way. */
export function isPicklistFieldType(type: string): boolean {
  return isSelectFieldType(type) || isCountryFieldType(type);
}

export function selectOptionFromLabel(label: string, apiName?: string): SelectFieldOption {
  const trimmed = label.trim();
  const resolvedApiName = apiName?.trim() || toApiName(trimmed);
  return {
    label: trimmed,
    apiName: resolvedApiName || "option",
  };
}

/** Parse legacy `select: A · B` strings into structured options. */
export function parseLegacySelectType(type: string): SelectFieldOption[] {
  if (!type.startsWith("select:")) {
    return [];
  }

  return type
    .slice("select:".length)
    .split("·")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((label) => selectOptionFromLabel(label));
}

export function parseSelectOptionsFromRecord(
  record: Record<string, unknown>,
): SelectFieldOption[] {
  const raw = record.select_options;
  if (!Array.isArray(raw)) {
    return [];
  }

  const options: SelectFieldOption[] = [];

  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    const label = typeof row.label === "string" ? row.label.trim() : "";
    if (!label) continue;

    const apiName =
      typeof row.api_name === "string" && row.api_name.trim()
        ? row.api_name.trim()
        : toApiName(label);

    if (!apiName) continue;

    options.push({ label, apiName });
  }

  return options;
}

export function getSelectOptionsForField(
  field: Pick<SchemaFieldDefinition, "type" | "selectOptions">,
): SelectFieldOption[] {
  if (isCountryFieldType(field.type)) {
    return getCountrySelectOptions();
  }
  if (field.selectOptions?.length) {
    return field.selectOptions;
  }
  return parseLegacySelectType(field.type);
}

export function getSelectOptionLabels(
  field: Pick<SchemaFieldDefinition, "type" | "selectOptions">,
): string[] {
  return getSelectOptionsForField(field).map((option) => option.label);
}

export function normalizeSelectFieldType(
  field: SchemaFieldDefinition,
): SchemaFieldDefinition {
  if (!isSelectFieldType(field.type)) {
    return field;
  }

  const selectOptions =
    field.selectOptions?.length ? field.selectOptions : parseLegacySelectType(field.type);

  return {
    ...field,
    type: SELECT_FIELD_TYPE,
    selectOptions,
    maxLength: null,
  };
}

export function serializeSelectOptions(
  options: SelectFieldOption[],
): Record<string, string>[] {
  return options.map((option) => ({
    label: option.label,
    api_name: option.apiName,
  }));
}

/** Drop blank rows; keep partially filled rows for validation to reject. */
export function normalizeDraftSelectOptions(
  options: SelectFieldOption[],
): SelectFieldOption[] {
  return options
    .filter((option) => option.label.trim() || option.apiName.trim())
    .map((option) => ({
      label: option.label.trim(),
      apiName: option.apiName.trim(),
    }));
}

export function validateSelectOptions(
  options: SelectFieldOption[],
): { ok: true } | { ok: false; error: string } {
  const labels = new Set<string>();
  const apiNames = new Set<string>();

  for (const option of options) {
    const label = option.label.trim();
    const apiName = option.apiName.trim();

    if (!label) {
      return { ok: false, error: "Each picklist value needs a label." };
    }

    if (!apiName || !isValidApiName(apiName)) {
      return { ok: false, error: "Each picklist value needs a valid API name." };
    }

    const labelKey = label.toLowerCase();
    if (labels.has(labelKey)) {
      return { ok: false, error: `Duplicate label: ${label}` };
    }
    labels.add(labelKey);

    const apiKey = apiName.toLowerCase();
    if (apiNames.has(apiKey)) {
      return { ok: false, error: `Duplicate API name: ${apiName}` };
    }
    apiNames.add(apiKey);
  }

  return { ok: true };
}
