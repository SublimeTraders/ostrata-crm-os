import {
  consolidateFieldFilters,
  extractCompoundCriteriaFromFilterText,
  getHasRelatedFilters,
  getRelatedFieldFilters,
  isFieldAssignmentPhrase,
  parsePilotRecordFilters,
  peelAttachmentCriteriaFromText,
  promoteInvalidCountryFiltersToTextSearch,
  promoteMisplacedLookupFiltersToNameSearch,
  reconcileFiltersWithAttachmentCriteria,
  splitCompoundCriteriaClauses,
  type HasRelatedFilter,
  type PilotRecordFilters,
} from "@/lib/operations/pilot-record-filters";
import { hasCrossObjectFilterSignal } from "@/lib/operations/pilot-related-filter-intent";
import { hasEmptyFieldIntent } from "@/lib/operations/pilot-record-filters";
import { isListAllOrCountIntent, textSearchIsQuestionPhrase } from "@/lib/operations/pilot-count-intent";
import {
  isIncidentalFilterText,
  stripIncidentalListModifiers,
  stripListSearchVerbPrefix,
} from "@/lib/operations/pilot-list-browse-intent";
import {
  parseMessageForObjectSearch,
  textSearchIsFilterSentence,
  textSearchIsQualifierJunk,
} from "@/lib/operations/pilot-query-intent";
import { parseHasRelatedSearchIntent } from "@/lib/operations/pilot-query-intent";
import { isRecordFieldQuestion } from "@/lib/operations/pilot-record-followup";
import { isFollowUpListIntent } from "@/lib/operations/pilot-thread-context";
import {
  inferTextSearchFromUserMessage,
  mergeTextSearchFilters,
  textSearchIsObjectTypeOnly,
  textSearchLooksLikeFieldCriteria,
  userMessageToFilterText,
} from "@/lib/operations/pilot-text-search";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";

import { applyDateIntentFromUserMessage } from "@/lib/operations/pilot-date-field-filter";

import type { StructuredSearchFilters } from "./structured-search-filters";
import { parseStructuredSearchFilters } from "./structured-search-filters";

export type ResolveSearchFiltersOptions = {
  /**
   * AI tool path: prefer model `filters`, but still apply NL criteria from the user
   * message when the model omitted field_filters (deterministic list + safety net).
   */
  trustStructuredFilters?: boolean;
  /** Full schema list — improves object + filter clause extraction from the message. */
  schemas?: CustomObjectSchemaListItem[];
};

function mergeTextSearch(
  existing: PilotRecordFilters["textSearch"],
  next: NonNullable<PilotRecordFilters["textSearch"]> | null,
): PilotRecordFilters["textSearch"] {
  if (!next) return existing;
  if (!existing) return next;
  return mergeTextSearchFilters(existing, next);
}

function dropObjectTypeTextSearch(
  schema: CustomObjectSchemaListItem,
  filters: PilotRecordFilters,
): PilotRecordFilters {
  if (!textSearchIsObjectTypeOnly(schema, filters.textSearch)) {
    return filters;
  }
  return { ...filters, textSearch: undefined };
}

function dropFilterPhraseTextSearch(filters: PilotRecordFilters): PilotRecordFilters {
  if (!textSearchLooksLikeFieldCriteria(filters.textSearch)) {
    return filters;
  }
  return { ...filters, textSearch: undefined };
}

function textSearchPhraseIsJunk(phrase: string, userMessage?: string): boolean {
  const t = phrase.trim();
  if (!t) return true;
  if (textSearchIsQuestionPhrase(t)) return true;
  if (textSearchIsFilterSentence(t)) return true;
  if (textSearchIsQualifierJunk(t)) return true;
  // Long phrases are OK when they look like a record title/name (model-supplied
  // text_search). Only junk when the phrase is basically the whole user question.
  if (t.length > 120) return true;
  if (userMessage) {
    const norm = (s: string) => s.toLowerCase().replace(/[?.!]+$/, "").trim();
    if (norm(t) === norm(userMessage)) return true;
    // Near-copy of the full question (e.g. "find overdue tasks for julien…") — not a name.
    if (
      norm(t).length >= 24 &&
      norm(userMessage).startsWith(norm(t).slice(0, 20)) &&
      t.split(/\s+/).length >= 6
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Drop junk / object-type text_search. Keep real name/title phrases even when
 * field_filters exist — they AND together (do not wipe text_search).
 */
function sanitizeStructuredTextSearch(
  schema: CustomObjectSchemaListItem,
  filters: PilotRecordFilters,
  _structured: StructuredSearchFilters | undefined,
  userMessage?: string,
): PilotRecordFilters {
  const next = dropFilterPhraseTextSearch(dropObjectTypeTextSearch(schema, filters));

  if (!next.textSearch?.phrases.length) {
    return next;
  }

  const phrases = next.textSearch.phrases.filter(
    (p) => !textSearchPhraseIsJunk(p, userMessage),
  );

  if (phrases.length === 0) {
    return { ...next, textSearch: undefined };
  }

  return {
    ...next,
    textSearch: { ...next.textSearch, phrases },
  };
}

const FILTER_CRITERIA_HINT =
  /\b(?:where|with|without|avec|ayant|dont|in|stage|status|type|amount|over|under|greater|less|at\s+least|between|due|close|assignee|owner|null|empty|blank|missing|don'?t\s+have|do\s+not\s+have|no\s+\w+|that\s+have|have\s+\w+|attachments?|related\s+to|for\s+the|plus\s+de|moins\s+de|sup[eé]rieur(?:e)?(?:\s+[àa])?|inf[eé]rieur(?:e)?(?:\s+[àa])?|au\s+moins|au[\s-]?dessus|en[\s-]?dessous|sans|n[''](?:ont|a)\s+pas|n['']ayant\s+pas|pas\s+de|vide|manquant|aucun|il\s+manque|d[eé]pourvu|this\s+month|last\s+month|this\s+week|last\s+week|ce\s+mois|cette\s+semaine|aujourd['']hui|cr[eé][eé]s?)\b|€|\$|=/i;

function userMessageHasFilterCriteria(
  userMessage: string,
  schema: CustomObjectSchemaListItem,
  schemas?: CustomObjectSchemaListItem[],
): boolean {
  const msg = userMessage.trim();
  if (!msg) return false;
  if (isFollowUpListIntent(msg)) return false;
  if (isFieldAssignmentPhrase(msg)) return true;
  if (/^\s*where\b/i.test(msg)) return true;
  if (FILTER_CRITERIA_HINT.test(msg)) return true;

  if (schemas?.length) {
    const parsed = parseMessageForObjectSearch(msg, schemas);
    if (parsed?.filterText && !isIncidentalFilterText(parsed.filterText)) {
      return true;
    }
  }

  const remainder = userMessageToFilterText(msg, schema);
  if (remainder && !isIncidentalFilterText(remainder)) {
    return true;
  }

  const stripped = stripIncidentalListModifiers(
    stripListSearchVerbPrefix(msg),
  );
  return Boolean(stripped && !isIncidentalFilterText(stripped) && FILTER_CRITERIA_HINT.test(stripped));
}

function isPureCountOrListAllMessage(userMessage: string): boolean {
  if (!isListAllOrCountIntent(userMessage)) {
    return false;
  }
  return !FILTER_CRITERIA_HINT.test(userMessage);
}

function nlFilterTextFromUserMessage(
  userMessage: string,
  schema: CustomObjectSchemaListItem,
  schemas?: CustomObjectSchemaListItem[],
): string {
  const msg = userMessage.trim();
  if (!msg) return "";

  if (schemas?.length) {
    const parsed = parseMessageForObjectSearch(msg, schemas);
    if (parsed?.filterText && !isIncidentalFilterText(parsed.filterText)) {
      return parsed.filterText;
    }
  }

  if (/^\s*where\b/i.test(msg) || isFieldAssignmentPhrase(msg)) {
    return msg;
  }

  const remainder = userMessageToFilterText(msg, schema);
  if (remainder && !isIncidentalFilterText(remainder)) {
    return remainder;
  }

  return "";
}

/** Merge NL field/date filters from the user message (AND with structured field_filters). */
function mergeNlFiltersFromUserMessage(
  schema: CustomObjectSchemaListItem,
  filters: PilotRecordFilters,
  userMessage?: string,
  schemas?: CustomObjectSchemaListItem[],
): PilotRecordFilters {
  const msg = userMessage?.trim();
  if (!msg || isRecordFieldQuestion(msg) || isFollowUpListIntent(msg)) {
    return filters;
  }
  if (getRelatedFieldFilters(filters).length > 0 || hasCrossObjectFilterSignal(msg)) {
    return filters;
  }
  if (hasEmptyFieldIntent(msg)) {
    return filters;
  }
  if (isPureCountOrListAllMessage(msg)) {
    return filters;
  }
  if (!userMessageHasFilterCriteria(msg, schema, schemas)) {
    return filters;
  }

  const nlFilterText = nlFilterTextFromUserMessage(msg, schema, schemas);
  if (!nlFilterText) {
    return filters;
  }

  const fromMessage = parsePilotRecordFilters(schema, nlFilterText, {});
  let next: PilotRecordFilters = { ...filters };

  if (!next.dateRange && fromMessage.dateRange) {
    next = { ...next, dateRange: fromMessage.dateRange };
  }

  if (fromMessage.fields.length > 0) {
    next = {
      ...next,
      fields: consolidateFieldFilters([...next.fields, ...fromMessage.fields]),
    };
  }

  if (
    fromMessage.textSearch &&
    !textSearchIsObjectTypeOnly(schema, fromMessage.textSearch) &&
    !textSearchLooksLikeFieldCriteria(fromMessage.textSearch)
  ) {
    next = {
      ...next,
      textSearch: mergeTextSearch(next.textSearch, fromMessage.textSearch),
    };
  }

  if (fromMessage.hasAttachments != null) {
    next = { ...next, hasAttachments: fromMessage.hasAttachments };
  }

  return next;
}

function mergeHasRelatedList(
  existing: HasRelatedFilter[],
  incoming: HasRelatedFilter[],
): HasRelatedFilter[] {
  let next = [...existing];
  for (const filter of incoming) {
    const duplicate = next.some(
      (item) =>
        item.childSchemaId === filter.childSchemaId && item.exists === filter.exists,
    );
    if (!duplicate) {
      next = [...next, filter];
    }
  }
  return next;
}

function mergeCompoundCriteriaFromUserMessage(
  schema: CustomObjectSchemaListItem,
  filters: PilotRecordFilters,
  userMessage?: string,
  schemas?: CustomObjectSchemaListItem[],
): PilotRecordFilters {
  if (!userMessage?.trim() || !schemas?.length) {
    return filters;
  }

  let hasRelatedFilters = getHasRelatedFilters(filters);
  let hasAttachments = filters.hasAttachments;

  const nlFilterText = nlFilterTextFromUserMessage(userMessage, schema, schemas);
  for (const text of [nlFilterText, userMessage.trim()].filter(Boolean)) {
    const peeled = peelAttachmentCriteriaFromText(text);
    if (peeled.hasAttachments != null) {
      hasAttachments = peeled.hasAttachments;
    }
  }

  const clauseSources = [
    ...splitCompoundCriteriaClauses(nlFilterText),
    ...splitCompoundCriteriaClauses(userMessage.trim()),
  ];

  for (const text of [nlFilterText, userMessage.trim()].filter(Boolean)) {
    const extracted = extractCompoundCriteriaFromFilterText(text, schema, schemas);
    if (extracted.hasAttachments != null) {
      hasAttachments = extracted.hasAttachments;
    }
    hasRelatedFilters = mergeHasRelatedList(
      hasRelatedFilters,
      extracted.hasRelatedFilters,
    );
  }

  for (const clause of clauseSources) {
    const extracted = extractCompoundCriteriaFromFilterText(clause, schema, schemas);
    if (extracted.hasAttachments != null) {
      hasAttachments = extracted.hasAttachments;
    }
    hasRelatedFilters = mergeHasRelatedList(
      hasRelatedFilters,
      extracted.hasRelatedFilters,
    );
  }

  if (hasRelatedFilters.length === 0) {
    const parsed = parseHasRelatedSearchIntent(userMessage, schemas);
    if (parsed) {
      const parentResolved = resolveObjectSchema(schemas, parsed.parentObjectName);
      if (
        !("error" in parentResolved) &&
        parentResolved.schema.id === schema.id
      ) {
        hasRelatedFilters = [parsed.hasRelated];
      }
    }
  }

  if (hasRelatedFilters.length === 0 && hasAttachments == null) {
    return filters;
  }

  return {
    ...filters,
    hasRelated: hasRelatedFilters[0],
    hasRelatedFilters,
    hasAttachments,
  };
}

function resolveFromStructuredOnly(
  schema: CustomObjectSchemaListItem,
  structured: StructuredSearchFilters | undefined,
  userMessage?: string,
  schemas?: CustomObjectSchemaListItem[],
): PilotRecordFilters {
  let filters = parseStructuredSearchFilters(schema, structured, {
    userMessage,
    schemas,
  });
  if (getRelatedFieldFilters(filters).length > 0) {
    filters = dropFilterPhraseTextSearch({ ...filters, textSearch: undefined });
  }
  if (hasEmptyFieldIntent(userMessage ?? "")) {
    filters = dropFilterPhraseTextSearch({ ...filters, textSearch: undefined });
  }
  filters = mergeNlFiltersFromUserMessage(schema, filters, userMessage, schemas);
  filters = mergeCompoundCriteriaFromUserMessage(schema, filters, userMessage, schemas);
  if (filters.fields.length > 0) {
    filters = dropFilterPhraseTextSearch(filters);
  }

  // Same as NL path: when the model/router omits text_search, infer the
  // named person/account from the user message (e.g. "infos pour Julien").
  const needsNameInference =
    !filters.textSearch?.phrases.length &&
    filters.fields.length === 0 &&
    !filters.dateRange;
  if (needsNameInference && userMessage?.trim()) {
    const inferred = inferTextSearchFromUserMessage(userMessage, schema);
    if (
      inferred &&
      !textSearchIsObjectTypeOnly(schema, inferred) &&
      !textSearchLooksLikeFieldCriteria(inferred)
    ) {
      filters = {
        ...filters,
        textSearch: mergeTextSearch(filters.textSearch, inferred),
      };
    }
  }

  filters = promoteInvalidCountryFiltersToTextSearch(schema, filters);
  filters = promoteMisplacedLookupFiltersToNameSearch(schema, filters, userMessage);
  filters = reconcileFiltersWithAttachmentCriteria(schema, filters, userMessage);
  return sanitizeStructuredTextSearch(schema, filters, structured, userMessage);
}

function resolveWithNlAugment(
  schema: CustomObjectSchemaListItem,
  structured: StructuredSearchFilters | undefined,
  userMessage?: string,
  schemas?: CustomObjectSchemaListItem[],
): PilotRecordFilters {
  let filters = dropObjectTypeTextSearch(
    schema,
    parseStructuredSearchFilters(schema, structured, { userMessage, schemas }),
  );

  const hasStructuredFieldFilters = (structured?.field_filters?.length ?? 0) > 0;

  if (userMessage?.trim() && isRecordFieldQuestion(userMessage)) {
    return dropObjectTypeTextSearch(schema, {
      dateRange: filters.dateRange,
      fields: applyDateIntentFromUserMessage(schema, filters.fields, userMessage),
      textSearch: undefined,
    });
  }

  filters = mergeNlFiltersFromUserMessage(schema, filters, userMessage, schemas);

  const msg = userMessage?.trim();
  const parseNlFromMessage =
    msg &&
    (/^\s*where\b/i.test(msg) ||
      isFieldAssignmentPhrase(msg) ||
      !textSearchIsFilterSentence(msg));

  if (parseNlFromMessage && msg) {
    const nlFilterText =
      nlFilterTextFromUserMessage(msg, schema, schemas) ||
      (/^\s*where\b/i.test(msg) || isFieldAssignmentPhrase(msg)
        ? msg
        : userMessageToFilterText(msg, schema));
    if (nlFilterText) {
      const fromMessage = parsePilotRecordFilters(schema, nlFilterText, {});
      if (!filters.dateRange && fromMessage.dateRange) {
        filters = { ...filters, dateRange: fromMessage.dateRange };
      }
      if (fromMessage.fields.length > 0) {
        filters = {
          ...filters,
          fields: consolidateFieldFilters([
            ...filters.fields,
            ...fromMessage.fields,
          ]),
        };
      }
      if (
        fromMessage.textSearch &&
        !textSearchIsObjectTypeOnly(schema, fromMessage.textSearch) &&
        !textSearchLooksLikeFieldCriteria(fromMessage.textSearch)
      ) {
        filters = {
          ...filters,
          textSearch: mergeTextSearch(filters.textSearch, fromMessage.textSearch),
        };
      }
      if (fromMessage.hasAttachments != null) {
        filters = { ...filters, hasAttachments: fromMessage.hasAttachments };
      }
    }
  }

  filters = mergeCompoundCriteriaFromUserMessage(schema, filters, userMessage, schemas);

  if (filters.fields.length > 0 || hasStructuredFieldFilters) {
    filters = dropFilterPhraseTextSearch(filters);
  }

  const needsNameInference =
    !filters.textSearch?.phrases.length &&
    filters.fields.length === 0 &&
    !filters.dateRange;

  if (needsNameInference && userMessage?.trim()) {
    const inferred = inferTextSearchFromUserMessage(userMessage, schema);
    if (
      inferred &&
      !textSearchIsObjectTypeOnly(schema, inferred) &&
      !textSearchLooksLikeFieldCriteria(inferred)
    ) {
      filters = {
        ...filters,
        textSearch: mergeTextSearch(filters.textSearch, inferred),
      };
    }
  }

  if (
    userMessage?.trim() &&
    (isPureCountOrListAllMessage(userMessage) || isFollowUpListIntent(userMessage))
  ) {
    return dropObjectTypeTextSearch(schema, {
      ...filters,
      fields: applyDateIntentFromUserMessage(schema, filters.fields, userMessage),
      textSearch: undefined,
    });
  }

  filters = promoteInvalidCountryFiltersToTextSearch(schema, filters);
  filters = promoteMisplacedLookupFiltersToNameSearch(schema, filters, userMessage);
  filters = reconcileFiltersWithAttachmentCriteria(schema, filters, userMessage);
  filters = sanitizeStructuredTextSearch(schema, filters, structured, userMessage);

  return dropObjectTypeTextSearch(schema, {
    ...filters,
    fields: applyDateIntentFromUserMessage(schema, filters.fields, userMessage),
  });
}

/**
 * Build filters for search_records.
 * AI turns use trustStructuredFilters (model filters + NL safety net from the user message).
 */
export function resolveSearchFilters(
  schema: CustomObjectSchemaListItem,
  structured: StructuredSearchFilters | undefined,
  userMessage?: string,
  options?: ResolveSearchFiltersOptions,
): PilotRecordFilters {
  const schemas = options?.schemas;
  if (options?.trustStructuredFilters) {
    return resolveFromStructuredOnly(schema, structured, userMessage, schemas);
  }
  return resolveWithNlAugment(schema, structured, userMessage, schemas);
}
