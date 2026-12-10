import type { FieldFilter } from "@/lib/operations/pilot-record-filters";
import type {
  EffectiveStandardViewLayout,
  StandardViewRecord,
  StandardViewStoredFilter,
  StandardViewType,
  StandardViewUserPreferences,
} from "@/lib/standard-views/types";

export function parseStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0);
}

export function parseStoredFilters(value: unknown): StandardViewStoredFilter[] {
  if (!Array.isArray(value)) return [];
  const out: StandardViewStoredFilter[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.fieldApiName !== "string" || !row.fieldApiName.trim()) continue;
    const filter: StandardViewStoredFilter = {
      fieldApiName: row.fieldApiName.trim(),
    };
    if (Array.isArray(row.matchValues)) {
      filter.matchValues = row.matchValues.filter(
        (v): v is string => typeof v === "string",
      );
    }
    if (typeof row.numericOp === "string") {
      filter.numericOp = row.numericOp as FieldFilter["numericOp"];
    }
    if (typeof row.numericValue === "number") {
      filter.numericValue = row.numericValue;
    }
    if (typeof row.dateOp === "string") {
      filter.dateOp = row.dateOp as FieldFilter["dateOp"];
    }
    if (typeof row.dateValue === "string") {
      filter.dateValue = row.dateValue;
    }
    if (row.empty === "empty" || row.empty === "not_empty") {
      filter.empty = row.empty;
    }
    if (typeof row.userPhrase === "string") {
      filter.userPhrase = row.userPhrase;
    }
    out.push(filter);
  }
  return out;
}

export function parseViewType(value: unknown): StandardViewType {
  return value === "kanban" ? "kanban" : "list";
}

export function parseAllowedTypes(value: unknown): StandardViewType[] {
  if (!Array.isArray(value) || value.length === 0) return ["list"];
  const types = value
    .filter((v): v is StandardViewType => v === "list" || v === "kanban");
  return types.length > 0 ? types : ["list"];
}

export function storedFiltersToFieldFilters(
  filters: StandardViewStoredFilter[],
  fieldLabelByApiName: Map<string, string>,
): FieldFilter[] {
  return filters.map((f) => ({
    fieldApiName: f.fieldApiName,
    fieldLabel: fieldLabelByApiName.get(f.fieldApiName) ?? f.fieldApiName,
    matchValues: f.matchValues ?? [],
    userPhrase: f.userPhrase ?? "",
    numericOp: f.numericOp,
    numericValue: f.numericValue,
    dateOp: f.dateOp,
    dateValue: f.dateValue,
    empty: f.empty,
  }));
}

export function resolveEffectiveLayout(
  view: StandardViewRecord,
  prefs: StandardViewUserPreferences | null,
): EffectiveStandardViewLayout {
  const columns = prefs?.columns?.length ? prefs.columns : view.columns;
  const filters = prefs?.filters ?? view.filters;
  let viewType = prefs?.preferredViewType ?? view.viewType;
  if (!view.allowedTypes.includes(viewType)) {
    viewType = view.allowedTypes[0] ?? "list";
  }
  return {
    columns,
    filters,
    viewType,
    searchFields: view.searchFields,
    kanbanFieldApiName: view.kanbanFieldApiName,
    allowedTypes: view.allowedTypes,
  };
}
