import { lookupDisplayKey } from "@/lib/operations/record-display";
import { normalizeLookupSearchQuery } from "@/lib/operations/normalize-lookup-query";
import { getPrimaryNameField } from "@/lib/operations/field-values";
import { CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import { isLookupField } from "@/lib/workspace/object-links";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(value: string): boolean {
  return UUID_RE.test(value.trim());
}

/** "avec ces informations" / "avec ces infos" / "with these details" — payload follows, not a lookup name. */
export const CREATE_DUMP_LEAD_IN_RE =
  /\b(?:with|avec)\s+(?:ces?\s+|these\s+|the\s+)?(?:informations?|infos?|données|details?|champs|following)\b/i;

export function isCreateFieldDumpLeadIn(text: string): boolean {
  return CREATE_DUMP_LEAD_IN_RE.test(text);
}

function lookupFieldHasValue(
  fields: Record<string, string>,
  fieldApiName: string,
): boolean {
  return Boolean(
    fields[fieldApiName]?.trim() || fields[lookupDisplayKey(fieldApiName)]?.trim(),
  );
}

/** Trim scheduling tails accidentally captured with a lookup name. */
export function finalizeLookupCandidate(raw: string): string {
  return raw
    .trim()
    .replace(
      /\s+\b(?:at|à|on|le|pour|for|from|starting|commenc(?:e|ant))\s+\d{1,2}(?::\d{2}|h\d{0,2})?\s*(?:am|pm)?\b.*$/i,
      "",
    )
    .replace(/\s+\b(?:tomorrow|today|yesterday|demain|aujourd'hui|hier)\b.*$/i, "")
    .replace(/\s+\b(?:next|this)\s+(?:week|month|monday|tuesday|wednesday|thursday|friday|saturday|sunday|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche)\b.*$/i, "")
    .trim();
}

function targetObjectKind(
  field: SchemaFieldDefinition,
  allSchemas: CustomObjectSchemaListItem[],
): "contacts" | "companies" | "deals" | "other" {
  const targetSchemaId = field.lookup?.targetSchemaId;
  const targetName =
    (targetSchemaId
      ? allSchemas.find((schema) => schema.id === targetSchemaId)?.name
      : undefined) ??
    field.name;

  const normalized = targetName
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");

  if (normalized === "contacts" || normalized === "contact") {
    return "contacts";
  }
  if (
    normalized === "companies" ||
    normalized === "company" ||
    normalized === "societe" ||
    normalized === "societes"
  ) {
    return "companies";
  }
  if (
    normalized === "deals" ||
    normalized === "deal" ||
    normalized === "affaire" ||
    normalized === "affaires" ||
    normalized === "opportunities"
  ) {
    return "deals";
  }
  return "other";
}

function extractWithPhraseCandidate(userText: string): string | null {
  // "avec ces informations" / "with these details" is a field dump, not a person.
  if (isCreateFieldDumpLeadIn(userText)) {
    return null;
  }
  const match = userText.match(
    /\b(?:with|avec)\s+(?:contact\s+|the\s+contact\s+)?([A-Za-zÀ-ÿ][\w\s.'-]{1,80})/i,
  );
  if (!match?.[1]) {
    return null;
  }
  const candidate = finalizeLookupCandidate(match[1]);
  return candidate.length >= 2 ? candidate : null;
}

function extractForPhraseCandidate(userText: string): string | null {
  // Optional object pronoun: "associe le à la société X" / "associe-la à …"
  const associated = userText.match(
    /\b(?:associ[eé]e?|li[eé]e?)(?:[\s-]+(?:le|la|l['’]|les))?\s+[àa]\s+(?:(?:la|l['’]|the)\s+)?(?:soci[eé]t[eé]|entreprise|company)\s+([A-Za-z0-9À-ÿ][\w.&'-]*)/i,
  );
  if (associated?.[1]) {
    const candidate = finalizeLookupCandidate(associated[1]);
    return candidate.length >= 2 ? candidate : null;
  }
  const match = userText.match(
    /\b(?:for|pour)\s+(?:company\s+|soci[eé]t[eé]\s+|deal\s+|affaire\s+)?([A-Za-z0-9À-ÿ][\w\s&.'-]{1,80})/i,
  );
  if (!match?.[1]) {
    return null;
  }
  const candidate = finalizeLookupCandidate(match[1]);
  return candidate.length >= 2 ? candidate : null;
}

function extractFromPrimarySubject(
  fields: Record<string, string>,
  schema: CustomObjectSchemaListItem,
): string | null {
  const primary = getPrimaryNameField(schema);
  if (!primary) {
    return null;
  }
  const subject = fields[primary.apiName]?.trim() ?? "";
  if (!subject) {
    return null;
  }

  const match =
    subject.match(/\b(?:meet(?:ing)?|call|sync|session|réunion|appel)\s+with\s+(.+)$/i) ??
    subject.match(/\b(?:with|avec)\s+(.+)$/i);
  if (!match?.[1]) {
    return null;
  }
  const candidate = finalizeLookupCandidate(match[1]);
  return candidate.length >= 2 ? candidate : null;
}

/**
 * Fill empty lookup fields from the user message and primary subject line.
 * Schema-driven — works for Events→Contact, Deals→Company, custom lookups, etc.
 */
export function enrichLookupFieldsFromUserText(
  userText: string,
  fields: Record<string, string>,
  schema: CustomObjectSchemaListItem,
  allSchemas: CustomObjectSchemaListItem[],
): Record<string, string> {
  const next = { ...fields };
  const withCandidate = extractWithPhraseCandidate(userText);
  const forCandidate = extractForPhraseCandidate(userText);
  const subjectContactCandidate = extractFromPrimarySubject(next, schema);

  for (const field of schema.fields) {
    if (!isLookupField(field) || lookupFieldHasValue(next, field.apiName)) {
      continue;
    }

    const targetSchemaId = field.lookup?.targetSchemaId;
    const targetObjectName = targetSchemaId
      ? allSchemas.find((item) => item.id === targetSchemaId)?.name
      : undefined;
    const kind = targetObjectKind(field, allSchemas);
    // Contacts.reports_to is an existing-contact lookup. "crée un contact avec …"
    // names the new person or a field dump — never their manager.
    if (
      schema.name === CONTACTS_OBJECT_NAME &&
      (kind === "contacts" || field.apiName === "reports_to")
    ) {
      continue;
    }

    let candidate: string | null = null;
    if (kind === "contacts") {
      candidate = withCandidate ?? subjectContactCandidate;
    } else if (kind === "companies" || kind === "deals") {
      candidate = forCandidate;
    } else if (field.apiName.includes("contact")) {
      candidate = withCandidate ?? subjectContactCandidate;
    } else if (field.apiName.includes("company")) {
      candidate = forCandidate;
    }

    if (!candidate || isUuid(candidate)) {
      continue;
    }

    next[field.apiName] = normalizeLookupSearchQuery(field, candidate, targetObjectName);
  }

  return next;
}

/** Score how well a lookup query matches a candidate record name. */
export function scoreLookupNameMatch(query: string, recordName: string): number {
  const needle = query.trim().toLowerCase();
  const haystack = recordName.trim().toLowerCase();
  if (!needle || !haystack) {
    return 0;
  }
  if (haystack === needle) {
    return 100;
  }
  if (haystack.startsWith(`${needle} `) || haystack.startsWith(needle)) {
    return 90;
  }
  if (haystack.includes(needle)) {
    return 80;
  }

  const tokens = needle.split(/\s+/).filter((token) => token.length > 1);
  if (tokens.length === 0) {
    return haystack.includes(needle) ? 50 : 0;
  }
  const matched = tokens.filter((token) => haystack.includes(token)).length;
  if (matched === tokens.length) {
    return 70 + tokens.length;
  }
  if (matched > 0 && matched >= tokens.length - 1) {
    return 40 + matched;
  }
  return 0;
}

export function pickBestLookupMatches(
  query: string,
  records: { id: string; name: string }[],
): { id: string; name: string }[] {
  const scored = records
    .map((record) => ({
      record,
      score: scoreLookupNameMatch(query, record.name),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    return [];
  }

  const bestScore = scored[0]!.score;
  return scored.filter((item) => item.score >= bestScore - 5).map((item) => item.record);
}
