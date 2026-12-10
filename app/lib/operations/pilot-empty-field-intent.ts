import type { StructuredFieldFilter, StructuredSearchFilters } from "@/lib/ai/structured-search-filters";
import {
  hasEmptyFieldIntent,
  parsePilotRecordFilters,
} from "@/lib/operations/pilot-record-filters";
import { userMessageToFilterText } from "@/lib/operations/pilot-text-search";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

const EMPTY_TEXT_SEARCH_JUNK =
  /^(?:no\s+)?(?:company|companies|assignee|owner|email|phone|deal|contact|soci[eé]t[eé]|source|email|t[eé]l[eé]phone)(?:\s+filled(?:\s+in)?)?$|^(?:pas\s+de\s+)?(?:source|email|soci[eé]t[eé]|entreprise|t[eé]l[eé]phone)(?:\s+de\s+contact)?$/i;

function mergeFieldFilters(
  existing: StructuredFieldFilter[] | undefined,
  incoming: StructuredFieldFilter[],
): StructuredFieldFilter[] {
  const merged = [...(existing ?? [])];
  const keys = new Set(merged.map((item) => `${item.field}::${item.operator ?? "eq"}`));

  for (const item of incoming) {
    const key = `${item.field}::${item.operator ?? "eq"}`;
    if (keys.has(key)) continue;
    keys.add(key);
    merged.push(item);
  }

  return merged;
}

export function inferEmptyFieldFiltersFromUserMessage(
  schema: CustomObjectSchemaListItem,
  userMessage: string,
): StructuredFieldFilter[] {
  if (!hasEmptyFieldIntent(userMessage)) {
    return [];
  }

  const remainder = userMessageToFilterText(userMessage, schema);
  const parsed = parsePilotRecordFilters(
    schema,
    remainder || userMessage,
    {},
    { userMessage },
  );

  return parsed.fields
    .filter((field) => field.empty === "empty")
    .map((field) => ({
      field: field.fieldApiName,
      operator: "is_empty",
    }));
}

export function augmentStructuredSearchWithEmptyFieldFilters(
  schema: CustomObjectSchemaListItem,
  structured: StructuredSearchFilters | undefined,
  userMessage: string | undefined,
): StructuredSearchFilters | undefined {
  if (!userMessage?.trim()) {
    return structured;
  }

  const inferred = inferEmptyFieldFiltersFromUserMessage(schema, userMessage);
  const hasEmptyIntent = hasEmptyFieldIntent(userMessage);

  const next: StructuredSearchFilters = { ...(structured ?? {}) };

  if (inferred.length > 0) {
    next.field_filters = mergeFieldFilters(next.field_filters, inferred);
  }

  if (hasEmptyIntent) {
    const text = next.text_search?.trim();
    if (text && EMPTY_TEXT_SEARCH_JUNK.test(text)) {
      delete next.text_search;
    }
  }

  const hasContent =
    Boolean(next.created_date_range) ||
    Boolean(next.updated_date_range) ||
    Boolean(next.text_search) ||
    Boolean(next.field_filters?.length) ||
    Boolean(next.related_filters?.length) ||
    Boolean(next.has_related) ||
    next.has_attachments != null;

  return hasContent ? next : structured;
}
