import { objectTypeLabelVariants } from "@/lib/operations/object-name-variants";
import {
  isListAllOrCountIntent,
  stripCountQuestionPhrasing,
} from "@/lib/operations/pilot-count-intent";
import { getPrimaryNameField } from "@/lib/operations/field-values";
import {
  hasEmptyFieldIntent,
  isFieldAssignmentPhrase,
  isRelativeDateOnlyFilterText,
} from "@/lib/operations/pilot-record-filters";
import { isRecordFieldQuestion } from "@/lib/operations/pilot-record-followup";
import { isNewRecordsIntent } from "@/lib/operations/pilot-query-intent";
import {
  isIncidentalFilterText,
  stripListSearchVerbPrefix,
} from "@/lib/operations/pilot-list-browse-intent";
import { isFollowUpListIntent } from "@/lib/operations/pilot-thread-context";
import { parseNamedInfoLookupPhrase } from "@/lib/operations/pilot-name-search-intent";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import { CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

/** Secondary label apiNames often used as the human title alongside `name`. */
const SECONDARY_LABEL_API_NAMES = new Set([
  "title",
  "subject",
  "related_to",
  "company_name",
  "account_name",
  "full_name",
]);

function splitOrValuePhrases(valuePhrase: string): string[] {
  return valuePhrase
    .split(/\s*,\s*|\s+or\s+/i)
    .map((part) => part.trim())
    .filter(Boolean);
}

export type TextSearchMatchScope = "record_name" | "all_fields";

export type TextSearchFilter = {
  /** Human-readable label for summaries. */
  label: string;
  /** Each phrase is OR'd; within a phrase all tokens must match (AND). */
  phrases: string[];
  /**
   * `record_name` (default) matches only the record display name (and contact name parts).
   * `all_fields` searches custom data too (workspace-wide / "anything about …" queries).
   */
  matchScope?: TextSearchMatchScope;
};

const SEARCHABLE_FIELD_TYPES = new Set([
  "text_short",
  "text_long",
  "email",
  "phone",
  "url",
  "number",
  "currency",
  "percent",
  "date",
  "datetime",
  "single_select",
  "multi_select",
  "lookup",
]);

const NAME_FIELD_HINTS = new Set(["name", "names", "full name", "fullname"]);

const TEXT_SEARCH_PATTERNS: RegExp[] = [
  /\bhave\s+(.+?)\s+as\s+(?:a\s+)?names?\b/i,
  /\b(?:named|called)\s+(.+?)(?:\s*$|\s+with\b|\s+in\b|\s+that\b)/i,
  /\b(?:with|whose)\s+names?\s+(?:is\s+|are\s+|like\s+|containing\s+)?(.+)$/i,
  /\bnames?\s+(?:is\s+|are\s+|like\s+|containing\s+|with\s+)(.+)$/i,
  /\b(?:first\s+)?name\s+(?:is\s+|like\s+|containing\s+)(.+)$/i,
  /\bsearch(?:ing)?\s+(?:for\s+)?(.+)$/i,
];

function normalizeSearchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9@.\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Strip filler so "everything related to danone" → "danone". */
export function normalizeTextSearchPhrase(raw: string): string {
  let t = raw.trim();
  if (!t) return t;

  const patterns = [
    /^(?:everything|anything|all)\s+(?:related\s+to|about|for|with|on)\s+(.+)$/i,
    /^(?:related\s+to|about|for|regarding)\s+(.+)$/i,
    /^(?:find|search|show|get|list)\s+(?:me\s+)?(?:everything|anything|all)\s+(?:related\s+to|about)\s+(.+)$/i,
  ];

  for (const re of patterns) {
    const match = t.match(re);
    if (match?.[1]?.trim()) {
      t = match[1].trim();
      break;
    }
  }

  return t;
}

export function isNameLikeFieldHint(hint: string): boolean {
  return NAME_FIELD_HINTS.has(hint.toLowerCase().replace(/\s+/g, " "));
}

export function getSearchableFieldApiNames(schema: CustomObjectSchemaListItem): string[] {
  const apiNames: string[] = [];
  for (const field of schema.fields) {
    if (SEARCHABLE_FIELD_TYPES.has(field.type)) {
      apiNames.push(field.apiName);
    }
  }
  return apiNames;
}

function pushHaystackValue(parts: string[], raw: unknown): void {
  if (raw === undefined || raw === null) return;
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (trimmed) parts.push(trimmed);
    return;
  }
  if (typeof raw === "number" || typeof raw === "boolean") {
    parts.push(String(raw));
  }
}

export function buildRecordSearchHaystack(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
): string {
  const parts: string[] = [];
  const seen = new Set<string>();

  function add(value: unknown) {
    const before = parts.length;
    pushHaystackValue(parts, value);
    if (parts.length > before) {
      seen.add(parts[parts.length - 1]!.toLowerCase());
    }
  }

  if (record.name?.trim()) {
    add(record.name);
  }

  for (const field of schema.fields) {
    add(record.customData[field.apiName]);
    if (field.type === "lookup") {
      add(record.customData[`${field.apiName}__display`]);
    }
  }

  for (const [key, raw] of Object.entries(record.customData)) {
    if (key.endsWith("__schema_id")) continue;
    if (key.endsWith("__display")) continue;
    const asString = typeof raw === "string" ? raw.trim() : "";
    if (asString && !seen.has(asString.toLowerCase())) {
      add(raw);
    }
  }

  if (schema.name === CONTACTS_OBJECT_NAME) {
    const first = record.customData.first_name;
    const last = record.customData.last_name;
    if (typeof first === "string" && typeof last === "string") {
      parts.push(`${first} ${last}`);
    }
  }

  return parts.join(" ");
}

/**
 * Haystack for find-by-name across all objects:
 * record.name + primary label field + common secondary labels + contact name parts.
 */
export function buildRecordNameHaystack(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
): string {
  const parts: string[] = [];
  const seen = new Set<string>();

  function add(value: unknown) {
    if (typeof value !== "string") return;
    const trimmed = value.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    parts.push(trimmed);
  }

  add(record.name);

  const primary = getPrimaryNameField(schema);
  if (primary) {
    add(record.customData[primary.apiName]);
    if (primary.type === "lookup") {
      add(record.customData[`${primary.apiName}__display`]);
    }
  }

  for (const field of schema.fields) {
    if (!SECONDARY_LABEL_API_NAMES.has(field.apiName)) continue;
    if (primary && field.apiName === primary.apiName) continue;
    add(record.customData[field.apiName]);
    if (field.type === "lookup") {
      add(record.customData[`${field.apiName}__display`]);
    }
  }

  if (schema.name === CONTACTS_OBJECT_NAME) {
    const first = record.customData.first_name;
    const last = record.customData.last_name;
    if (typeof first === "string") add(first);
    if (typeof last === "string") add(last);
    if (typeof first === "string" && typeof last === "string") {
      add(`${first.trim()} ${last.trim()}`);
    }
  }

  return parts.join(" ");
}

function tokenMatchesHaystack(token: string, haystackNormalized: string): boolean {
  const norm = token.trim();
  if (!norm) return true;

  if (norm.length <= 2) {
    return haystackNormalized.split(" ").some((word) => word === norm);
  }

  const padded = ` ${haystackNormalized} `;
  if (padded.includes(` ${norm} `)) {
    return true;
  }

  // Substring fallback only for longer tokens (emails / distinctive fragments).
  // Short stems like "art" / "test" over-match unrelated titles.
  if (norm.length < 4) {
    return false;
  }
  return haystackNormalized.includes(norm);
}

function phraseMatchesHaystack(phrase: string, haystackNormalized: string): boolean {
  const tokens = normalizeSearchText(phrase).split(" ").filter(Boolean);
  if (tokens.length === 0) return true;
  return tokens.every((token) => tokenMatchesHaystack(token, haystackNormalized));
}

export function recordMatchesTextSearch(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
  filter: TextSearchFilter,
): boolean {
  const scope = filter.matchScope ?? "record_name";
  const rawHaystack =
    scope === "all_fields"
      ? buildRecordSearchHaystack(schema, record)
      : buildRecordNameHaystack(schema, record);
  const haystack = normalizeSearchText(rawHaystack);
  if (!haystack) return false;

  return filter.phrases.some((phrase) => phraseMatchesHaystack(phrase, haystack));
}

export function buildTextSearchFilter(
  rawQuery: string,
  labelPrefix = "matching",
  matchScope: TextSearchMatchScope = "record_name",
): TextSearchFilter | null {
  const trimmed = normalizeTextSearchPhrase(rawQuery.trim());
  if (!trimmed) return null;

  const phrases = splitOrValuePhrases(trimmed);
  if (phrases.length === 0) return null;

  const labelVerb =
    matchScope === "record_name" && labelPrefix === "matching" ? "named" : labelPrefix;

  return {
    label: `${labelVerb} "${phrases.join('" or "')}"`,
    phrases,
    matchScope,
  };
}

/** Extract name/text search intent from leftover natural-language filter text. */
export function parseTextSearchFromFilterText(
  filterText: string,
): { textSearch: TextSearchFilter | null; remainder: string } {
  let text = filterText.trim();
  if (!text) {
    return { textSearch: null, remainder: "" };
  }

  for (const pattern of TEXT_SEARCH_PATTERNS) {
    const match = text.match(pattern);
    if (!match?.[1]?.trim()) continue;

    const captured = match[1].trim();
    const textSearch = buildTextSearchFilter(captured, "name", "record_name");
    if (!textSearch) continue;

    text = text.replace(match[0], " ").replace(/\s+/g, " ").trim();
    return { textSearch, remainder: text };
  }

  return { textSearch: null, remainder: text };
}

/** Strip list/find verbs and object label so filter parsers see only criteria. */
export function userMessageToFilterText(
  userMessage: string,
  schema: CustomObjectSchemaListItem,
): string {
  let remainder = stripLeadingSearchVerbs(userMessage.trim());
  remainder = stripCountQuestionPhrasing(remainder);
  remainder = stripObjectPrefix(remainder, schema);
  remainder = remainder.replace(/^all$/i, "").trim();
  return remainder;
}

export function textSearchLooksLikeFieldCriteria(
  filter: TextSearchFilter | undefined,
): boolean {
  if (!filter?.phrases.length) return false;
  return filter.phrases.some((phrase) => {
    const p = phrase.trim().toLowerCase();
    return (
      /\b(?:in|with|avec)\s+/.test(p) ||
      /\b(?:that|who)\s+are\b/.test(p) ||
      /\bare\s+(?:a\s+|an\s+)?\w/.test(p) ||
      /\bwith\s+type\b/.test(p) ||
      /\btype\s*:/.test(p) ||
      /\bstage\b/.test(p) ||
      /\bstatus\b/.test(p) ||
      /^stage\s+/.test(p) ||
      /\s*=\s*/.test(p) ||
      isFieldAssignmentPhrase(p)
    );
  });
}

/** Contacts have no `name` field — map name-like field filters to text search. */
export function textSearchFromNameFieldHint(
  schema: CustomObjectSchemaListItem,
  fieldHint: string,
  valuePhrase: string,
  hasSchemaField: boolean,
): TextSearchFilter | null {
  if (hasSchemaField && !isNameLikeFieldHint(fieldHint)) {
    return null;
  }
  if (!isNameLikeFieldHint(fieldHint) && schema.name !== CONTACTS_OBJECT_NAME) {
    return null;
  }
  if (!isNameLikeFieldHint(fieldHint) && hasSchemaField) {
    return null;
  }

  return buildTextSearchFilter(valuePhrase, "name", "record_name");
}

export function mergeTextSearchFilters(
  existing: TextSearchFilter,
  next: TextSearchFilter,
): TextSearchFilter {
  const phrases = [...new Set([...existing.phrases, ...next.phrases])];
  const matchScope =
    existing.matchScope === "all_fields" || next.matchScope === "all_fields"
      ? "all_fields"
      : "record_name";
  return {
    label: `${existing.label}; ${next.label}`,
    phrases,
    matchScope,
  };
}

export function describeTextSearch(filter: TextSearchFilter | undefined): string | null {
  return filter?.label ?? null;
}

const FILTER_REMAINDER_SKIP =
  /^(?:created|updated|in\s+stage|with\s+stage|stage\s+is|where\s+)/i;

function stripLeadingSearchVerbs(text: string): string {
  return stripListSearchVerbPrefix(text);
}

export { objectTypeLabelVariants };

export function textSearchIsObjectTypeOnly(
  schema: CustomObjectSchemaListItem,
  filter: TextSearchFilter | undefined,
): boolean {
  if (!filter?.phrases.length) return false;

  const variants = objectTypeLabelVariants(schema);
  return filter.phrases.every((phrase) => {
    const tokens = phrase.trim().toLowerCase().split(/\s+/).filter(Boolean);
    return tokens.length > 0 && tokens.every((token) => variants.has(token));
  });
}

function stripObjectPrefix(
  remainder: string,
  schema: CustomObjectSchemaListItem,
): string {
  let text = remainder.trim();
  const labels = [
    schema.name,
    schema.apiName,
    schema.apiName.replace(/_/g, " "),
  ].filter(Boolean);

  for (const label of labels.sort((a, b) => b.length - a.length)) {
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rePrefix = new RegExp(`^${escaped}s?\\b\\s+`, "i");
    const reTrail = new RegExp(`\\s+${escaped}s?\\b$`, "i");
    const reExact = new RegExp(`^${escaped}s?\\b$`, "i");
    if (rePrefix.test(text)) {
      text = text.replace(rePrefix, "").trim();
      break;
    }
    if (reTrail.test(text)) {
      text = text.replace(reTrail, "").trim();
      break;
    }
    if (reExact.test(text)) {
      text = "";
      break;
    }
  }

  text = text
    .replace(/^(?:records?|contacts?|deals?|tasks?|projects?)\s+/i, "")
    .trim();

  if (text && objectTypeLabelVariants(schema).has(text.toLowerCase())) {
    return "";
  }

  if (text) {
    const asObject = resolveObjectSchema([schema], text);
    if (!("error" in asObject) && asObject.schema.id === schema.id) {
      return "";
    }
  }

  return text;
}

/**
 * When the model omits text_search, infer it from the user's message (e.g. "find Andrei").
 */
export function inferTextSearchFromUserMessage(
  userText: string,
  schema: CustomObjectSchemaListItem,
): TextSearchFilter | null {
  const trimmed = userText.trim();
  if (!trimmed) return null;

  if (
    isListAllOrCountIntent(trimmed) ||
    isFollowUpListIntent(trimmed) ||
    isRecordFieldQuestion(trimmed) ||
    isNewRecordsIntent(trimmed) ||
    hasEmptyFieldIntent(trimmed)
  ) {
    return null;
  }

  const infoLookupName = parseNamedInfoLookupPhrase(trimmed);
  if (infoLookupName) {
    return buildTextSearchFilter(infoLookupName, "matching", "record_name");
  }

  const fromPatterns = parseTextSearchFromFilterText(trimmed);
  if (fromPatterns.textSearch) {
    return fromPatterns.textSearch;
  }

  const remainder = userMessageToFilterText(trimmed, schema);

  if (schema.name === "Companies" && remainder) {
    const companyName = remainder
      .trim()
      .match(/^(?:the\s+)?(.+?)\s+compan(?:y|ies)\s*$/i)?.[1]
      ?.trim();
    if (companyName) {
      return buildTextSearchFilter(companyName, "matching", "record_name");
    }
  }

  if (
    !remainder ||
    FILTER_REMAINDER_SKIP.test(remainder) ||
    isRelativeDateOnlyFilterText(remainder) ||
    isIncidentalFilterText(remainder)
  ) {
    return null;
  }

  if (objectTypeLabelVariants(schema).has(remainder.toLowerCase())) {
    return null;
  }

  const remainderAsObject = resolveObjectSchema([schema], remainder);
  if (!("error" in remainderAsObject) && remainderAsObject.schema.id === schema.id) {
    return null;
  }

  if (
    /\bin\s+.+?\s+stage\b/i.test(remainder) ||
    /\b(?:in|with)\s+stage\b/i.test(remainder) ||
    /\b(?:that|who)\s+are\b/i.test(remainder) ||
    /^are\s+/i.test(remainder) ||
    isFieldAssignmentPhrase(remainder)
  ) {
    return null;
  }

  if (remainder.length > 120 || remainder.includes(":")) {
    return null;
  }

  const normalized = normalizeTextSearchPhrase(remainder);
  const wordCount = normalized.split(/\s+/).filter(Boolean).length;
  if (wordCount === 0 || wordCount > 6) {
    return null;
  }

  const broadRelated =
    /^(?:everything|anything|all)\s+(?:related\s+to|about|for|with|on)\s+/i.test(
      userText.trim(),
    ) || /^(?:related\s+to|about|for|regarding)\s+/i.test(userText.trim());

  return buildTextSearchFilter(
    normalized,
    "matching",
    broadRelated ? "all_fields" : "record_name",
  );
}

export function applyTextSearchFilter(
  schema: CustomObjectSchemaListItem,
  records: PilotRecordListItem[],
  filter: TextSearchFilter | undefined,
): PilotRecordListItem[] {
  if (!filter) return records;
  return records.filter((record) => recordMatchesTextSearch(schema, record, filter));
}
