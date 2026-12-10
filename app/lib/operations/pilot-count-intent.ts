import type { AppLocale } from "@/i18n/config";
import { pilotSearchCountMessage } from "@/lib/ai/pilot-ui-messages";
import { FR_OBJECT_HINT_SYNONYMS } from "@/lib/operations/object-hint-locale";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

const FR_OBJECT_HINTS = FR_OBJECT_HINT_SYNONYMS;

/** Generic nouns that mean "all records in the workspace", not one object. */
const GENERIC_RECORD_NOUN_RE =
  /^(?:records?|enregistrements?|objets?|entries|items?|donn[eé]es|data)$/i;

/** User wants a total or full list, not a keyword search. */
export function isListAllOrCountIntent(message: string): boolean {
  const t = message.trim().toLowerCase();
  return (
    /\bhow\s+many\b/i.test(t) ||
    /^count\b/i.test(t) ||
    /\bnumber\s+of\b/i.test(t) ||
    /\btotal\s+(?:number\s+of\s+)?/i.test(t) ||
    /\bwhat(?:'s|\s+is)\s+the\s+count\s+of\b/i.test(t) ||
    /\bcombien\s+(?:de|d')\b/i.test(t) ||
    /\bcombien\s+j['']ai\s+de\b/i.test(t) ||
    /\bas[- ]tu\s+combien\s+de\b/i.test(t) ||
    /\bnombre\s+de\b/i.test(t) ||
    /\btotal\s+de\b/i.test(t)
  );
}

export function stripCountQuestionPhrasing(text: string): string {
  return text
    .replace(
      /^(?:est[- ]ce\s+que\s+)?(?:j['']ai\s+|on\s+a\s+|nous\s+avons\s+|as[- ]tu\s+)?(?:how\s+many|count(?:\s+of)?|number\s+of|total(?:\s+number\s+of)?|what(?:'s|\s+is)\s+the\s+count\s+of|combien\s+(?:de\s+|d')|combien\s+j['']ai\s+de\s+|nombre\s+de|total\s+de)\s*(?:the\s+|les?\s+|des?\s+)?/i,
      "",
    )
    .replace(/[?.!]+$/g, "")
    .replace(/\s+do\s+(?:i|we|you)\s+have\s*$/i, "")
    .replace(/\s+are\s+there\s*$/i, "")
    .replace(/\s+dans\s+(?:ma|mon|notre)\s+base\s*$/i, "")
    .replace(/\s+(?:au\s+total|in\s+total|overall|en\s+tout)\s*$/i, "")
    .replace(/[?.!]+$/g, "")
    .trim();
}

export function isGenericRecordNoun(text: string): boolean {
  const t = text
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  return GENERIC_RECORD_NOUN_RE.test(t);
}

/**
 * True for workspace-wide totals ("combien de records au total?", "how many
 * records?") — no specific object type named.
 */
export function isTotalAllRecordsCountIntent(message: string): boolean {
  if (!isListAllOrCountIntent(message)) {
    return false;
  }
  const stripped = stripCountQuestionPhrasing(message);
  if (!stripped) {
    return true;
  }
  return isGenericRecordNoun(stripped);
}

/** AI sometimes puts the whole question in text_search — never treat that as a filter. */
export function textSearchIsQuestionPhrase(raw: string): boolean {
  const t = raw.trim();
  if (!t) return false;
  if (isListAllOrCountIntent(t)) return true;
  if (/\bhow\s+many\b/i.test(t) && /\bdo\s+(?:i|we|you)\s+have\b/i.test(t)) {
    return true;
  }
  if (t.includes("?") && t.split(/\s+/).filter(Boolean).length >= 5) {
    return true;
  }
  return false;
}

export function extractObjectHintFromCountQuestion(
  message: string,
  schemas: CustomObjectSchemaListItem[],
): string | null {
  if (!isListAllOrCountIntent(message)) {
    return null;
  }

  if (isTotalAllRecordsCountIntent(message)) {
    return null;
  }

  const stripped = stripCountQuestionPhrasing(
    message
      .replace(
        /^(?:please\s+)?(?:find|show|list|get|search)\s+(?:me\s+)?(?:all\s+)?(?:the\s+)?/i,
        "",
      )
      .trim(),
  );

  if (stripped && !isGenericRecordNoun(stripped)) {
    const resolved = resolveObjectSchema(schemas, stripped);
    if (!("error" in resolved)) {
      return resolved.schema.name;
    }
  }

  const lower = message.toLowerCase();
  const tokens = new Set(
    message
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
  );
  for (const [hint, schemaKey] of Object.entries(FR_OBJECT_HINTS)) {
    const hintNorm = hint
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{M}/gu, "");
    if (tokens.has(hintNorm) || lower.includes(hint)) {
      const resolved = resolveObjectSchema(schemas, schemaKey);
      if (!("error" in resolved)) {
        return resolved.schema.name;
      }
    }
  }

  for (const schema of schemas) {
    const labels = [
      schema.name,
      schema.apiName,
      schema.apiName.replace(/_/g, " "),
    ].filter(Boolean);

    for (const label of labels) {
      const token = label.toLowerCase();
      if (token.length >= 3 && lower.includes(token)) {
        return schema.name;
      }
    }
  }

  return null;
}

export function formatCountSearchMessage(
  schemaName: string,
  count: number,
  hasMore: boolean,
  locale: AppLocale = "en",
): string {
  return pilotSearchCountMessage(locale, schemaName, count, hasMore);
}
