import {
  stripIncidentalListModifiers,
  stripListSearchVerbPrefix,
} from "@/lib/operations/pilot-list-browse-intent";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

/** "show contacts for Kellogg's USA" → child Contacts, anchor name on parent Companies. */
export type RelatedRecordsForNameIntent = {
  anchorName: string;
  childSchema: CustomObjectSchemaListItem;
  /** Parent object types that hold the anchor name (e.g. Companies). */
  parentSchemas: CustomObjectSchemaListItem[];
};

function stripSearchCommandPrefix(message: string): string {
  return stripListSearchVerbPrefix(message);
}

function stripSummarizePrefix(message: string): string {
  return message
    .trim()
    .replace(
      /^(?:please\s+)?(?:(?:give\s+(?:me\s+)?)?(?:a\s+)?summary\s+of|summarize|summarise)\s+(?:the\s+)?/i,
      "",
    )
    .replace(/[?.!]+$/, "")
    .trim();
}

/**
 * User wants prose about records, not only a list UI.
 * Accent-stripped so "résumé" / "resumé" / "resume" and JS `\b` (ASCII-only)
 * still match — trailing `\b` after `é` never fires in JS regex.
 */
export function isSummarizeRelatedRecordsIntent(message: string): boolean {
  const t = stripDiacritics(message.trim());
  return /\b(?:summarize|summarise|(?:give\s+(?:me\s+)?)?(?:a\s+)?summary\s+of|resume[rz]?|fais[- ]?moi\s+(?:un\s+)?resume)\b/i.test(
    t,
  );
}

/**
 * Explicit create of a Companies record (FR/EN). Wins over dossier phrasing so
 * names like "Tout Sur Le Bateau" are not treated as "tout sur …" briefings.
 * Matched on accent-stripped text so "crée" / "société" still hit (\b is ASCII-only).
 */
const EXPLICIT_COMPANY_CREATE_CORE =
  /\b(?:create|add|cree|creer|ajoute(?:r|z)?|ajouter)\b(?:\s+(?:moi|me|nous|please|stp))?(?:\s+(?:une?|la|le|les|the|a|an|new|nouvelle?|nouvel)|(?:\s+l['']))?\s*(?:compan(?:y|ies)|societes?|entreprises?)\b/i;

function stripDiacritics(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "");
}

/**
 * Map each original character to its accent-stripped form so we can run ASCII
 * `\b` regexes, then slice the original string for the company name.
 */
function buildAccentMap(raw: string): {
  normalized: string;
  /** For each index in `normalized`, the end index in `raw` (exclusive). */
  normEndToRawEnd: number[];
} {
  const normEndToRawEnd: number[] = [];
  let normalized = "";
  for (let i = 0; i < raw.length; ) {
    const cp = raw.codePointAt(i)!;
    const ch = String.fromCodePoint(cp);
    const step = ch.length;
    const base = stripDiacritics(ch);
    if (base.length > 0) {
      normalized += base;
      for (let b = 0; b < base.length; b += 1) {
        normEndToRawEnd.push(i + step);
      }
    }
    i += step;
  }
  return { normalized, normEndToRawEnd };
}

export function isExplicitCompanyCreateRequest(message: string): boolean {
  const t = stripDiacritics(message.trim());
  if (!t) return false;
  return EXPLICIT_COMPANY_CREATE_CORE.test(t);
}

/**
 * Deterministic company display name after an explicit create phrase.
 * Returns null when the create intent is clear but no name follows the noun
 * (e.g. "crée une société" alone) — callers may fall through to LLM extract.
 */
export function parseExplicitCompanyCreateName(message: string): string | null {
  const raw = message.trim();
  if (!raw || !isExplicitCompanyCreateRequest(raw)) return null;

  const { normalized, normEndToRawEnd } = buildAccentMap(raw);
  const match = EXPLICIT_COMPANY_CREATE_CORE.exec(normalized);
  if (!match) return null;

  const normEnd = match.index + match[0].length;
  const rawEnd = normEndToRawEnd[normEnd - 1] ?? raw.length;
  let name = raw.slice(rawEnd).trim();
  name = name.replace(/[?.!]+$/g, "").trim();
  name = name
    .replace(/^(?:named|called|appelée|appelee|nommée|nommee)\s+/i, "")
    .trim();
  if (!name) return null;
  // Guard against "crée … société" false-positives that leave a view/UI tail.
  if (/^(?:view|vue|dashboard|kanban)\b/i.test(name)) return null;
  return name;
}

/**
 * Account dossier: company/account + related records (not a bare object list).
 * EN + FR phrasings — keep general; do not special-case company names.
 * Explicit company-create always wins (create verb + company noun).
 */
export function isAccountDossierRequest(message: string): boolean {
  const t = message.trim();
  if (!t) return false;
  if (isExplicitCompanyCreateRequest(t)) return false;
  if (isSummarizeRelatedRecordsIntent(t)) return true;
  return (
    /\btell\s+me\s+(?:everything|all)\b/i.test(t) ||
    /\beverything\s+(?:we\s+)?know\s+about\b/i.test(t) ||
    /\bwhat\s+(?:do\s+we\s+)?know\s+about\b/i.test(t) ||
    /\b(?:give\s+(?:me\s+)?)?(?:the\s+)?full\s+(?:picture|overview)\s+(?:of|on|for)\b/i.test(t) ||
    /\b(?:give\s+(?:me\s+)?)?(?:everything|all(?:\s+the)?\s+(?:info|information|data|records))\s+(?:we\s+have\s+)?(?:for|about|on)\b/i.test(
      t,
    ) ||
    /\beverything\s+we\s+have\s+(?:for|about|on)\b/i.test(t) ||
    /\btout\s+ce\s+qu['']on\s+a\s+(?:pour|sur)\b/i.test(t) ||
    /\b(?:donne[- ]?moi|donnez[- ]?moi)\s+tout\b/i.test(t) ||
    /\btout\s+(?:ce\s+que\s+(?:tu|vous)\s+(?:sais|savez|as|avez)\s+)?(?:sur|pour)\b/i.test(t) ||
    /\bdis[- ]?moi\s+tout\s+(?:sur|pour)\b/i.test(t) ||
    /\bmontre[- ]?(?:moi|nous)\s+tout\b/i.test(t) ||
    /\bmontrez[- ]?(?:moi|nous)\s+tout\b/i.test(t) ||
    /\bshow(?:\s+me)?\s+(?:everything|all)\s+(?:about|on|for|we\s+have)\b/i.test(t)
  );
}

const ACCOUNT_DOSSIER_ANCHOR_PATTERNS: RegExp[] = [
  /^(?:please\s+)?(?:summarize|summarise|tell\s+me)\s+(?:everything\s+)?(?:we\s+)?(?:know\s+)?about\s+(?:the\s+)?(.+)$/i,
  /^(?:please\s+)?(?:what\s+(?:do\s+we\s+)?know\s+about|give\s+me\s+(?:the\s+)?(?:full\s+)?(?:picture|overview)\s+(?:of|on|for))\s+(?:the\s+)?(.+)$/i,
  /^(?:please\s+)?(?:summarize|summarise)\s+(?:everything\s+)?(?:related\s+to\s+|about\s+)?(?:the\s+)?(.+)$/i,
  /^(?:please\s+)?(?:give\s+(?:me\s+)?)?(?:everything|all(?:\s+the)?\s+(?:info|information|data|records))\s+(?:we\s+have\s+)?(?:for|about|on)\s+(?:the\s+)?(.+)$/i,
  /^(?:please\s+)?everything\s+we\s+have\s+(?:for|about|on)\s+(?:the\s+)?(.+)$/i,
  // Accent-flexible: résumé / resumé / resume; avoid trailing `\b` after é (JS ASCII \b).
  /^(?:please\s+)?(?:r[ée]sume[rz]?|fais[- ]?moi\s+(?:un\s+)?r[ée]sum[ée])\s+(?:de\s+|sur\s+|pour\s+)?(?:tout\s+(?:ce\s+qu['']on\s+a\s+)?(?:sur\s+|pour\s+)?)?(?:la\s+|le\s+|l[''])?(.+)$/i,
  /^(?:please\s+)?(?:donne[- ]?moi|donnez[- ]?moi|dis[- ]?moi)\s+tout\s+(?:ce\s+qu['']on\s+a\s+)?(?:pour|sur)\s+(?:la\s+|le\s+|l[''])?(.+)$/i,
  /^(?:please\s+)?(?:montre[- ]?(?:moi|nous)|montrez[- ]?(?:moi|nous))\s+(?:tout|tout\s+ce\s+qu['']on\s+a)\s+(?:sur|pour)\s+(?:la\s+|le\s+|l[''])?(.+)$/i,
  /^(?:please\s+)?show(?:\s+me)?\s+(?:everything|all(?:\s+the)?\s+(?:info|information|data)?)\s+(?:about|on|for)\s+(?:the\s+)?(.+)$/i,
  /^(?:please\s+)?tout\s+ce\s+qu['']on\s+a\s+(?:pour|sur)\s+(?:la\s+|le\s+|l[''])?(.+)$/i,
  /^(?:please\s+)?tout\s+(?:sur|pour)\s+(?:la\s+|le\s+|l[''])?(.+)$/i,
];

function isPlausibleAnchorName(
  phrase: string,
  schemas: CustomObjectSchemaListItem[],
): boolean {
  const trimmed = phrase.trim();
  if (!trimmed || trimmed.split(/\s+/).length > 8) {
    return false;
  }
  if (resolveSchemaFromHint(trimmed, schemas)) {
    return false;
  }
  return true;
}

/** Anchor name for workspace-wide "everything about TechNova" dossier searches. */
export function parseAccountDossierAnchorName(
  message: string,
  schemas: CustomObjectSchemaListItem[],
): string | null {
  if (schemas.length === 0) return null;
  if (parseRelatedRecordsForNameIntent(message, schemas)) {
    return null;
  }

  const trimmed = message.trim();
  if (!trimmed) return null;

  for (const pattern of ACCOUNT_DOSSIER_ANCHOR_PATTERNS) {
    const match = trimmed.match(pattern);
    const phrase = match?.[1]?.trim();
    if (phrase && isPlausibleAnchorName(phrase, schemas)) {
      return phrase;
    }
  }

  return null;
}

function normalizeIntentMessage(message: string): string {
  return stripSummarizePrefix(stripSearchCommandPrefix(message));
}

function resolveSchemaFromHint(
  hint: string,
  schemas: CustomObjectSchemaListItem[],
): CustomObjectSchemaListItem | null {
  const cleaned = stripIncidentalListModifiers(hint.trim());
  if (!cleaned) return null;
  const resolved = resolveObjectSchema(schemas, cleaned);
  return "error" in resolved ? null : resolved.schema;
}

/** Parent schemas linked from child via lookup fields (e.g. Contacts.company → Companies). */
export function inferParentSchemasForChild(
  childSchema: CustomObjectSchemaListItem,
  schemas: CustomObjectSchemaListItem[],
): CustomObjectSchemaListItem[] {
  const parentIds = new Set<string>();
  for (const field of childSchema.fields) {
    if (field.type === "lookup" && field.lookup?.targetSchemaId) {
      parentIds.add(field.lookup.targetSchemaId);
    }
  }
  return schemas.filter((schema) => parentIds.has(schema.id));
}

export function getChildLookupFieldsToParent(
  childSchema: CustomObjectSchemaListItem,
  parentSchema: CustomObjectSchemaListItem,
): SchemaFieldDefinition[] {
  return childSchema.fields.filter(
    (field) =>
      field.type === "lookup" &&
      field.lookup?.targetSchemaId === parentSchema.id,
  );
}

/**
 * "all contacts for kellogs usa", "related contacts for acme", "deals of geox".
 */
export function parseRelatedRecordsForNameIntent(
  message: string,
  schemas: CustomObjectSchemaListItem[],
): RelatedRecordsForNameIntent | null {
  if (schemas.length === 0) return null;

  const text = normalizeIntentMessage(message);
  if (!text) return null;

  const patterns = [
    /^(?:all\s+)?(?:related\s+)?(.+?)\s+for\s+(?:the\s+)?(.+)$/i,
    /^(?:all\s+)?(?:related\s+)?(.+?)\s+of\s+(?:the\s+)?(.+)$/i,
    /^(?:related\s+)?(.+?)\s+(?:linked\s+to|belonging\s+to|under)\s+(?:the\s+)?(.+)$/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    const childHint = match?.[1]?.trim();
    const anchorName = match?.[2]?.trim();
    if (!childHint || !anchorName) continue;

    const childSchema = resolveSchemaFromHint(childHint, schemas);
    if (!childSchema) continue;

    const parentSchemas = inferParentSchemasForChild(childSchema, schemas);
    if (parentSchemas.length === 0) continue;

    if (anchorName.split(/\s+/).length > 8) continue;

    return {
      anchorName,
      childSchema,
      parentSchemas,
    };
  }

  return null;
}

/**
 * "infos pour Julien", "do I have info on Acme" → anchor name only.
 * Used so search never lists an entire object when the user named a person/account.
 */
export function parseNamedInfoLookupPhrase(message: string): string | null {
  const trimmed = message.trim().replace(/[?.!]+$/g, "").trim();
  if (!trimmed) return null;

  const patterns: RegExp[] = [
    /^(?:est[- ]?ce que\s+)?(?:j['']ai|tu as|vous avez|on a)\s+(?:des?\s+)?(?:infos?|informations?|de\s+l['']info|des\s+données|quelque\s+chose)\s+(?:pour|sur|de|concernant)\s+(.+)$/i,
    /^(?:ai[- ]?je|as[- ]?tu|avez[- ]?vous)\s+(?:des?\s+)?(?:infos?|informations?|de\s+l['']info)\s+(?:pour|sur|de|concernant)\s+(.+)$/i,
    /^(?:des?\s+)?(?:infos?|informations?)\s+(?:pour|sur|de|concernant)\s+(.+)$/i,
    /^(?:tu\s+as|vous\s+avez|on\s+a)\s+(?:des?\s+)?(?:nouvelles|données|quelque\s+chose)\s+(?:de|sur|pour|concernant)\s+(.+)$/i,
    /^(?:tu\s+connais|connais[- ]tu|vous\s+connaissez)\s+(.+)$/i,
    /^(?:do\s+(?:i|we)\s+have\s+)?(?:any\s+)?(?:info|infos|information|data|anything)\s+(?:for|on|about)\s+(.+)$/i,
    /^(?:have\s+(?:i|we)\s+(?:got\s+)?)(?:any\s+)?(?:info|infos|information)\s+(?:for|on|about)\s+(.+)$/i,
    /^(?:what\s+(?:do\s+(?:i|we)\s+)?(?:have|know)\s+(?:for|on|about))\s+(.+)$/i,
    /^(?:anything|any\s+data)\s+(?:for|on|about)\s+(.+)$/i,
  ];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    const phrase = match?.[1]?.trim();
    if (!phrase) continue;
    if (phrase.split(/\s+/).length > 6) continue;
    if (/^(?:les?\s+)?(?:contacts?|soci[eé]t[eé]s?|companies|deals?|affaires?)$/i.test(phrase)) {
      continue;
    }
    return phrase;
  }

  return null;
}

/**
 * Bare name search: `/find Andrei`, `find Andrei`, or a lone phrase that is not an object type.
 * Used by slash `/find` and workspace-wide record search.
 */
export function parseBareNameSearchPhrase(
  message: string,
  schemas: CustomObjectSchemaListItem[],
): string | null {
  if (schemas.length === 0) return null;

  let text = message.trim();
  if (!text) return null;

  text = text
    .replace(
      /^(?:please\s+)?(?:find|search|chercher|trouver)\s+(?:me\s+)?(?:for\s+)?/i,
      "",
    )
    .replace(/[?.!]+$/, "")
    .trim();

  if (!text || text.includes(":")) return null;
  if (text.split(/\s+/).length > 6) return null;
  if (resolveSchemaFromHint(text, schemas)) return null;
  if (!isPlausibleAnchorName(text, schemas)) return null;

  return text;
}

/** "find all geox", "find everything geox" — not "all contacts for geox". */
export function parseGlobalNameSearchPhrase(
  message: string,
  schemas?: CustomObjectSchemaListItem[],
): string | null {
  if (schemas && parseRelatedRecordsForNameIntent(message, schemas)) {
    return null;
  }

  const trimmed = message.trim();
  if (!trimmed) return null;

  const patterns = [
    /^(?:please\s+)?(?:find|search|show|get|list)\s+(?:me\s+)?(?:all|everything)\s+(?:related\s+to\s+|about\s+)?(?!(?:related\s+)?\w+\s+for\s)(.+)$/i,
    /^(?:find|search)\s+(?:all|everything)\s+(?:related\s+to\s+|about\s+)?(.+)$/i,
    /^(?:everything|all)\s+(?:about|related\s+to)?\s*(.+)$/i,
  ];

  for (const pattern of patterns) {
    const match = trimmed.match(pattern);
    let phrase = match?.[1]?.trim();
    if (!phrase || phrase.split(/\s+/).length > 6) continue;

    if (schemas) {
      const related = phrase.match(/^(.+?)\s+for\s+(.+)$/i);
      if (related?.[1] && resolveSchemaFromHint(related[1], schemas)) {
        continue;
      }
    }

    phrase = stripObjectTypeNoiseFromAnchorPhrase(phrase);
    if (phrase && isPlausibleAnchorName(phrase, schemas ?? [])) {
      return phrase;
    }
  }

  const dossierAnchor = parseAccountDossierAnchorName(trimmed, schemas ?? []);
  if (dossierAnchor) {
    return dossierAnchor;
  }

  return null;
}

export function isGlobalExpandRelatedSearchIntent(
  message: string,
  schemas?: CustomObjectSchemaListItem[],
): boolean {
  return parseGlobalNameSearchPhrase(message, schemas) != null;
}

/** Remove leading child-object words mistakenly captured as part of a name. */
function stripObjectTypeNoiseFromAnchorPhrase(phrase: string): string {
  return phrase
    .replace(/^(?:related\s+)?(?:contacts?|deals?|companies|accounts|quotes?|tasks?|products?)\s+for\s+/i, "")
    .trim();
}

/** Strip object-type words so "company geox" → "geox" when searching Companies. */
export function stripObjectTypeWordsFromNamePhrase(
  phrase: string,
  schemaName: string,
): string {
  let text = phrase.trim();
  if (!text) return text;

  if (schemaName === "Companies") {
    text = text
      .replace(/^(?:the\s+)?compan(?:y|ies)\s+/i, "")
      .replace(/\s+compan(?:y|ies)\s*$/i, "")
      .trim();
  }

  return text;
}

function userMessageMentionsField(
  userMessage: string | undefined,
  field: SchemaFieldDefinition,
): boolean {
  if (!userMessage?.trim()) return false;
  const msg = userMessage.toLowerCase();
  const label = field.name.toLowerCase();
  const api = field.apiName.toLowerCase().replace(/_/g, " ");
  if (msg.includes(label) || msg.includes(api)) {
    return true;
  }
  if (field.apiName === "parent_company") {
    return /\bparent\s+compan/i.test(userMessage);
  }
  return false;
}

/**
 * Lookup field_filters from the model often mean "find by record name" (e.g. parent_company: geox).
 * Only keep lookup filters when the user explicitly named that field.
 */
export function lookupFilterShouldBecomeNameSearch(
  schema: CustomObjectSchemaListItem,
  field: SchemaFieldDefinition,
  userMessage?: string,
): boolean {
  if (field.type !== "lookup") {
    return false;
  }

  if (schema.name === "Companies" && field.apiName === "parent_company") {
    return !userMessageMentionsField(userMessage, field);
  }

  return !userMessageMentionsField(userMessage, field);
}
