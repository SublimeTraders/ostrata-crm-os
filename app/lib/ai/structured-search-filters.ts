import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { lookupFilterShouldBecomeNameSearch } from "@/lib/operations/pilot-name-search-intent";
import {
  isCountryFieldType,
  isKnownCountryFilterValue,
} from "@/lib/workspace/country-field";
import { isDateLikeField } from "@/lib/workspace/schema-definition";
import {
  buildDateFieldFilter,
  buildEmptyFieldFilter,
  buildFieldFilter,
  buildHasRelatedFilterForChildObject,
  buildNumericFieldFilter,
  consolidateFieldFilters,
  isFieldAssignmentPhrase,
  isNumericFieldType,
  parsePilotRecordFilters,
  promoteInvalidCountryFiltersToTextSearch,
  promoteMisplacedLookupFiltersToNameSearch,
  resolvePicklistFieldFilter,
  splitOrValuePhrases,
  type FieldFilter,
  type HasRelatedFilter,
  type NumericOp,
  type PilotRecordFilters,
} from "@/lib/operations/pilot-record-filters";
import {
  augmentStructuredSearchWithRelatedFilters,
} from "@/lib/operations/pilot-related-filter-intent";
import { augmentStructuredSearchWithEmptyFieldFilters } from "@/lib/operations/pilot-empty-field-intent";
import { hasEmptyFieldIntent } from "@/lib/operations/pilot-record-filters";
import { buildRelatedFieldFilters } from "@/lib/operations/pilot-related-field-filters";
import {
  coerceModelDateFilterValue,
  formatIsoDateLocal,
  inferRelativeDateOperatorFromUserMessage,
  normalizeRecordDateValue,
  type DateFieldOp,
} from "@/lib/operations/pilot-date-field-filter";
import { textSearchIsQuestionPhrase } from "@/lib/operations/pilot-count-intent";
import {
  textSearchIsConjunctionJunk,
  textSearchIsFilterSentence,
  textSearchIsQualifierJunk,
} from "@/lib/operations/pilot-query-intent";
import { textSearchIsFollowUpPronoun } from "@/lib/operations/pilot-thread-context";
import {
  buildTextSearchFilter,
  isNameLikeFieldHint,
  mergeTextSearchFilters,
  textSearchFromNameFieldHint,
  textSearchLooksLikeFieldCriteria,
  type TextSearchFilter,
} from "@/lib/operations/pilot-text-search";

const DATE_RANGE_VALUES = new Set([
  "today",
  "yesterday",
  "this_week",
  "last_week",
  "this_month",
  "last_month",
]);

const NUMERIC_OPS = new Set<NumericOp>(["eq", "gt", "gte", "lt", "lte"]);
const EMPTY_OPS = new Set(["is_empty", "is_null", "empty", "null", "missing", "blank"]);
const NOT_EMPTY_OPS = new Set([
  "is_not_empty",
  "is_not_null",
  "not_empty",
  "not_null",
  "has_value",
]);

export type StructuredFieldFilter = {
  field: string;
  value?: string;
  values?: string[];
  /** For number/currency fields: gt = greater than (strict), gte, lt, lte, eq. */
  operator?: string;
};

export type StructuredSearchFilters = {
  created_date_range?: string;
  updated_date_range?: string;
  /** Free-text search on record display labels (name/title/contact name). ANDs with field_filters. */
  text_search?: string;
  field_filters?: StructuredFieldFilter[];
  /** Parent records filtered by related child object (EXISTS / NOT EXISTS). */
  has_related?: {
    child_object: string;
    exists?: boolean;
  };
  /** Cross-object joins — filter by fields on related parent/child objects. */
  related_filters?: Array<{
    related_object: string;
    via?: string[];
    exists?: boolean;
    field_filters?: StructuredFieldFilter[];
  }>;
  /** When true, only records with uploaded file attachments. */
  has_attachments?: boolean;
};

function mergeTextSearch(
  existing: TextSearchFilter | undefined,
  next: TextSearchFilter | null,
): TextSearchFilter | undefined {
  if (!next) return existing;
  if (!existing) return next;
  return mergeTextSearchFilters(existing, next);
}

export function fieldFiltersFromStructured(
  schema: CustomObjectSchemaListItem,
  structured: StructuredSearchFilters | undefined,
  userMessage?: string,
): { fields: FieldFilter[]; textSearch?: TextSearchFilter } {
  const dateIntent = userMessage?.trim()
    ? inferRelativeDateOperatorFromUserMessage(userMessage)
    : null;
  const built: FieldFilter[] = [];
  let textSearch: TextSearchFilter | undefined;

  for (const item of structured?.field_filters ?? []) {
    const fieldHint = item.field?.trim();
    if (!fieldHint) continue;

    const valueRaw = item.value?.trim() ?? "";
    const phrases =
      item.values?.map((v) => v.trim()).filter(Boolean) ??
      (valueRaw ? splitOrValuePhrases(valueRaw) : []);

    const schemaField = schema.fields.find(
      (f) =>
        f.apiName.toLowerCase() === fieldHint.toLowerCase() ||
        f.name.toLowerCase() === fieldHint.toLowerCase(),
    );

    const opRaw = item.operator?.trim().toLowerCase();
    const numericOp = opRaw && NUMERIC_OPS.has(opRaw as NumericOp) ? (opRaw as NumericOp) : undefined;
    const dateOp = numericOp as DateFieldOp | undefined;

    if (opRaw && EMPTY_OPS.has(opRaw)) {
      const emptyFilter = buildEmptyFieldFilter(schema, fieldHint, "empty");
      if (emptyFilter) {
        built.push(emptyFilter);
        continue;
      }
    }

    if (opRaw && NOT_EMPTY_OPS.has(opRaw)) {
      const notEmptyFilter = buildEmptyFieldFilter(schema, fieldHint, "not_empty");
      if (notEmptyFilter) {
        built.push(notEmptyFilter);
        continue;
      }
    }

    if (
      !numericOp &&
      valueRaw &&
      EMPTY_OPS.has(valueRaw.toLowerCase()) &&
      phrases.length <= 1
    ) {
      const emptyFilter = buildEmptyFieldFilter(schema, fieldHint, "empty");
      if (emptyFilter) {
        built.push(emptyFilter);
        continue;
      }
    }

    if (isDateLikeField(schemaField)) {
      if (dateOp && valueRaw) {
        const dateFilter = buildDateFieldFilter(schema, fieldHint, dateOp, valueRaw);
        if (dateFilter) {
          built.push(dateFilter);
          continue;
        }
      }

      if (!dateOp && valueRaw) {
        const coerced = coerceModelDateFilterValue(valueRaw);
        if (coerced) {
          const dateFilter = buildDateFieldFilter(
            schema,
            fieldHint,
            coerced.op,
            coerced.anchorIso,
          );
          if (dateFilter) {
            built.push(dateFilter);
            continue;
          }
        }
      }

      const isoPhrases = phrases
        .map((phrase) => {
          const coerced = coerceModelDateFilterValue(phrase);
          if (coerced) {
            return { kind: "coerced" as const, ...coerced };
          }
          const iso = normalizeRecordDateValue(phrase);
          return iso ? { kind: "iso" as const, iso } : null;
        })
        .filter(Boolean);

      const coercedPhrase = isoPhrases.find((p) => p?.kind === "coerced");
      if (coercedPhrase && coercedPhrase.kind === "coerced") {
        const dateFilter = buildDateFieldFilter(
          schema,
          fieldHint,
          coercedPhrase.op,
          coercedPhrase.anchorIso,
        );
        if (dateFilter) {
          built.push(dateFilter);
          continue;
        }
      }

      const isoOnly = isoPhrases
        .filter((p): p is { kind: "iso"; iso: string } => p?.kind === "iso")
        .map((p) => p.iso);

      if (isoOnly.length >= 2) {
        const filter = buildFieldFilter(schema, fieldHint, isoOnly.join(" or "));
        if (filter) {
          built.push(filter);
          continue;
        }
      }

      if (isoOnly.length === 1) {
        if (dateIntent) {
          const dateFilter = buildDateFieldFilter(
            schema,
            fieldHint,
            dateIntent,
            formatIsoDateLocal(new Date()),
          );
          if (dateFilter) {
            built.push({
              ...dateFilter,
              userPhrase: dateIntent === "gt" ? "after today" : "before today",
            });
            continue;
          }
        }

        const dateFilter = buildDateFieldFilter(schema, fieldHint, "eq", isoOnly[0]!);
        if (dateFilter) {
          built.push(dateFilter);
          continue;
        }
      }

      continue;
    }

    if (phrases.length === 0) {
      continue;
    }

    if (schemaField && isCountryFieldType(schemaField.type)) {
      const joined = phrases.join(" or ");
      if (!isKnownCountryFilterValue(joined)) {
        const asText = buildTextSearchFilter(joined, "matching", "record_name");
        if (asText) {
          textSearch = mergeTextSearch(textSearch, asText);
        }
        continue;
      }
    }

    if (
      schemaField &&
      lookupFilterShouldBecomeNameSearch(schema, schemaField, userMessage)
    ) {
      const joined = phrases.join(" or ");
      const asText = buildTextSearchFilter(joined, "matching", "record_name");
      if (asText) {
        textSearch = mergeTextSearch(textSearch, asText);
      }
      continue;
    }

    if (schemaField && isNumericFieldType(schemaField.type)) {
      const valuePhrase = phrases.join(" or ");
      const numeric = numericOp
        ? buildNumericFieldFilter(schema, fieldHint, numericOp, valuePhrase)
        : buildFieldFilter(schema, fieldHint, valuePhrase);
      if (numeric) {
        built.push(numeric);
        continue;
      }
    }

    const nameSearch = textSearchFromNameFieldHint(
      schema,
      fieldHint,
      phrases.join(" or "),
      Boolean(schemaField && !isNameLikeFieldHint(fieldHint)),
    );
    if (nameSearch) {
      textSearch = mergeTextSearch(textSearch, nameSearch);
      continue;
    }

    const filter = buildFieldFilter(schema, fieldHint, phrases.join(" or "));
    if (filter) built.push(filter);
  }

  return { fields: consolidateFieldFilters(built), textSearch };
}

export function buildFilterInputsFromStructured(
  schema: CustomObjectSchemaListItem,
  structured: StructuredSearchFilters | undefined,
): { filterText: string; kvFilters: Record<string, string> } {
  if (!structured) {
    return { filterText: "", kvFilters: {} };
  }

  const textParts: string[] = [];
  const kvFilters: Record<string, string> = {};

  if (
    structured.created_date_range &&
    DATE_RANGE_VALUES.has(structured.created_date_range)
  ) {
    textParts.push(`created ${structured.created_date_range.replace(/_/g, " ")}`);
  }

  if (
    structured.updated_date_range &&
    DATE_RANGE_VALUES.has(structured.updated_date_range)
  ) {
    textParts.push(`updated ${structured.updated_date_range.replace(/_/g, " ")}`);
  }

  // Do NOT re-parse field_filters here - they are already correctly handled by
  // fieldFiltersFromStructured with operators preserved. Re-parsing through
  // kvFilters drops the operator, causing lt/gt/gte/lte to be treated as eq.
  // Only date ranges (created_date_range, updated_date_range) need text parsing.

  return { filterText: textParts.join(" "), kvFilters };
}

function picklistFilterFromTextSearchPhrase(
  schema: CustomObjectSchemaListItem,
  raw: string,
): FieldFilter | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const stripped = trimmed
    .replace(/^(?:that|who)\s+are\s+/i, "")
    .replace(/^are\s+(?:a\s+|an\s+)?/i, "")
    .trim();

  return (
    resolvePicklistFieldFilter(schema, stripped) ??
    resolvePicklistFieldFilter(schema, trimmed)
  );
}

function hasRelatedFromStructured(
  parentSchema: CustomObjectSchemaListItem,
  structured: StructuredSearchFilters | undefined,
  schemas?: CustomObjectSchemaListItem[],
): HasRelatedFilter | undefined {
  const spec = structured?.has_related;
  if (!spec?.child_object?.trim() || !schemas?.length) {
    return undefined;
  }

  return buildHasRelatedFilterForChildObject(
    parentSchema,
    spec.child_object.trim(),
    schemas,
    spec.exists !== false,
  );
}

export function parseStructuredSearchFilters(
  schema: CustomObjectSchemaListItem,
  structured: StructuredSearchFilters | undefined,
  options?: { userMessage?: string; schemas?: CustomObjectSchemaListItem[] },
): PilotRecordFilters {
  const augmentedStructured = augmentStructuredSearchWithEmptyFieldFilters(
    schema,
    augmentStructuredSearchWithRelatedFilters(
      schema,
      structured,
      options?.userMessage,
      options?.schemas ?? [],
    ),
    options?.userMessage,
  );

  const { fields: fromStructuredFields, textSearch: fromStructuredFieldsText } =
    fieldFiltersFromStructured(schema, augmentedStructured, options?.userMessage);

  let fields = fromStructuredFields;
  let textSearch = fromStructuredFieldsText;

  if (augmentedStructured?.text_search?.trim() && !hasEmptyFieldIntent(options?.userMessage ?? "")) {
    const raw = augmentedStructured.text_search.trim();
    const picklist = picklistFilterFromTextSearchPhrase(schema, raw);
    if (picklist) {
      fields = consolidateFieldFilters([...fields, picklist]);
    } else if (isFieldAssignmentPhrase(raw)) {
      const fromPhrase = parsePilotRecordFilters(schema, raw, {});
      fields = consolidateFieldFilters([...fields, ...fromPhrase.fields]);
    } else if (
      !textSearchIsQuestionPhrase(raw) &&
      !textSearchIsFollowUpPronoun(raw) &&
      !textSearchIsFilterSentence(raw) &&
      !textSearchIsConjunctionJunk(raw) &&
      !textSearchIsQualifierJunk(raw)
    ) {
      const asText = buildTextSearchFilter(raw, "matching");
      if (asText && !textSearchLooksLikeFieldCriteria(asText)) {
        textSearch = mergeTextSearch(textSearch, asText);
      }
    }
  }

  const { filterText, kvFilters } = buildFilterInputsFromStructured(
    schema,
    augmentedStructured,
  );
  const fromText = parsePilotRecordFilters(schema, filterText, kvFilters);

  const merged = promoteInvalidCountryFiltersToTextSearch(schema, {
    dateRange: fromText.dateRange,
    fields: consolidateFieldFilters([...fields, ...fromText.fields]),
    textSearch: mergeTextSearch(textSearch, fromText.textSearch ?? null),
    hasRelated:
      hasRelatedFromStructured(schema, augmentedStructured, options?.schemas) ??
      undefined,
    relatedFieldFilters: buildRelatedFieldFilters(
      schema,
      augmentedStructured?.related_filters,
      options?.schemas ?? [],
    ),
    hasAttachments:
      augmentedStructured?.has_attachments === true
        ? true
        : augmentedStructured?.has_attachments === false
          ? false
          : undefined,
  });

  return promoteMisplacedLookupFiltersToNameSearch(
    schema,
    merged,
    options?.userMessage,
  );
}
