import { extractKeyValuePairs, stripKeyValuePairs } from "@/lib/operations/field-values";
import { extractObjectHintFromCommandArgs } from "@/lib/operations/extract-object-hint";
import type { PilotReportGroupBy } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export type ParsedReportArgs = {
  objectHint: string | null;
  filterText: string;
  fieldFilters: Record<string, string>;
  groupBy: PilotReportGroupBy | null;
};

const BY_STAGE_PATTERN = /\bby\s+(\w[\w\s]*?)(?:\s*$|\s+(?:for|in|with|created|updated))/i;

export function parseReportArgs(
  args: string,
  schemas: CustomObjectSchemaListItem[],
): ParsedReportArgs {
  const fieldFilters = extractKeyValuePairs(args);
  let remainder = stripKeyValuePairs(args).trim();

  let groupBy: PilotReportGroupBy | null = null;
  const byMatch = remainder.match(/\s+(?:by|par)\s+(.+)$/i);
  if (byMatch) {
    const byClause = byMatch[1]!.trim();
    remainder = remainder.slice(0, byMatch.index).trim();

    const fieldHint = byClause.split(/\s+/)[0] ?? byClause;
    const measureMatch = byClause.match(/\b(sum|total)\s+(?:of\s+)?(\w+)/i);
    if (measureMatch) {
      groupBy = {
        field: fieldHint,
        measure: "sum",
        sumField: measureMatch[2]!.trim(),
      };
    } else {
      groupBy = {
        field: fieldHint,
        measure: "count",
      };
    }
  }

  const { objectHint, filterText } = extractObjectHintFromCommandArgs(remainder, schemas);

  return {
    objectHint,
    filterText,
    fieldFilters,
    groupBy,
  };
}

export function inferGroupByFromFilterText(
  filterText: string,
  schema: CustomObjectSchemaListItem,
): PilotReportGroupBy | null {
  const match = filterText.match(BY_STAGE_PATTERN);
  if (!match) return null;

  const fieldHint = match[1]!.trim();
  const field = schema.fields.find(
    (f) =>
      f.apiName.toLowerCase() === fieldHint.toLowerCase() ||
      f.name.toLowerCase() === fieldHint.toLowerCase(),
  );
  if (!field) return null;

  return { field: field.apiName, measure: "count" };
}

export function defaultReportColumnApiNames(schema: CustomObjectSchemaListItem): string[] {
  const preferred = ["name", "title", "first_name", "last_name", "email", "stage", "status"];
  const picked: string[] = [];
  const seen = new Set<string>();

  for (const api of preferred) {
    const field = schema.fields.find((f) => f.apiName === api);
    if (field && !seen.has(api)) {
      picked.push(api);
      seen.add(api);
    }
  }

  for (const field of schema.fields) {
    if (picked.length >= 6) break;
    if (field.apiName === "id") continue;
    if (seen.has(field.apiName)) continue;
    if (field.type === "lookup") continue;
    picked.push(field.apiName);
    seen.add(field.apiName);
  }

  if (picked.length === 0 && schema.fields.length > 0) {
    return [schema.fields[0]!.apiName];
  }

  return picked;
}
