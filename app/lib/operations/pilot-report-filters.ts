import type { StructuredSearchFilters } from "@/lib/ai/structured-search-filters";
import { parseStructuredSearchFilters } from "@/lib/ai/structured-search-filters";
import { describePilotFilters } from "@/lib/operations/pilot-record-filters";
import type { PilotSearchFiltersSpec } from "@/lib/operations/types";
import type { ListPilotRecordsQueryFilters } from "@/lib/operations/pilot-record-filters";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export function pilotSearchFiltersToStructured(
  spec?: PilotSearchFiltersSpec,
): StructuredSearchFilters | undefined {
  if (!spec) return undefined;
  return {
    created_date_range: spec.created_date_range,
    updated_date_range: spec.updated_date_range,
    text_search: spec.text_search,
    field_filters: spec.field_filters,
  };
}

export function resolveReportListFilters(
  schema: CustomObjectSchemaListItem,
  spec?: PilotSearchFiltersSpec,
  userMessage?: string,
): {
  listFilters?: ListPilotRecordsQueryFilters;
  filterSummary: string;
} {
  const structured = pilotSearchFiltersToStructured(spec);
  if (!structured) {
    return { listFilters: undefined, filterSummary: "" };
  }

  const parsed = parseStructuredSearchFilters(schema, structured, { userMessage });
  const filterSummary = describePilotFilters(parsed) ?? "";
  const hasFilters =
    Boolean(parsed.dateRange) ||
    parsed.fields.length > 0 ||
    Boolean(parsed.textSearch?.phrases.length);

  if (!hasFilters) {
    return { listFilters: undefined, filterSummary: "" };
  }

  return {
    listFilters: {
      dateRange: parsed.dateRange,
      fieldFilters: parsed.fields,
      textSearch: parsed.textSearch,
    },
    filterSummary,
  };
}
