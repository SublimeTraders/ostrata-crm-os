import { isEventScheduleIntent } from "@/lib/ai/pilot-event-schedule-intent";
import { isGoogleCalendarScheduleMutationIntent } from "@/lib/integrations/google/pilot/server";
import { isLiveViewIntent } from "@/lib/live-views/live-view-intent";
import {
  isRecordUpdateIntent,
  listSchemaMentions,
} from "@/lib/ai/pilot-update-intent";

export { listSchemaMentions } from "@/lib/ai/pilot-update-intent";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export type PilotCrudOperation = "create" | "update" | "delete";

function normalizeIntentText(text: string): string {
  return text
    .trim()
    .replace(/[.!?]+$/g, "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/\b(now|please|thanks|thank you)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

const CREATE_VERB_RE =
  /\b(create|add|insert|make|cree|creer|ajouter|ajoute)\b/;
const NEW_RECORD_RE = /\b(new|nouveau|nouvelle|nouvel|nouveaux|nouvelles)\b/;
const RECORD_TYPE_RE =
  /\b(record|contact|deal|company|project|task|visit|object|lead|account|opportunity|societe|affaire|meet|meeting|reunion|rendez[- ]?vous|rdv|evenement|event)\b/;

function isAnalyticsCreatePhrase(normalized: string): boolean {
  return isLiveViewIntent(normalized);
}

const NOTE_BODY_FIELD_KEYS = [
  "description",
  "notes",
  "note",
  "comment",
  "comments",
  "memo",
] as const;

const NOTE_WRITE_PRONOUNS = String.raw`(?:moi\s+|me\s+|m['’]\s+|nous\s+|please\s+)*`;
const NOTE_WRITE_ARTICLE = String.raw`(?:a\s+|une\s+|the\s+|la\s+|this\s+|ca\s+|cela\s+)?`;

/**
 * User wants a timeline note on an existing record — not a schema field
 * (especially not Contacts.description).
 */
export function isRecordNoteWriteIntent(text: string): boolean {
  const n = normalizeIntentText(text).toLowerCase();
  if (!n) return false;

  if (
    /\b(read|lire|show|montre|list|liste|affich)\b.{0,48}\bnotes?\b/.test(n) &&
    !/\b(add|ajoute|mets|mettre|put|create|cree|prend)\b/.test(n)
  ) {
    return false;
  }

  return (
    /\bdans\s+(?:une\s+|la\s+)?notes?\b/.test(n) ||
    /\b(?:in|into|as)\s+(?:a\s+|the\s+)?notes?\b/.test(n) ||
    new RegExp(
      String.raw`\b(?:add|create|write|ajoute[rz]?|cree[rz]?|redige[rz]?)\s+${NOTE_WRITE_PRONOUNS}${NOTE_WRITE_ARTICLE}notes?\b`,
    ).test(n) ||
    /\b(?:une|a|the|la)\s+notes?\s+(?:sur|pour|on|for|about)\b/.test(n) ||
    /\bnote\s+this\s+down\b/.test(n) ||
    /\bajoute(?:r|z)?\s+(?:ca|cela|this)\s+(?:en|dans(?:\s+une)?)\s+notes?\b/.test(n) ||
    /\b(?:take|prend[sre]?)\s+(?:des\s+|some\s+|meeting\s+|gemini\s+)?notes?\b/.test(n) ||
    /\bmets(?:\s+\w+){0,8}\s+dans\s+(?:une\s+|la\s+)?notes?\b/.test(n) ||
    /\bput(?:\s+\w+){0,10}\s+(?:in(?:to)?|on)\s+(?:a\s+|the\s+)?notes?\b/.test(n) ||
    /\bsave\s+(?:this|it|them|that)\s+(?:as|in|to)\s+(?:a\s+)?notes?\b/.test(n) ||
    /\benregistre(?:r|z)?\s+(?:ca|cela|les?)\s+(?:dans|comme)\s+(?:une\s+)?notes?\b/.test(n)
  );
}

/**
 * Note body must be synthesized from sent/received mail — not copied from the
 * user request into Description or a placeholder create_note body.
 */
export function isNoteFromEmailExchangesIntent(text: string): boolean {
  if (!isRecordNoteWriteIntent(text)) return false;
  const n = normalizeIntentText(text).toLowerCase();
  const hasMail =
    /\b(e-?mails?|mails?|gmail|inbox|courriels?|messagerie)\b/.test(n);
  const wantsRecap =
    /\b(resume|summar|recap|synthese|historique|echanges?|exchanges?|correspondance)/.test(
      n,
    );
  return hasMail && wantsRecap;
}

const NOTE_TARGET_TRAILER =
  /\s+(?:avec|with|summar(?:y|ise|ize)|r[ée]sum[ée]|resume|et|and)\b[\s\S]*$/i;

/**
 * Person/company named as the note target ("note sur Julien Pierrat").
 */
export function extractNoteTargetName(text: string): string | null {
  const n = text.trim();
  if (!n) return null;

  const patterns = [
    /\b(?:une|a|the|la)\s+notes?\s+(?:sur|pour|on|for|about)\s+(.+)$/i,
    /\bnotes?\s+(?:sur|pour|on|for|about)\s+(.+)$/i,
    /\b(?:e-?mails?|mails?|gmail)\s+(?:with|from|to|avec)\s+(.+)$/i,
  ];
  for (const pattern of patterns) {
    const match = n.match(pattern);
    const raw = match?.[1]?.trim();
    if (!raw) continue;
    const cut = raw.replace(NOTE_TARGET_TRAILER, "").trim();
    const tokens = cut.split(/\s+/).filter(Boolean).slice(0, 4);
    if (tokens.length === 0) continue;
    const name = tokens.join(" ").replace(/[.,;:]+$/g, "").trim();
    if (name.length >= 2) return name;
  }
  return null;
}

export function extractNoteBodyFromFields(
  fields: Record<string, string> | undefined,
): string | null {
  if (!fields) return null;
  const entries = Object.entries(fields);
  for (const key of NOTE_BODY_FIELD_KEYS) {
    const hit = entries.find(([fieldKey, value]) => {
      return fieldKey.trim().toLowerCase() === key && value.trim().length > 0;
    });
    if (hit) {
      return hit[1].trim();
    }
  }
  return null;
}

/** Plain-language create (add / new record), excluding updates and analytics. */
export function isRecordCreateIntent(
  text: string,
  schemas: CustomObjectSchemaListItem[] = [],
): boolean {
  const normalized = normalizeIntentText(text).toLowerCase();
  if (!normalized || isAnalyticsCreatePhrase(normalized)) {
    return false;
  }
  if (isRecordUpdateIntent(text)) {
    return false;
  }
  if (/\b(delete|remove|erase|destroy)\b/.test(normalized)) {
    return false;
  }

  const mentions = schemas.length > 0 ? listSchemaMentions(text, schemas) : [];

  if (CREATE_VERB_RE.test(normalized)) {
    if (NEW_RECORD_RE.test(normalized)) {
      return true;
    }
    if (RECORD_TYPE_RE.test(normalized)) {
      return true;
    }
    if (mentions.length >= 1) {
      return true;
    }
  }

  if (NEW_RECORD_RE.test(normalized) && mentions.length >= 1) {
    return true;
  }

  return false;
}

export function isRecordDeleteIntent(text: string): boolean {
  const normalized = normalizeIntentText(text).toLowerCase();
  if (!normalized || isAnalyticsCreatePhrase(normalized)) {
    return false;
  }
  if (isGoogleCalendarScheduleMutationIntent(text)) {
    return false;
  }
  if (isRecordCreateIntent(text)) {
    return false;
  }
  return /\b(delete|remove|erase|destroy)\b/.test(normalized);
}

export function detectPilotCrudOperation(
  text: string,
  schemas: CustomObjectSchemaListItem[] = [],
): PilotCrudOperation | null {
  if (isEventScheduleIntent(text)) {
    return "create";
  }
  if (isRecordDeleteIntent(text)) {
    return "delete";
  }
  if (isRecordNoteWriteIntent(text)) {
    return "update";
  }
  if (isRecordUpdateIntent(text)) {
    return "update";
  }
  if (isRecordCreateIntent(text, schemas)) {
    return "create";
  }
  return null;
}

export function isWriteIntent(
  text: string,
  schemas: CustomObjectSchemaListItem[] = [],
): boolean {
  return detectPilotCrudOperation(text, schemas) !== null;
}
