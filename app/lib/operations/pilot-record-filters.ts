import { mapValuesToSchemaFields } from "@/lib/operations/field-values";
import { lookupFilterShouldBecomeNameSearch } from "@/lib/operations/pilot-name-search-intent";
import {
  normalizeRecordDateValue,
  recordMatchesParsedDateCriterion,
  type DateFieldOp,
} from "@/lib/operations/pilot-date-field-filter";
import {
  applyTextSearchFilter,
  buildTextSearchFilter,
  describeTextSearch,
  isNameLikeFieldHint,
  mergeTextSearchFilters,
  parseTextSearchFromFilterText,
  textSearchFromNameFieldHint,
  type TextSearchFilter,
  type TextSearchMatchScope,
} from "@/lib/operations/pilot-text-search";
import { lookupDisplayKey } from "@/lib/operations/record-display";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import { lookupRelationshipType } from "@/lib/workspace/object-links";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";
import {
  isCountryFieldType,
  isKnownCountryFilterValue,
  resolveCountryFilterValues,
} from "@/lib/workspace/country-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  getReverseLookupRelations,
  type ReverseLookupRelation,
} from "@/lib/workspace/related-records";
import {
  isDateLikeField,
  type SchemaFieldDefinition,
} from "@/lib/workspace/schema-definition";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  getSelectOptionsForField,
  isPicklistFieldType,
} from "@/lib/workspace/select-field";
import { filterRecordsByRelatedFieldFilters } from "@/lib/operations/pilot-related-field-filters";

export type DateRangeFilter = {
  kind: "created_at" | "updated_at";
  from: Date;
  to: Date;
  label: string;
};

export type NumericOp = "eq" | "gt" | "gte" | "lt" | "lte";

/** SQL-style IS NULL / IS NOT NULL for a field value. */
export type FieldEmptyOp = "empty" | "not_empty";

/** EXISTS (SELECT 1 FROM child WHERE child.parent_id = parent.id) */
export type HasRelatedFilter = {
  childSchemaId: string;
  childSchemaName: string;
  fieldApiNames: string[];
  exists: boolean;
  userPhrase: string;
};

/** Filter queried records by field values on a related object (join). */
export type RelatedFieldFilter = {
  relatedSchemaId: string;
  relatedSchemaName: string;
  /** Upstream lookup path from queried object to related object. Empty when downstream. */
  viaFieldApiNames: string[];
  direction: "upstream" | "downstream";
  fields: FieldFilter[];
  /** Downstream: at least one matching child (default true). */
  exists: boolean;
  /** When true, empty parsed criteria must not match all related rows. */
  requiresFieldCriteria: boolean;
  userPhrase: string;
};

export type FieldFilter = {
  fieldApiName: string;
  fieldLabel: string;
  /** Stored values and labels to match (case-insensitive). Omit when numericOp is set. */
  matchValues: string[];
  userPhrase: string;
  /** Comparison for number / currency / percent fields. */
  numericOp?: NumericOp;
  numericValue?: number;
  /** Comparison for date fields (e.g. close_date before today). */
  dateOp?: DateFieldOp;
  dateValue?: string;
  /** Field has no value (null, blank) or must have a value. */
  empty?: FieldEmptyOp;
};

const NUMERIC_FIELD_TYPES = new Set(["number", "currency", "percent"]);

export function isNumericFieldType(type: string): boolean {
  return NUMERIC_FIELD_TYPES.has(type);
}

export function parseNumericLiteral(raw: string): number | null {
  const cleaned = raw.replace(/[$,\s]/g, "").trim();
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? n : null;
}

function parseOperatorAndAmount(
  valuePhrase: string,
): { op: NumericOp; amount: string } | null {
  const trimmed = valuePhrase.trim();
  const symbolic = trimmed.match(/^(>=|<=|>|<|=)\s*[$]?([\d,]+(?:\.\d+)?)\s*$/);
  if (symbolic) {
    const opMap: Record<string, NumericOp> = {
      ">": "gt",
      ">=": "gte",
      "<": "lt",
      "<=": "lte",
      "=": "eq",
    };
    const op = opMap[symbolic[1]!];
    if (op && symbolic[2]) {
      return { op, amount: symbolic[2] };
    }
  }

  const over = trimmed.match(
    /^(?:over|above|greater\s+than|more\s+than|plus\s+de|sup[eé]rieur(?:e)?(?:\s+[àa])?|au[\s-]?dessus\s+de)\s+[€$]?([\d,]+(?:\.\d+)?)\s*[€$]?\s*$/i,
  );
  if (over?.[1]) {
    return { op: "gt", amount: over[1] };
  }

  const atLeast = trimmed.match(
    /^(?:at\s+least|minimum|min|au\s+moins)\s+[€$]?([\d,]+(?:\.\d+)?)\s*[€$]?\s*$/i,
  );
  if (atLeast?.[1]) {
    return { op: "gte", amount: atLeast[1] };
  }

  const under = trimmed.match(
    /^(?:under|below|less\s+than|moins\s+de|inf[eé]rieur(?:e)?(?:\s+[àa])?|en[\s-]?dessous\s+de)\s+[€$]?([\d,]+(?:\.\d+)?)\s*[€$]?\s*$/i,
  );
  if (under?.[1]) {
    return { op: "lt", amount: under[1] };
  }

  const exact = trimmed.match(/^(?:exactly|equals?|exactement)\s+[€$]?([\d,]+(?:\.\d+)?)\s*[€$]?\s*$/i);
  if (exact?.[1]) {
    return { op: "eq", amount: exact[1] };
  }

  const plain = trimmed.match(/^[€$]?([\d,]+(?:\.\d+)?)\s*[€$]?\s*$/);
  if (plain?.[1]) {
    return { op: "eq", amount: plain[1] };
  }

  return null;
}

export function buildNumericFieldFilter(
  schema: CustomObjectSchemaListItem,
  fieldHint: string,
  op: NumericOp,
  valuePhrase: string,
): FieldFilter | null {
  const field = findSchemaField(schema, fieldHint);
  if (!field || !isNumericFieldType(field.type)) {
    return null;
  }

  const num = parseNumericLiteral(valuePhrase);
  if (num === null) {
    return null;
  }

  const opLabel: Record<NumericOp, string> = {
    eq: "=",
    gt: ">",
    gte: ">=",
    lt: "<",
    lte: "<=",
  };

  return {
    fieldApiName: field.apiName,
    fieldLabel: field.name,
    matchValues: [],
    userPhrase: `${field.name} ${opLabel[op]} ${num}`,
    numericOp: op,
    numericValue: num,
  };
}

export type PilotRecordFilters = {
  dateRange?: DateRangeFilter;
  fields: FieldFilter[];
  textSearch?: TextSearchFilter;
  /** Parent records that have (or lack) related child records via lookup links. */
  hasRelated?: HasRelatedFilter;
  /** Multiple related-child EXISTS filters (AND). */
  hasRelatedFilters?: HasRelatedFilter[];
  /** Cross-object field filters (parent/child joins). */
  relatedFieldFilters?: RelatedFieldFilter[];
  /** When true, record must have file attachments; false = no attachments. */
  hasAttachments?: boolean;
};

export function getHasRelatedFilters(filters: PilotRecordFilters): HasRelatedFilter[] {
  const list = [...(filters.hasRelatedFilters ?? [])];
  if (filters.hasRelated) {
    const duplicate = list.some(
      (item) =>
        item.childSchemaId === filters.hasRelated!.childSchemaId &&
        item.exists === filters.hasRelated!.exists,
    );
    if (!duplicate) {
      list.push(filters.hasRelated);
    }
  }
  return list;
}

export function getRelatedFieldFilters(filters: PilotRecordFilters): RelatedFieldFilter[] {
  return filters.relatedFieldFilters ?? [];
}

export function pilotFiltersNeedPostFetch(filters: PilotRecordFilters): boolean {
  return (
    getHasRelatedFilters(filters).length > 0 ||
    getRelatedFieldFilters(filters).length > 0 ||
    filters.hasAttachments != null
  );
}

const ATTACHMENT_CHILD_HINTS = new Set([
  "attachment",
  "attachments",
  "file",
  "files",
  "document",
  "documents",
]);

/** Trailing "with attachments" / "that have files" (not a picklist value). */
const ATTACHMENT_SUFFIX_RE =
  /\s+(?:and\s+)?(?:that\s+)?(?:have|with)(?:\s+any|\s+at\s+least\s+one)?\s+(?:file\s+)?attachments?\s*$/i;
const ATTACHMENT_SUFFIX_FILES_RE =
  /\s+(?:and\s+)?(?:that\s+)?(?:have|with)(?:\s+any|\s+at\s+least\s+one)?\s+files?\s*$/i;
const NO_ATTACHMENT_SUFFIX_RE =
  /\s+(?:and\s+)?(?:that\s+)?(?:don'?t|do\s+not)\s+have(?:\s+any)?\s+(?:file\s+)?attachments?\s*$/i;
const WITHOUT_ATTACHMENT_SUFFIX_RE =
  /\s+(?:and\s+)?without(?:\s+any)?\s+(?:file\s+)?attachments?\s*$/i;

/** Split "pending signature with attachments" → status phrase + hasAttachments. */
export function peelAttachmentCriteriaFromText(text: string): {
  remainder: string;
  hasAttachments?: boolean;
} {
  const t = text.trim();
  if (!t) return { remainder: "" };

  for (const re of [NO_ATTACHMENT_SUFFIX_RE, WITHOUT_ATTACHMENT_SUFFIX_RE]) {
    if (re.test(t)) {
      return {
        remainder: t.replace(re, "").trim(),
        hasAttachments: false,
      };
    }
  }

  for (const re of [ATTACHMENT_SUFFIX_RE, ATTACHMENT_SUFFIX_FILES_RE]) {
    if (re.test(t)) {
      return {
        remainder: t.replace(re, "").trim(),
        hasAttachments: true,
      };
    }
  }

  return { remainder: t };
}

/** Re-resolve picklist filters after peeling attachment suffixes from values. */
export function reconcileFiltersWithAttachmentCriteria(
  schema: CustomObjectSchemaListItem,
  filters: PilotRecordFilters,
  userMessage?: string,
): PilotRecordFilters {
  let hasAttachments = filters.hasAttachments;
  const peelSources = [
    userMessage,
    ...filters.fields.map((field) => field.userPhrase),
  ].filter((value): value is string => Boolean(value?.trim()));

  for (const source of peelSources) {
    const peeled = peelAttachmentCriteriaFromText(source);
    if (peeled.hasAttachments != null) {
      hasAttachments = peeled.hasAttachments;
    }
  }

  const fields = filters.fields.map((field) => {
    const peeled = peelAttachmentCriteriaFromText(field.userPhrase);
    if (peeled.remainder === field.userPhrase) {
      return field;
    }

    const rebuilt =
      resolvePicklistFieldFilter(schema, peeled.remainder) ??
      ({
        ...field,
        userPhrase: peeled.remainder,
        matchValues: field.matchValues
          .map((value) => peelAttachmentCriteriaFromText(value).remainder)
          .filter(Boolean),
      } satisfies FieldFilter);

    return rebuilt;
  });

  return {
    ...filters,
    fields: consolidateFieldFilters(fields),
    hasAttachments,
  };
}

/** Split filter text into AND clauses (status + attachments + related children, etc.). */
export function splitCompoundCriteriaClauses(filterText: string): string[] {
  const trimmed = filterText.trim();
  if (!trimmed) return [];

  const withIntroducer = trimmed.split(
    /\s+and\s+(?=(?:that|who|with|without|have|are\b|for\b|related\b|in\b))/i,
  );
  if (withIntroducer.length > 1) {
    return withIntroducer.map((part) => part.trim()).filter(Boolean);
  }

  const simple = trimmed.split(/\s+and\s+/i).map((part) => part.trim()).filter(Boolean);
  if (simple.length <= 1) {
    return [trimmed];
  }

  const looksLikeCriterion = (part: string) =>
    /^(?:that|who|with|without|have|are\b|related|for\b|in\b)/i.test(part) ||
    /\b(?:stage|status|type)\b/i.test(part);

  if (simple.slice(1).every(looksLikeCriterion)) {
    return simple;
  }

  return [trimmed];
}

export function parseHasAttachmentsFromClause(clause: string): boolean | null {
  const t = clause.trim();
  if (!t) return null;

  if (
    /^(?:that\s+)?(?:have|with)(?:\s+any|\s+at\s+least\s+one)?\s+(?:file\s+)?attachments?\s*$/i.test(
      t,
    ) ||
    /^(?:that\s+)?(?:have|with)(?:\s+any|\s+at\s+least\s+one)?\s+files?\s*$/i.test(t)
  ) {
    return true;
  }

  if (
    /^(?:that\s+)?(?:don'?t|do\s+not)\s+have(?:\s+any)?\s+(?:file\s+)?attachments?\s*$/i.test(
      t,
    ) ||
    /^without(?:\s+any)?\s+(?:file\s+)?attachments?\s*$/i.test(t) ||
    /^with\s+no\s+(?:file\s+)?attachments?\s*$/i.test(t)
  ) {
    return false;
  }

  return null;
}

function childHintIsAttachments(childHint: string): boolean {
  const normalized = childHint.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  return ATTACHMENT_CHILD_HINTS.has(normalized);
}

/** One clause like "that have orders" or "without deals" on the parent object. */
export function parseHasRelatedFromClause(
  clause: string,
  parentSchema: CustomObjectSchemaListItem,
  schemas: CustomObjectSchemaListItem[],
): HasRelatedFilter | null {
  const text = clause.trim();
  if (!text) return null;

  const patterns: Array<{ re: RegExp; exists: boolean }> = [
    {
      re: /^(?:that\s+)?(?:have|include|contain)(?:\s+any|\s+at\s+least\s+one)?\s+(.+)$/i,
      exists: true,
    },
    {
      re: /^(?:that\s+)?(?:don'?t|do\s+not)\s+have(?:\s+any|\s+at\s+least\s+one)?\s+(.+)$/i,
      exists: false,
    },
    {
      re: /^without(?:\s+any|\s+at\s+least\s+one)?\s+(.+)$/i,
      exists: false,
    },
    {
      re: /^with\s+no\s+(.+)$/i,
      exists: false,
    },
  ];

  for (const { re, exists } of patterns) {
    const match = text.match(re);
    if (!match?.[1]) continue;

    const childHint = match[1].trim();
    if (!childHint || childHintIsAttachments(childHint)) {
      continue;
    }

    const childResolved = resolveObjectSchema(schemas, childHint);
    if ("error" in childResolved) {
      continue;
    }
    if (childResolved.schema.id === parentSchema.id) {
      continue;
    }

    return (
      buildHasRelatedFilter(
        parentSchema,
        childResolved.schema,
        schemas,
        exists,
      ) ?? null
    );
  }

  return null;
}

export type CompoundCriteriaExtraction = {
  hasRelatedFilters: HasRelatedFilter[];
  hasAttachments?: boolean;
};

function mergeCompoundHasRelated(
  existing: HasRelatedFilter[],
  next: HasRelatedFilter,
): HasRelatedFilter[] {
  const duplicate = existing.some(
    (item) =>
      item.childSchemaId === next.childSchemaId && item.exists === next.exists,
  );
  if (duplicate) return existing;
  return [...existing, next];
}

/** Parse attachment + related-child constraints from split filter clauses. */
export function extractCompoundCriteriaFromClauses(
  clauses: string[],
  parentSchema: CustomObjectSchemaListItem,
  schemas: CustomObjectSchemaListItem[],
): CompoundCriteriaExtraction {
  let hasRelatedFilters: HasRelatedFilter[] = [];
  let hasAttachments: boolean | undefined;

  for (const clause of clauses) {
    const attachment = parseHasAttachmentsFromClause(clause);
    if (attachment !== null) {
      hasAttachments = attachment;
      continue;
    }

    const related = parseHasRelatedFromClause(clause, parentSchema, schemas);
    if (related) {
      hasRelatedFilters = mergeCompoundHasRelated(hasRelatedFilters, related);
    }
  }

  return { hasRelatedFilters, hasAttachments };
}

export function extractCompoundCriteriaFromFilterText(
  filterText: string,
  parentSchema: CustomObjectSchemaListItem,
  schemas: CustomObjectSchemaListItem[],
): CompoundCriteriaExtraction {
  const peeled = peelAttachmentCriteriaFromText(filterText);
  const fromClauses = extractCompoundCriteriaFromClauses(
    splitCompoundCriteriaClauses(peeled.remainder),
    parentSchema,
    schemas,
  );

  return {
    hasRelatedFilters: fromClauses.hasRelatedFilters,
    hasAttachments: peeled.hasAttachments ?? fromClauses.hasAttachments,
  };
}

export type ParsePilotRecordFiltersOptions = {
  /** Default `record_name` — matches display name, not country/address/etc. */
  textSearchScope?: TextSearchMatchScope;
  userMessage?: string;
};

function normalizeToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function singularizeToken(value: string): string {
  const n = normalizeToken(value);
  if (n.endsWith("ies")) return n.slice(0, -3) + "y";
  if (n.endsWith("s") && n.length > 3) return n.slice(0, -1);
  return n;
}

function tokensMatch(a: string, b: string): boolean {
  const na = normalizeToken(a);
  const nb = normalizeToken(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (/^\d+$/.test(na) && /^\d+$/.test(nb)) {
    return false;
  }
  const sa = singularizeToken(a);
  const sb = singularizeToken(b);
  if (sa === sb) return true;
  // Require a minimum length before substring matching — short stems
  // ("in", "test", "open") over-match unrelated picklist labels and titles.
  const minLen = 4;
  if (na.length >= minLen && nb.length >= minLen) {
    if (na.includes(nb) || nb.includes(na)) return true;
  }
  if (sa.length >= minLen && sb.length >= minLen) {
    if (sa.includes(sb) || sb.includes(sa)) return true;
  }
  return false;
}

function recordMatchesNumericFilter(
  storedRaw: string,
  filter: FieldFilter,
): boolean {
  if (filter.numericOp == null || filter.numericValue == null) {
    return false;
  }

  const stored = parseNumericLiteral(storedRaw);
  if (stored === null) {
    return false;
  }

  const target = filter.numericValue;
  switch (filter.numericOp) {
    case "eq":
      return stored === target;
    case "gt":
      return stored > target;
    case "gte":
      return stored >= target;
    case "lt":
      return stored < target;
    case "lte":
      return stored <= target;
    default:
      return false;
  }
}

function fieldHintDistance(a: string, b: string): number {
  const left = a.toLowerCase().replace(/[^a-z0-9]/g, "");
  const right = b.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!left || !right) return 99;
  if (left === right) return 0;
  // Substring "match" is too eager for short tokens: French "est" sits inside
  // "lifecyclestage", "ce" inside "contactsource". Require a meaningful stem.
  const shorter = Math.min(left.length, right.length);
  if (
    shorter >= 4 &&
    (left.includes(right) || right.includes(left))
  ) {
    return 1;
  }

  const maxLen = Math.max(left.length, right.length);
  let mismatches = 0;
  const minLen = Math.min(left.length, right.length);
  for (let i = 0; i < minLen; i++) {
    if (left[i] !== right[i]) mismatches++;
  }
  mismatches += maxLen - minLen;
  return mismatches;
}

function singularizeFieldHint(hint: string): string {
  const cleaned = hint.trim().replace(/^the\s+/i, "").trim();
  if (!cleaned) return cleaned;
  const lower = cleaned.toLowerCase();
  if (lower.endsWith("ies") && lower.length > 4) {
    return cleaned.slice(0, -3) + "y";
  }
  if (lower.endsWith("s") && lower.length > 3) {
    return cleaned.slice(0, -1);
  }
  return cleaned;
}

export function findSchemaField(
  schema: CustomObjectSchemaListItem,
  hint: string,
): SchemaFieldDefinition | undefined {
  const cleaned = hint.trim().replace(/^the\s+/i, "").trim();
  const normalized = cleaned.toLowerCase().replace(/\s+/g, "_");

  if (
    schema.name === "Companies" &&
    (normalized === "company" || normalized === "companies")
  ) {
    return undefined;
  }

  const direct = schema.fields.find(
    (field) =>
      field.apiName.toLowerCase() === normalized ||
      field.name.toLowerCase() === cleaned.toLowerCase() ||
      field.name.toLowerCase().replace(/\s+/g, "_") === normalized,
  );
  if (direct) return direct;

  const singular = singularizeFieldHint(cleaned);
  if (singular !== cleaned) {
    const singularNorm = singular.toLowerCase().replace(/\s+/g, "_");
    const fromSingular = schema.fields.find(
      (field) =>
        field.apiName.toLowerCase() === singularNorm ||
        field.name.toLowerCase() === singular.toLowerCase(),
    );
    if (fromSingular) return fromSingular;
  }

  let best: SchemaFieldDefinition | undefined;
  let bestDistance = 3;

  for (const field of schema.fields) {
    const distance = Math.min(
      fieldHintDistance(normalized, field.apiName),
      fieldHintDistance(normalized, field.name),
    );
    if (distance < bestDistance) {
      bestDistance = distance;
      best = field;
    }
  }

  return best;
}

/** Split user text into alternative values: "negotiation or contracting", "a, b". */
export function splitOrValuePhrases(valuePhrase: string): string[] {
  return valuePhrase
    .split(/\s*,\s*|\s+or\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Map common status synonyms to picklist apiNames (e.g. completed → done). */
const SELECT_VALUE_SYNONYMS: Record<string, string[]> = {
  done: ["completed", "closed", "finished", "complete", "terminé", "terminee", "terminée"],
  open: ["todo", "to do", "pending", "à faire", "a faire"],
  in_progress: ["in progress", "progress", "ongoing", "en cours"],
};

function resolveSelectMatchValues(
  field: SchemaFieldDefinition,
  userValue: string,
): string[] {
  const trimmed = userValue.trim();
  if (!trimmed) return [];

  if (isCountryFieldType(field.type)) {
    return resolveCountryFilterValues(trimmed);
  }

  const options = getSelectOptionsForField(field);
  const matches = new Set<string>();
  const normalized = trimmed.toLowerCase();

  for (const option of options) {
    if (
      tokensMatch(trimmed, option.label) ||
      tokensMatch(trimmed, option.apiName) ||
      tokensMatch(trimmed, option.apiName.replace(/_/g, " "))
    ) {
      matches.add(option.apiName);
      matches.add(option.label);
    }
  }

  if (matches.size === 0) {
    for (const [apiName, synonyms] of Object.entries(SELECT_VALUE_SYNONYMS)) {
      if (
        synonyms.some((syn) => syn === normalized) ||
        apiName === normalized
      ) {
        const option = options.find(
          (o) => o.apiName === apiName || o.apiName.toLowerCase() === apiName,
        );
        if (option) {
          matches.add(option.apiName);
          matches.add(option.label);
        }
      }
    }
  }

  if (matches.size === 0) {
    matches.add(trimmed);
  }

  return [...matches];
}

/** Match a value phrase (e.g. "distributors", "Customer") to a picklist field on the schema. */
export function resolvePicklistFieldFilter(
  schema: CustomObjectSchemaListItem,
  valuePhrase: string,
): FieldFilter | null {
  const trimmed = valuePhrase.trim();
  if (!trimmed) return null;

  const priorityApiNames = ["type", "status", "stage", "category", "role"];
  const selectFields = schema.fields.filter(
    (field) => isPicklistFieldType(field.type) && !isCountryFieldType(field.type),
  );
  const ordered = [
    ...selectFields.filter((f) => priorityApiNames.includes(f.apiName.toLowerCase())),
    ...selectFields.filter((f) => !priorityApiNames.includes(f.apiName.toLowerCase())),
  ];

  for (const field of ordered) {
    const built = buildFieldFilter(schema, field.apiName, trimmed);
    if (!built) continue;

    const options = getSelectOptionsForField(field);
    if (options.length === 0) {
      return built;
    }

    const matchedOption = options.some((option) =>
      built.matchValues.some(
        (mv) =>
          tokensMatch(mv, option.label) || tokensMatch(mv, option.apiName),
      ),
    );
    if (matchedOption) {
      return built;
    }
  }

  return null;
}

export function buildDateFieldFilter(
  schema: CustomObjectSchemaListItem,
  fieldHint: string,
  op: DateFieldOp,
  isoValue: string,
): FieldFilter | null {
  const field = findSchemaField(schema, fieldHint);
  const iso = normalizeRecordDateValue(isoValue);
  if (!field || !isDateLikeField(field) || !iso) {
    return null;
  }

  const opLabel: Record<DateFieldOp, string> = {
    eq: "on",
    gt: "after",
    gte: "on or after",
    lt: "before",
    lte: "on or before",
    between: "between",
  };

  return {
    fieldApiName: field.apiName,
    fieldLabel: field.name,
    matchValues: [],
    userPhrase: `${field.name} ${opLabel[op]} ${iso}`,
    dateOp: op,
    dateValue: iso,
  };
}

export function buildEmptyFieldFilter(
  schema: CustomObjectSchemaListItem,
  fieldHint: string,
  empty: FieldEmptyOp,
): FieldFilter | null {
  const field = findSchemaField(schema, normalizeEmptyFieldHint(fieldHint));
  if (!field) return null;

  return {
    fieldApiName: field.apiName,
    fieldLabel: field.name,
    matchValues: [],
    userPhrase:
      empty === "empty"
        ? `${field.name} empty`
        : `${field.name} has value`,
    empty,
  };
}

/** Pull a field api/label out of verbose empty-field phrases. */
export function normalizeEmptyFieldHint(hint: string): string {
  const text = hint
    .trim()
    .replace(/[?.!,;:]+$/g, "")
    .replace(/^the\s+/i, "")
    .replace(/^(?:de\s+|d[''])/i, "")
    .trim();
  if (!text) return text;

  const filledIn = text.match(
    /(?:filled\s+in|set\s+on|populated\s+in)\s+(?:the\s+)?(.+?)(?:\s+field)?$/i,
  );
  if (filledIn?.[1]) {
    return filledIn[1].replace(/^the\s+/i, "").trim();
  }

  const fieldSuffix = text.match(/(?:the\s+)?(.+?)\s+field$/i);
  if (fieldSuffix?.[1]) {
    return fieldSuffix[1].replace(/^the\s+/i, "").trim();
  }

  if (/^compan(?:y|ies)$/i.test(text)) {
    return "company";
  }

  if (/^assignees?$/i.test(text)) {
    return "assignee";
  }

  return text;
}

export function hasEmptyFieldIntent(message: string): boolean {
  const msg = message.trim();
  if (!msg) return false;

  return (
    /\b(?:don'?t|do\s+not)\s+have\b/i.test(msg) ||
    /\bwithout\s+(?:a\s+)?\w/i.test(msg) ||
    /\bwith\s+no\s+\w/i.test(msg) ||
    /\b(?:missing|blank)\s+(?:the\s+)?\w/i.test(msg) ||
    /\b(?:not\s+)?filled\s+in\b/i.test(msg) ||
    /\bwhere\s+.+\s+is\s+(?:null|empty|blank|missing)\b/i.test(msg) ||
    /\b\w+\s+is\s+(?:null|empty|blank|missing)\b/i.test(msg) ||
    // FR: "qui n'ont pas de contact source", "sans email", "n'ayant pas de…"
    /\bn[''](?:ont|a)\s+pas\b/i.test(msg) ||
    /\bn['']ayant\s+pas\b/i.test(msg) ||
    /\bsans\s+(?:de\s+|d[''])?\w/i.test(msg) ||
    /\b(?:est|sont)\s+(?:null|vide|manquant|manquante)\b/i.test(msg) ||
    /\baucun(?:e)?\s+\w/i.test(msg) ||
    /\bil\s+manque\b/i.test(msg) ||
    /\b(?:à|a)\s+qui\s+il\s+manque\b/i.test(msg) ||
    /\bd[eé]pourvu(?:e)?s?\s+de\b/i.test(msg) ||
    /\bne\s+(?:contient|contiennent|poss[eè]de|poss[eè]dent)\s+pas\b/i.test(msg)
  );
}

function buildCompanyLookupFilter(
  schema: CustomObjectSchemaListItem,
  companyName: string,
): FieldFilter | null {
  const lookup = schema.fields.find((field) => {
    if (field.type !== "lookup") return false;
    const target = (field as { lookupTargetObjectName?: string }).lookupTargetObjectName;
    return target === "Companies";
  });
  if (lookup) {
    return buildFieldFilter(schema, lookup.name, companyName);
  }
  return buildFieldFilter(schema, "company", companyName);
}

export function buildFieldFilter(
  schema: CustomObjectSchemaListItem,
  fieldHint: string,
  valuePhrase: string,
  options?: { numericOp?: NumericOp },
): FieldFilter | null {
  const field = findSchemaField(schema, fieldHint);
  if (!field) return null;

  if (isDateLikeField(field)) {
    const phrases = splitOrValuePhrases(valuePhrase);
    const isoValues = phrases
      .map((phrase) => normalizeRecordDateValue(phrase))
      .filter((value): value is string => Boolean(value));

    if (isoValues.length >= 2) {
      return {
        fieldApiName: field.apiName,
        fieldLabel: field.name,
        matchValues: isoValues,
        userPhrase: valuePhrase,
        dateOp: "between",
      };
    }

    if (isoValues.length === 1) {
      return {
        fieldApiName: field.apiName,
        fieldLabel: field.name,
        matchValues: [],
        userPhrase: valuePhrase,
        dateOp: "eq",
        dateValue: isoValues[0],
      };
    }
  }

  if (isNumericFieldType(field.type)) {
    const parsed = parseOperatorAndAmount(valuePhrase);
    const op = options?.numericOp ?? parsed?.op;
    const amount = parsed?.amount ?? valuePhrase;
    if (op) {
      return buildNumericFieldFilter(schema, fieldHint, op, amount);
    }
  }

  const phrases = splitOrValuePhrases(valuePhrase);
  const matchValues = new Set<string>();

  for (const phrase of phrases) {
    if (!phrase) continue;
    const resolved = isPicklistFieldType(field.type)
      ? resolveSelectMatchValues(field, phrase)
      : [phrase];
    for (const value of resolved) {
      if (value.trim()) matchValues.add(value);
    }
  }

  if (matchValues.size === 0) {
    return null;
  }

  return {
    fieldApiName: field.apiName,
    fieldLabel: field.name,
    matchValues: [...matchValues],
    userPhrase: phrases.join(" or "),
  };
}

/** Merge filters on the same field so match values combine with OR semantics. */
export function consolidateFieldFilters(filters: FieldFilter[]): FieldFilter[] {
  const byApiName = new Map<string, FieldFilter>();

  for (const filter of filters) {
    const existing = byApiName.get(filter.fieldApiName);
    if (!existing) {
      byApiName.set(filter.fieldApiName, {
        ...filter,
        matchValues: [...filter.matchValues],
      });
      continue;
    }

    if (filter.numericOp != null || filter.dateOp != null || filter.empty != null) {
      byApiName.set(filter.fieldApiName, { ...filter });
      continue;
    }

    if (existing.dateOp != null || existing.empty != null) {
      byApiName.set(filter.fieldApiName, { ...filter });
      continue;
    }

    const merged = new Set([...existing.matchValues, ...filter.matchValues]);
    existing.matchValues = [...merged];
    if (!existing.userPhrase.includes(filter.userPhrase)) {
      existing.userPhrase = `${existing.userPhrase} or ${filter.userPhrase}`;
    }
  }

  return [...byApiName.values()];
}

/** Default date window for "new / recent" record questions. */
export function createdThisWeekDateRange(): DateRangeFilter | null {
  return parseDateRangePhrase("created this week");
}

function foldRelativeDateText(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "'")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Map FR/EN relative dates onto `created this month` style phrases. */
function normalizeRelativeDateFilterText(text: string): string {
  let t = foldRelativeDateText(text);

  t = t.replace(/\b(?:cree+s?|creer)\s+/g, "created ");
  t = t.replace(/\b(?:mis\s+a\s+jour|modifie+s?)\s+/g, "updated ");

  t = t.replace(/\baujourdhui\b/g, "today");
  t = t.replace(/\bhier\b/g, "yesterday");
  t = t.replace(/\bcette\s+semaine\b/g, "this week");
  t = t.replace(/\b(?:la\s+)?semaine\s+derniere\b/g, "last week");
  t = t.replace(/\bce\s+mois(?:\s+ci)?\b/g, "this month");
  t = t.replace(/\b(?:le\s+)?mois\s+dernier\b/g, "last month");

  return t.trim();
}

function isBareRelativePeriodPhrase(normalized: string): boolean {
  return /^(today|yesterday|this week|last week|this month|last month)$/.test(
    normalized,
  );
}

function isCompleteRelativeDatePhrase(normalized: string): boolean {
  return (
    isBareRelativePeriodPhrase(normalized) ||
    /^(created|updated)\s+(today|yesterday|this week|last week|this month|last month)$/.test(
      normalized,
    )
  );
}

/** True when leftover filter text is only a relative created/updated window. */
export function isRelativeDateOnlyFilterText(text: string): boolean {
  return isCompleteRelativeDatePhrase(normalizeRelativeDateFilterText(text));
}

const GENERIC_OBJECT_REMAINDER =
  /^(?:the\s+|les?\s+|mes?\s+|nos?\s+)?(?:contacts?|deals?|companies|company|accounts?|records?|leads?|tasks?|affaires?|soci[eé]t[eé]s?)$/i;

function parseDateRangePhrase(text: string): DateRangeFilter | null {
  const trimmed = text.trim();
  if (!trimmed) return null;

  const normalized = normalizeRelativeDateFilterText(trimmed);
  const match = normalized.match(/^(created|updated)\s+(.+)$/i);
  const kind: DateRangeFilter["kind"] =
    match?.[1]?.toLowerCase() === "updated" ? "updated_at" : "created_at";
  const phrase = (match?.[2] ?? normalized).trim().toLowerCase();
  const now = new Date();

  const startOfDay = (d: Date) => {
    const x = new Date(d);
    x.setHours(0, 0, 0, 0);
    return x;
  };
  const endOfDay = (d: Date) => {
    const x = new Date(d);
    x.setHours(23, 59, 59, 999);
    return x;
  };
  const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);
  const endOfMonth = (d: Date) =>
    new Date(d.getFullYear(), d.getMonth() + 1, 0, 23, 59, 59, 999);
  const startOfWeek = (d: Date) => {
    const x = startOfDay(d);
    const day = x.getDay();
    const diff = day === 0 ? -6 : 1 - day;
    x.setDate(x.getDate() + diff);
    return x;
  };

  let from: Date | null = null;
  let to: Date | null = null;
  let label: string | null = null;

  if (phrase === "today") {
    from = startOfDay(now);
    to = endOfDay(now);
    label = "today";
  } else if (phrase === "yesterday") {
    const y = new Date(now);
    y.setDate(y.getDate() - 1);
    from = startOfDay(y);
    to = endOfDay(y);
    label = "yesterday";
  } else if (phrase === "this week") {
    from = startOfWeek(now);
    to = endOfDay(now);
    label = "this week";
  } else if (phrase === "last week") {
    const end = startOfWeek(now);
    end.setMilliseconds(end.getMilliseconds() - 1);
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    from = startOfDay(start);
    to = end;
    label = "last week";
  } else if (phrase === "this month") {
    from = startOfMonth(now);
    to = endOfMonth(now);
    label = "this month";
  } else if (phrase === "last month") {
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    from = startOfMonth(prev);
    to = endOfMonth(prev);
    label = "last month";
  }

  if (!from || !to || !label) return null;

  const prefix = kind === "updated_at" ? "updated" : "created";
  return { kind, from, to, label: `${prefix} ${label}` };
}

function parseNumericPhrasesFromText(
  schema: CustomObjectSchemaListItem,
  filterText: string,
): { fields: FieldFilter[]; remainder: string } {
  let text = filterText.trim();
  const fields: FieldFilter[] = [];

  const amountField =
    schema.fields.find((f) => f.apiName.toLowerCase() === "amount") ??
    schema.fields.find((f) => isNumericFieldType(f.type));

  if (!amountField) {
    return { fields, remainder: text };
  }

  const patterns: Array<{
    re: RegExp;
    op: NumericOp;
  }> = [
    {
      re: /\b(?:with\s+)?amounts?\s+(?:over|above|greater\s+than|more\s+than)\s+[€$]?([\d,]+(?:\.\d+)?)/i,
      op: "gt",
    },
    {
      re: /\b(?:with\s+)?amounts?\s+(?:at\s+least|minimum|min)\s+[€$]?([\d,]+(?:\.\d+)?)/i,
      op: "gte",
    },
    {
      re: /\b(?:with\s+)?amounts?\s+(?:under|below|less\s+than)\s+[€$]?([\d,]+(?:\.\d+)?)/i,
      op: "lt",
    },
    // French: "à plus de 1000 €", "montant supérieur à 1000"
    {
      re: /\b(?:[àa]\s+)?plus\s+de\s+[€$]?([\d,]+(?:\.\d+)?)\s*[€$]?/i,
      op: "gt",
    },
    {
      re: /\bmontant(?:s)?\s+(?:sup[eé]rieur(?:e)?(?:\s+[àa])?|au[\s-]?dessus\s+de)\s+[€$]?([\d,]+(?:\.\d+)?)\s*[€$]?/i,
      op: "gt",
    },
    {
      re: /\b(?:au\s+moins)\s+[€$]?([\d,]+(?:\.\d+)?)\s*[€$]?/i,
      op: "gte",
    },
    {
      re: /\b(?:moins\s+de|inf[eé]rieur(?:e)?(?:\s+[àa])?|en[\s-]?dessous\s+de)\s+[€$]?([\d,]+(?:\.\d+)?)\s*[€$]?/i,
      op: "lt",
    },
    {
      re: /\b(?:over|above|greater\s+than|more\s+than)\s+[€$]?([\d,]+(?:\.\d+)?)\b/i,
      op: "gt",
    },
    {
      re: /\b(?:under|below|less\s+than)\s+[€$]?([\d,]+(?:\.\d+)?)\b/i,
      op: "lt",
    },
  ];

  for (const { re, op } of patterns) {
    const match = text.match(re);
    if (!match?.[1]) continue;
    const built = buildNumericFieldFilter(
      schema,
      amountField.apiName,
      op,
      match[1],
    );
    if (built) {
      fields.push(built);
      text = text.replace(re, "").trim();
      break;
    }
  }

  return { fields, remainder: text };
}

/** e.g. "that have Bernard as assignee", "with Sam as the owner". */
export function isFieldAssignmentPhrase(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  return (
    /\b(?:that\s+)?have\s+.+\s+as\s+(?:an?\s+)?\w/i.test(t) ||
    /\bwith\s+.+\s+as\s+(?:an?\s+)?\w/i.test(t)
  );
}

function stripLeadingFieldArticles(text: string): string {
  return text.replace(/^(?:le|la|l['']|les|the|an?|une?)\s+/i, "").trim();
}

/**
 * Parse "Contact source webform", "contact source = webform", "avec la contact source webform".
 * Prefers longest schema field label/apiName prefix so multi-word fields win.
 */
export function parseSchemaFieldEqualsValue(
  schema: CustomObjectSchemaListItem,
  filterText: string,
): FieldFilter | null {
  let text = filterText.trim();
  if (!text) return null;

  text = text.replace(/^(?:avec|with|in)\s+/i, "").trim();
  text = stripLeadingFieldArticles(text);
  if (!text) return null;

  const eqMatch = text.match(
    /^(.+?)\s*(?:=|:|égal(?:e)?\s+[àa]|est|equals?|is)\s+(.+)$/i,
  );
  if (eqMatch) {
    const built = buildFieldFilter(
      schema,
      eqMatch[1]!.trim(),
      eqMatch[2]!.trim(),
    );
    if (built) return built;
  }

  const candidates = schema.fields
    .flatMap((field) => {
      const labels = [
        field.name,
        field.apiName,
        field.apiName?.replace(/_/g, " "),
      ];
      return labels
        .map((label) => (typeof label === "string" ? label.trim() : ""))
        .filter((label) => label.length >= 2)
        .map((label) => ({ field, label }));
    })
    .sort((a, b) => b.label.length - a.label.length);

  const lower = text.toLowerCase();
  for (const { field, label } of candidates) {
    const labelLower = label.toLowerCase();
    if (!lower.startsWith(labelLower)) continue;
    const boundary = text[label.length];
    if (boundary && !/[\s=:]/.test(boundary)) continue;
    let value = text.slice(label.length).trim();
    value = value
      .replace(/^(?:=|:|égal(?:e)?\s+[àa]|est|equals?|is)\s+/i, "")
      .trim();
    if (!value) continue;
    const built = buildFieldFilter(schema, field.apiName, value);
    if (built) return built;
  }

  return null;
}

function parseFieldPhrases(
  schema: CustomObjectSchemaListItem,
  filterText: string,
): { fields: FieldFilter[]; remainder: string } {
  let text = filterText.trim();
  const fields: FieldFilter[] = [];

  const numericFromText = parseNumericPhrasesFromText(schema, text);
  if (numericFromText.fields.length > 0) {
    fields.push(...numericFromText.fields);
    text = numericFromText.remainder;
  }

  const patterns: Array<{
    re: RegExp;
    build: (m: RegExpMatchArray) => FieldFilter | null;
  }> = [
    {
      re: /\b(?:that\s+)?(?:don'?t|do\s+not)\s+have\s+.+?\s+(?:filled\s+in|set\s+on|populated\s+in)\s+(?:the\s+)?(.+?)(?:\s+field)?\s*$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\b(?:without|with\s+no)\s+(?:a\s+)?(?:\w+\s+)*(?:filled\s+in\s+)?(?:the\s+)?(.+?)(?:\s+field)?\s*$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\b(?:missing|blank)\s+(?:the\s+)?(.+?)(?:\s+field)?\s*$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\b(?:that\s+)?(?:don'?t|do\s+not)\s+have\s+(?:any\s+)?(?:an?\s+)?(.+)$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\bwithout\s+(?:any\s+)?(?:an?\s+)?(.+)$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\bwith\s+no\s+(.+)$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\b(?:who|that)\s+(?:are\s+)?missing\s+(?:an?\s+)?(.+)$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\bwhere\s+(?:the\s+)?(.+?)\s+is\s+(?:null|empty|blank|missing)\s*$/i,
      build: (m) =>
        buildEmptyFieldFilter(
          schema,
          m[1]!.trim().replace(/^the\s+/i, ""),
          "empty",
        ),
    },
    {
      re: /^(.+?)\s+is\s+(?:null|empty|blank|missing)\s*$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    // FR empty-field: "qui n'ont pas de contact source", "sans email"
    {
      re: /\b(?:qui\s+)?n[''](?:ont|a)\s+pas\s+(?:de\s+|d[''])?(.+?)(?:\s*[?.!]*)?$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\b(?:qui\s+)?n['']ayant\s+pas\s+(?:de\s+|d[''])?(.+?)(?:\s*[?.!]*)?$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\bsans\s+(?:de\s+|d[''])?(.+?)(?:\s*[?.!]*)?$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\baucun(?:e)?\s+(.+?)(?:\s*[?.!]*)?$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\b(?:pour\s+lesquels?\s+)?il\s+manque\s+(?:une?\s+|de\s+|d[''])?(.+?)(?:\s*[?.!]*)?$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\b(?:à|a)\s+qui\s+il\s+manque\s+(?:une?\s+|de\s+|d[''])?(.+?)(?:\s*[?.!]*)?$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\bd[eé]pourvu(?:e)?s?\s+de\s+(.+?)(?:\s*[?.!]*)?$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\b(?:où|ou)\s+(?:le\s+|la\s+|l[''])?(.+?)\s+(?:est|sont)\s+(?:null|vide|manquant|manquante)\s*$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /^(.+?)\s+(?:est|sont)\s+(?:null|vide|manquant|manquante)\s*$/i,
      build: (m) => buildEmptyFieldFilter(schema, m[1]!.trim(), "empty"),
    },
    {
      re: /\b(?:that\s+)?have\s+(.+?)\s+as\s+(?:an?\s+)?(.+?)\s*$/i,
      build: (m) =>
        buildFieldFilter(
          schema,
          m[2]!.trim().replace(/^the\s+/i, ""),
          m[1]!.trim(),
        ),
    },
    {
      re: /\bwith\s+(.+?)\s+as\s+(?:an?\s+)?(.+?)\s*$/i,
      build: (m) =>
        buildFieldFilter(
          schema,
          m[2]!.trim().replace(/^the\s+/i, ""),
          m[1]!.trim(),
        ),
    },
    {
      re: /^(?:that are\s+)?related to(?:\s+the)?\s+(.+?)(?:\s+company)?\s*$/i,
      build: (m) => buildCompanyLookupFilter(schema, m[1]!.trim()),
    },
    {
      re: /^for(?:\s+the)?\s+(.+?)(?:\s+company)\s*$/i,
      build: (m) => buildCompanyLookupFilter(schema, m[1]!.trim()),
    },
    {
      re: /\bthat\s+are\s+(.+)$/i,
      build: (m) => resolvePicklistFieldFilter(schema, m[1]!.trim()),
    },
    {
      re: /\bwho\s+are\s+(.+)$/i,
      build: (m) => resolvePicklistFieldFilter(schema, m[1]!.trim()),
    },
    {
      re: /^are\s+(.+)$/i,
      build: (m) => resolvePicklistFieldFilter(schema, m[1]!.trim()),
    },
    {
      re: /\bwith\s+type\s+(.+)$/i,
      build: (m) => buildFieldFilter(schema, "type", m[1]!.trim()),
    },
    {
      re: /\b(?:of|with)\s+([\w\s]+?)\s+type\s+(.+)$/i,
      build: (m) => buildFieldFilter(schema, m[1]!.trim(), m[2]!.trim()),
    },
    {
      re: /\bin\s+(.+?)\s+stage\b/i,
      build: (m) => buildFieldFilter(schema, "stage", m[1]!.trim()),
    },
    {
      re: /\b(?:in|with)\s+(?:stage|stages)\s+(.+)$/i,
      build: (m) => buildFieldFilter(schema, "stage", m[1]!.trim()),
    },
    {
      re: /\b(.+?)\s+(?:stage|stages)\b/i,
      build: (m) => buildFieldFilter(schema, "stage", m[1]!.trim()),
    },
    {
      re: /\b(?:in|with)\s+([\w\s]+?)\s+(.+)$/i,
      build: (m) => buildFieldFilter(schema, m[1]!.trim(), m[2]!.trim()),
    },
    {
      re: /^(\w+)\s+is\s+(.+)$/i,
      build: (m) => {
        const value = m[2]!.trim().toLowerCase();
        if (["null", "empty", "blank", "missing"].includes(value)) {
          return buildEmptyFieldFilter(schema, m[1]!.trim(), "empty");
        }
        return buildFieldFilter(schema, m[1]!.trim(), m[2]!.trim());
      },
    },
    {
      re: /\bwhere\s+(?:the\s+)?(.+?)\s+is\s+(.+?)\s*$/i,
      build: (m) =>
        buildFieldFilter(
          schema,
          m[1]!.trim().replace(/^the\s+/i, ""),
          m[2]!.trim(),
        ),
    },
    {
      re: /^where\s+([\w\s]+?)\s+is\s+(.+)$/i,
      build: (m) => buildFieldFilter(schema, m[1]!.trim(), m[2]!.trim()),
    },
    {
      re: /\bwith\s+(?:the\s+)?(.+?)\s+(?:is|are)\s+(.+?)\s*$/i,
      build: (m) =>
        buildFieldFilter(
          schema,
          m[1]!.trim().replace(/^the\s+/i, ""),
          m[2]!.trim(),
        ),
    },
    {
      re: /\b(?:avec|with|in)\s+(.+)$/i,
      build: (m) => parseSchemaFieldEqualsValue(schema, m[1]!.trim()),
    },
    {
      re: /^(.+?)\s*=\s*(.+)$/i,
      build: (m) =>
        buildFieldFilter(schema, m[1]!.trim(), m[2]!.trim()),
    },
  ];

  for (const { re, build } of patterns) {
    const match = text.match(re);
    if (!match) continue;
    const built = build(match);
    if (built) {
      fields.push(built);
      text = text.replace(re, "").trim();
      break;
    }
  }

  if (fields.length === 0 && text) {
    const fromSchema = parseSchemaFieldEqualsValue(schema, text);
    if (fromSchema) {
      fields.push(fromSchema);
      text = "";
    }
  }

  if (fields.length === 0 && text) {
    const picklist = resolvePicklistFieldFilter(schema, text);
    if (picklist) {
      fields.push(picklist);
      text = "";
    }
  }

  if (fields.length === 0 && text) {
    const tokens = text.split(/\s+/);
    if (tokens.length >= 2) {
      const first = tokens[0]!;
      const normalized = first.toLowerCase().replace(/\s+/g, "_");
      // Direct field name only — fuzzy findSchemaField turns FR "est"/"ce" into
      // lifecycle_stage / contact_source.
      const field = schema.fields.find(
        (f) =>
          f.apiName.toLowerCase() === normalized ||
          f.name.toLowerCase() === first.toLowerCase() ||
          f.name.toLowerCase().replace(/\s+/g, "_") === normalized,
      );
      if (field) {
        const built = buildFieldFilter(schema, first, tokens.slice(1).join(" "));
        if (built) {
          fields.push(built);
          text = "";
        }
      }
    }
  }

  return { fields, remainder: text };
}

/** Parse one or more field clauses; `and` between clauses is AND semantics. */
function parseFieldPhrasesFromText(
  schema: CustomObjectSchemaListItem,
  filterText: string,
): FieldFilter[] {
  const trimmed = filterText.trim();
  if (!trimmed) return [];

  const clauses = trimmed.split(/\s+and\s+/i).map((part) => part.trim()).filter(Boolean);
  const chunks = clauses.length > 1 ? clauses : [trimmed];
  const fields: FieldFilter[] = [];

  for (const chunk of chunks) {
    let text = chunk;
    let guard = 0;
    while (text && guard++ < 8) {
      const { fields: phraseFields, remainder } = parseFieldPhrases(schema, text);
      fields.push(...phraseFields);
      const next = remainder.trim();
      if (phraseFields.length === 0 || next === text) {
        break;
      }
      text = next;
    }
  }

  return fields;
}

function stripDatePhraseFromText(text: string): { dateRange?: DateRangeFilter; remainder: string } {
  const trimmed = text.trim();
  if (!trimmed) return { remainder: "" };

  const explicit = parseDateRangePhrase(trimmed);
  if (explicit) {
    const normalized = normalizeRelativeDateFilterText(trimmed);
    return {
      dateRange: explicit,
      remainder: isCompleteRelativeDatePhrase(normalized) ? "" : trimmed,
    };
  }

  const normalized = normalizeRelativeDateFilterText(trimmed);
  if (isBareRelativePeriodPhrase(normalized)) {
    const implicit = parseDateRangePhrase(`created ${trimmed}`);
    if (implicit) {
      return { dateRange: implicit, remainder: "" };
    }
  }

  const createdMatch = normalized.match(
    /^(created|updated)\s+(today|yesterday|this week|last week|this month|last month)\s+(.+)$/i,
  );
  if (createdMatch) {
    const dateRange = parseDateRangePhrase(
      `${createdMatch[1]} ${createdMatch[2]}`,
    );
    if (dateRange) {
      return { dateRange, remainder: createdMatch[3]!.trim() };
    }
  }

  const suffixKind = normalized.match(
    /^(.*?)\s+(created|updated)\s+(today|yesterday|this week|last week|this month|last month)$/i,
  );
  if (suffixKind) {
    const dateRange = parseDateRangePhrase(
      `${suffixKind[2]} ${suffixKind[3]}`,
    );
    if (dateRange) {
      return { dateRange, remainder: suffixKind[1]!.trim() };
    }
  }

  return { remainder: trimmed };
}

function mergeTextSearch(
  existing: TextSearchFilter | undefined,
  next: TextSearchFilter | null,
): TextSearchFilter | undefined {
  if (!next) return existing;
  if (!existing) return next;
  return mergeTextSearchFilters(existing, next);
}

function companyNameSearchFromFilterText(
  schema: CustomObjectSchemaListItem,
  filterText: string,
): TextSearchFilter | null {
  if (schema.name !== "Companies") {
    return null;
  }

  const match = filterText
    .trim()
    .match(/^(?:the\s+)?(.+?)\s+compan(?:y|ies)\s*$/i);
  const name = match?.[1]?.trim();
  if (!name) {
    return null;
  }

  return buildTextSearchFilter(name, "matching");
}

/** Drop country filters that are not real countries; search by name instead. */
export function promoteInvalidCountryFiltersToTextSearch(
  schema: CustomObjectSchemaListItem,
  filters: PilotRecordFilters,
): PilotRecordFilters {
  if (filters.fields.length === 0) {
    return filters;
  }

  const fields: FieldFilter[] = [];
  let textSearch = filters.textSearch;

  for (const filter of filters.fields) {
    if (filter.empty) {
      fields.push(filter);
      continue;
    }

    const fieldDef = schema.fields.find((field) => field.apiName === filter.fieldApiName);
    if (fieldDef && isCountryFieldType(fieldDef.type)) {
      const probe = filter.matchValues.join(" or ") || filter.userPhrase;
      if (!isKnownCountryFilterValue(probe)) {
        const asText = buildTextSearchFilter(probe, "matching");
        if (asText) {
          textSearch = textSearch
            ? mergeTextSearchFilters(textSearch, asText)
            : asText;
        }
        continue;
      }
    }
    fields.push(filter);
  }

  return { ...filters, fields, textSearch };
}

/** Lookup filters like parent_company: geox → search record name instead. */
export function promoteMisplacedLookupFiltersToNameSearch(
  schema: CustomObjectSchemaListItem,
  filters: PilotRecordFilters,
  userMessage?: string,
): PilotRecordFilters {
  if (filters.fields.length === 0) {
    return filters;
  }

  const fields: FieldFilter[] = [];
  let textSearch = filters.textSearch;

  for (const filter of filters.fields) {
    if (filter.empty) {
      fields.push(filter);
      continue;
    }

    const fieldDef = schema.fields.find((field) => field.apiName === filter.fieldApiName);
    if (fieldDef && lookupFilterShouldBecomeNameSearch(schema, fieldDef, userMessage)) {
      const probe = filter.matchValues.join(" or ") || filter.userPhrase;
      const asText = buildTextSearchFilter(probe, "matching", "record_name");
      if (asText) {
        textSearch = textSearch ? mergeTextSearchFilters(textSearch, asText) : asText;
      }
      continue;
    }
    fields.push(filter);
  }

  return { ...filters, fields, textSearch };
}

function finalizePilotRecordFilters(
  schema: CustomObjectSchemaListItem,
  filters: PilotRecordFilters,
  userMessage?: string,
): PilotRecordFilters {
  return promoteMisplacedLookupFiltersToNameSearch(
    schema,
    promoteInvalidCountryFiltersToTextSearch(schema, filters),
    userMessage,
  );
}

export function parsePilotRecordFilters(
  schema: CustomObjectSchemaListItem,
  filterText: string,
  kvFilters: Record<string, string>,
  options?: ParsePilotRecordFiltersOptions,
): PilotRecordFilters {
  const textSearchScope = options?.textSearchScope ?? "record_name";
  const { dateRange, remainder: afterDate } = stripDatePhraseFromText(filterText);
  const companyNameSearch = companyNameSearchFromFilterText(schema, afterDate.trim());
  const filterTextForParse = companyNameSearch ? "" : afterDate;
  const { textSearch: fromNamePhrase, remainder: afterText } =
    parseTextSearchFromFilterText(filterTextForParse);
  let textSearch: TextSearchFilter | undefined =
    companyNameSearch ?? fromNamePhrase ?? undefined;

  const peeledAttachments = peelAttachmentCriteriaFromText(afterText);
  const fields = parseFieldPhrasesFromText(schema, peeledAttachments.remainder);

  const mappedKv = mapValuesToSchemaFields(kvFilters, schema.fields);
  for (const [apiName, value] of Object.entries(mappedKv)) {
    const field = schema.fields.find((f) => f.apiName === apiName);
    if (!value.trim()) continue;

    const fieldHint = field?.name ?? apiName;
    const nameSearch = textSearchFromNameFieldHint(
      schema,
      fieldHint,
      value,
      Boolean(field && !isNameLikeFieldHint(apiName)),
    );
    if (nameSearch) {
      textSearch = mergeTextSearch(textSearch, nameSearch) ?? nameSearch;
      continue;
    }

    if (!field) continue;
    const built = buildFieldFilter(schema, field.name, value);
    if (built) fields.push(built);
  }

  if (!textSearch && peeledAttachments.remainder.trim()) {
    const bare = peeledAttachments.remainder.trim();
    const skipBareName =
      isRelativeDateOnlyFilterText(bare) || GENERIC_OBJECT_REMAINDER.test(bare);
    if (
      !skipBareName &&
      !bare.includes(":") &&
      bare.split(/\s+/).length <= 6 &&
      fields.length === 0 &&
      !isFieldAssignmentPhrase(bare)
    ) {
      const bareSearch = buildTextSearchFilter(bare, "matching", textSearchScope);
      if (bareSearch) {
        textSearch = bareSearch;
      }
    }
  }

  return finalizePilotRecordFilters(
    schema,
    {
      dateRange,
      fields: consolidateFieldFilters(fields),
      textSearch,
      hasAttachments: peeledAttachments.hasAttachments,
    },
    options?.userMessage,
  );
}

export function describePilotFilters(filters: PilotRecordFilters): string | null {
  const parts: string[] = [];
  if (filters.dateRange) {
    parts.push(filters.dateRange.label);
  }
  const textLabel = describeTextSearch(filters.textSearch);
  if (textLabel) parts.push(textLabel);
  for (const related of getHasRelatedFilters(filters)) {
    parts.push(
      related.exists
        ? `has ${related.childSchemaName.toLowerCase()}`
        : `no ${related.childSchemaName.toLowerCase()}`,
    );
  }
  for (const related of getRelatedFieldFilters(filters)) {
    parts.push(related.userPhrase);
  }
  if (filters.hasAttachments === true) {
    parts.push("has attachments");
  } else if (filters.hasAttachments === false) {
    parts.push("no attachments");
  }
  for (const field of filters.fields) {
    if (field.empty === "empty") {
      parts.push(`${field.fieldLabel}: empty`);
      continue;
    }
    if (field.empty === "not_empty") {
      parts.push(`${field.fieldLabel}: has value`);
      continue;
    }
    if (field.numericOp != null && field.numericValue != null) {
      parts.push(field.userPhrase);
      continue;
    }

    if (field.dateOp === "lt" && field.dateValue) {
      parts.push(`${field.fieldLabel}: before ${field.dateValue}`);
      continue;
    }
    if (field.dateOp === "lte" && field.dateValue) {
      parts.push(`${field.fieldLabel}: on or before ${field.dateValue}`);
      continue;
    }
    if (field.dateOp === "gt" && field.dateValue) {
      parts.push(`${field.fieldLabel}: after ${field.dateValue}`);
      continue;
    }
    if (field.dateOp === "gte" && field.dateValue) {
      parts.push(`${field.fieldLabel}: on or after ${field.dateValue}`);
      continue;
    }
    if (field.dateOp === "eq" && field.dateValue) {
      parts.push(`${field.fieldLabel}: ${field.dateValue}`);
      continue;
    }

    const isoBounds = field.matchValues
      .map((value) => normalizeRecordDateValue(value))
      .filter((value): value is string => Boolean(value));

    if (isoBounds.length >= 2) {
      const sorted = [...isoBounds].sort();
      parts.push(
        `${field.fieldLabel}: ${field.userPhrase} (${sorted[0]}–${sorted[sorted.length - 1]})`,
      );
      continue;
    }

    parts.push(`${field.fieldLabel}: ${field.userPhrase}`);
  }
  if (parts.length === 0) return null;
  return parts.join(", ");
}

function recordFieldValue(record: PilotRecordListItem, apiName: string): string {
  if (apiName === "created_at") {
    return record.createdAt?.trim() ?? "";
  }
  if (apiName === "updated_at") {
    return record.updatedAt?.trim() ?? "";
  }
  if (apiName === "created_by") {
    return (
      record.createdByLabel?.trim() ||
      record.createdBy?.trim() ||
      ""
    );
  }
  if (apiName === "updated_by") {
    return (
      record.updatedByLabel?.trim() ||
      record.updatedBy?.trim() ||
      ""
    );
  }
  const raw = record.customData[apiName];
  if (raw === undefined || raw === null) return "";
  return String(raw).trim();
}

const NAME_LIKE_FIELD_API_NAMES = new Set([
  "first_name",
  "last_name",
  "name",
  "title",
]);

function isRecordFieldEmpty(
  record: PilotRecordListItem,
  fieldApiName: string,
  fieldType?: string,
): boolean {
  const stored = recordFieldValue(record, fieldApiName);
  const displayStored = recordFieldValue(record, lookupDisplayKey(fieldApiName));

  if (fieldType === "lookup") {
    return !stored && !displayStored;
  }

  return !stored;
}

function recordMatchesDateFieldFilter(stored: string, filter: FieldFilter): boolean {
  const recordDate = normalizeRecordDateValue(stored);
  if (!recordDate) {
    return false;
  }

  return recordMatchesParsedDateCriterion(recordDate, {
    dateOp: filter.dateOp ?? "eq",
    dateValue: filter.dateValue,
    matchValues: filter.matchValues,
  });
}

export function recordMatchesFieldFilter(
  record: PilotRecordListItem,
  filter: FieldFilter,
  options?: { fieldType?: string },
): boolean {
  if (filter.empty === "empty") {
    return isRecordFieldEmpty(record, filter.fieldApiName, options?.fieldType);
  }
  if (filter.empty === "not_empty") {
    return !isRecordFieldEmpty(record, filter.fieldApiName, options?.fieldType);
  }

  const stored = recordFieldValue(record, filter.fieldApiName);
  const displayStored = recordFieldValue(
    record,
    lookupDisplayKey(filter.fieldApiName),
  );

  if (filter.numericOp != null && filter.numericValue != null) {
    return stored ? recordMatchesNumericFilter(stored, filter) : false;
  }

  if (isDateLikeField(options?.fieldType)) {
    return recordMatchesDateFieldFilter(stored, filter);
  }

  const candidates = filter.matchValues;

  if (displayStored) {
    const displayHit = candidates.some((candidate) =>
      tokensMatch(displayStored, candidate),
    );
    if (displayHit) return true;
  }

  if (stored) {
    const fieldHit = candidates.some((candidate) =>
      tokensMatch(stored, candidate),
    );
    if (fieldHit) return true;
  }

  if (options?.fieldType === "lookup" && !displayStored && stored) {
    return candidates.some((candidate) => tokensMatch(stored, candidate));
  }

  if (NAME_LIKE_FIELD_API_NAMES.has(filter.fieldApiName) && record.name?.trim()) {
    return candidates.some((candidate) => tokensMatch(record.name, candidate));
  }

  return false;
}

export function applyFieldFilters(
  schema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  filters: FieldFilter[],
): PilotRecordListItem[] {
  if (filters.length === 0) return records;

  const fieldTypeByApi = new Map(
    schema.fields.map((field) => [field.apiName, field.type]),
  );
  // Audit columns on custom_records — not present on the object schema.
  fieldTypeByApi.set("created_at", "date");
  fieldTypeByApi.set("updated_at", "date");

  return records.filter((record) =>
    filters.every((filter) =>
      recordMatchesFieldFilter(record, filter, {
        fieldType: fieldTypeByApi.get(filter.fieldApiName),
      }),
    ),
  );
}

export function applyPilotRecordFilters(
  schema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  filters: Pick<PilotRecordFilters, "fields" | "textSearch">,
): PilotRecordListItem[] {
  let result = applyFieldFilters(schema, records, filters.fields);
  result = applyTextSearchFilter(schema, result, filters.textSearch);
  return result;
}

export type ListPilotRecordsQueryFilters = {
  dateRange?: DateRangeFilter;
  fieldFilters?: FieldFilter[];
  textSearch?: TextSearchFilter;
};

function relationsForChildSchema(
  parentSchema: CustomObjectSchemaListItem,
  childSchemaId: string,
  schemas: CustomObjectSchemaListItem[],
): ReverseLookupRelation[] {
  return getReverseLookupRelations(parentSchema, schemas).filter(
    (relation) => relation.childSchemaId === childSchemaId,
  );
}

export function buildHasRelatedFilter(
  parentSchema: CustomObjectSchemaListItem,
  childSchema: CustomObjectSchemaListItem,
  schemas: CustomObjectSchemaListItem[],
  exists: boolean,
): HasRelatedFilter | null {
  const relations = relationsForChildSchema(parentSchema, childSchema.id, schemas);
  if (relations.length === 0) {
    return null;
  }

  const childLabel = childSchema.name.toLowerCase();
  return {
    childSchemaId: childSchema.id,
    childSchemaName: childSchema.name,
    fieldApiNames: relations.map((relation) => relation.fieldApiName),
    exists,
    userPhrase: exists ? `have ${childLabel}` : `no ${childLabel}`,
  };
}

export function buildHasRelatedFilterForChildObject(
  parentSchema: CustomObjectSchemaListItem,
  childObjectHint: string,
  schemas: CustomObjectSchemaListItem[],
  exists: boolean,
): HasRelatedFilter | undefined {
  const childResolved = resolveObjectSchema(schemas, childObjectHint.trim());
  if ("error" in childResolved) {
    return undefined;
  }

  return (
    buildHasRelatedFilter(parentSchema, childResolved.schema, schemas, exists) ??
    undefined
  );
}

export async function filterRecordsByHasRelatedChild(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    parentSchema: CustomObjectSchemaListItem;
    records: PilotRecordListItem[];
    filter: HasRelatedFilter;
    schemas: CustomObjectSchemaListItem[];
  },
): Promise<PilotRecordListItem[]> {
  if (input.records.length === 0) {
    return input.records;
  }

  const relations = relationsForChildSchema(
    input.parentSchema,
    input.filter.childSchemaId,
    input.schemas,
  );
  const fieldApiNames =
    input.filter.fieldApiNames.length > 0
      ? input.filter.fieldApiNames
      : relations.map((relation) => relation.fieldApiName);

  const relationshipTypes = [...new Set(fieldApiNames.map(lookupRelationshipType))];
  if (relationshipTypes.length === 0) {
    return input.filter.exists ? [] : input.records;
  }

  const parentIds = input.records.map((record) => record.id);
  const { data: links, error } = await supabase
    .from("object_links")
    .select("to_record_id, from_record_id, relationship_type")
    .eq("org_id", input.organizationId)
    .in("to_record_id", parentIds)
    .in("relationship_type", relationshipTypes);

  if (error) {
    console.error("[pilot-record-filters] has_related links", error);
    return input.filter.exists ? [] : input.records;
  }

  if (!links?.length) {
    return input.filter.exists ? [] : input.records;
  }

  const fromIds = [...new Set(links.map((link) => link.from_record_id))];
  const { data: childRows, error: childError } = await supabase
    .from("custom_records")
    .select("id")
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.filter.childSchemaId)
    .in("id", fromIds);

  if (childError) {
    console.error("[pilot-record-filters] has_related child rows", childError);
    return input.filter.exists ? [] : input.records;
  }

  const validChildIds = new Set((childRows ?? []).map((row) => row.id));
  const allowedTypes = new Set(relationshipTypes);
  const parentsWithChildren = new Set<string>();

  for (const link of links) {
    if (!allowedTypes.has(link.relationship_type)) {
      continue;
    }
    if (!validChildIds.has(link.from_record_id)) {
      continue;
    }
    parentsWithChildren.add(link.to_record_id);
  }

  if (input.filter.exists) {
    return input.records.filter((record) => parentsWithChildren.has(record.id));
  }

  return input.records.filter((record) => !parentsWithChildren.has(record.id));
}

export async function filterRecordsByHasAttachments(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemaId: string;
    records: PilotRecordListItem[];
    exists: boolean;
  },
): Promise<PilotRecordListItem[]> {
  if (input.records.length === 0) {
    return input.records;
  }

  const recordIds = input.records.map((record) => record.id);
  const { data, error } = await supabase
    .from("record_attachments")
    .select("record_id")
    .eq("organization_id", input.organizationId)
    .eq("schema_id", input.schemaId)
    .in("record_id", recordIds);

  if (error) {
    console.error("[pilot-record-filters] has_attachments", error);
    return input.exists ? [] : input.records;
  }

  const withAttachments = new Set((data ?? []).map((row) => row.record_id));

  if (input.exists) {
    return input.records.filter((record) => withAttachments.has(record.id));
  }

  return input.records.filter((record) => !withAttachments.has(record.id));
}

export async function applyPilotPostFetchFilters(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    parentSchema: CustomObjectSchemaListItem;
    records: PilotRecordListItem[];
    filters: PilotRecordFilters;
    schemas: CustomObjectSchemaListItem[];
  },
): Promise<PilotRecordListItem[]> {
  let result = input.records;

  for (const related of getHasRelatedFilters(input.filters)) {
    result = await filterRecordsByHasRelatedChild(supabase, {
      organizationId: input.organizationId,
      parentSchema: input.parentSchema,
      records: result,
      filter: related,
      schemas: input.schemas,
    });
  }

  const relatedFieldFilters = getRelatedFieldFilters(input.filters);
  if (relatedFieldFilters.length > 0) {
    result = await filterRecordsByRelatedFieldFilters(supabase, {
      organizationId: input.organizationId,
      sourceSchema: input.parentSchema,
      records: result,
      filters: relatedFieldFilters,
      schemas: input.schemas,
    });
  }

  if (input.filters.hasAttachments != null) {
    result = await filterRecordsByHasAttachments(supabase, {
      organizationId: input.organizationId,
      schemaId: input.parentSchema.id,
      records: result,
      exists: input.filters.hasAttachments,
    });
  }

  return result;
}
