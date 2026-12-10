import { isWriteIntent } from "@/lib/ai/pilot-crud-intent";
import { isLiveViewIntent } from "@/lib/live-views/live-view-intent";
import {
  extractObjectHintFromCountQuestion,
  isListAllOrCountIntent,
} from "@/lib/operations/pilot-count-intent";
import { objectLabelVariants as labelVariants } from "@/lib/operations/object-name-variants";
import { parseMessageForObjectSearch } from "@/lib/operations/pilot-query-intent";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import type { PilotChatThread } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { FILTERED_LIST_SIGNAL } from "@/lib/live-views/live-view-intent";

const INCIDENTAL_LIST_MODIFIERS = new Set([
  "available",
  "all",
  "open",
  "active",
  "current",
  "existing",
  "any",
  "every",
  "my",
  "our",
  "the",
  "mes",
  "mon",
  "ma",
  "nos",
  "notre",
  "vos",
  "votre",
  "tes",
  "ton",
  "ta",
  "leur",
  "leurs",
  "moi",
  "des",
  "du",
]);

const LIST_SEARCH_VERB_PREFIX =
  /^(?:please\s+)?(?:list|show|get|find|search|display|see|trouve(?:r)?|cherche(?:r)?|montre(?:r)?|affiche(?:r)?|liste(?:r)?|voir)[\s-]+(?:me\s+|moi\s+|my\s+|mes?\s+|mon\s+|ma\s+|nos?\s+|notre\s+|vos?\s+|votre\s+)?(?:all\s+|tous?\s+(?:les?\s+)?|les?\s+|des?\s+|du\s+)?(?:the\s+)?/i;

/** Strip list/find verbs and EN/FR possessives ("liste mes", "list my"). */
export function stripListSearchVerbPrefix(message: string): string {
  return message
    .trim()
    .replace(LIST_SEARCH_VERB_PREFIX, "")
    .replace(/[?.!]+$/, "")
    .replace(/^the\s+/i, "")
    .trim();
}

/** Words like "available" in "list available deals" — not record filters. */
export function stripIncidentalListModifiers(text: string): string {
  return text
    .split(/\s+/)
    .filter((word) => !INCIDENTAL_LIST_MODIFIERS.has(word.toLowerCase()))
    .join(" ")
    .trim();
}

export function isIncidentalFilterText(filterText: string): boolean {
  return stripIncidentalListModifiers(filterText).length === 0;
}

export function isListBrowseIntent(message: string): boolean {
  const t = message.trim().toLowerCase();
  if (!t || isLiveViewIntent(message)) {
    return false;
  }
  // Count ("how many" / "combien") is handled by tryDirectCountTurn — not list.
  return (
    /^(?:please\s+)?(?:list|show|get|find|search|display|see|liste(?:r)?|montre(?:r)?|trouve(?:r)?|cherche(?:r)?|affiche(?:r)?|voir)\b/i.test(
      t,
    ) || isFollowUpListIntent(message)
  );
}

/** "list them", "list them now", "show those again", etc. */
export function isFollowUpListIntent(message: string): boolean {
  const t = message.trim().toLowerCase();
  return (
    /^(?:please\s+)?(?:(?:list|show)(?:\s+me)?|display|see)\s+(?:them|those|these|it)(?:\s+(?:all|now|again|please))*\s*[?.!]*$/i.test(
      t,
    ) ||
    /^(?:list|show)\s+(?:all\s+)?(?:of\s+)?(?:them|those|these)(?:\s+(?:now|again|please))*\s*[?.!]*$/i.test(
      t,
    ) ||
    /^(?:them|those|these)(?:\s+(?:now|again|please))*\s*[?.!]*$/i.test(t) ||
    /^(?:montre(?:[- ]les)?|liste[- ]les|affiche[- ]les|montre[- ]moi[- ]les)(?:\s+(?:tous|maintenant|encore|s['']il\s+te\s+plait))*\s*[?.!]*$/i.test(
      t,
    ) ||
    /^(?:montre|liste|affiche)\s+(?:les|ceux(?:-ci|-là)?|celles(?:-ci|-là)?)(?:\s+(?:tous|maintenant|encore))*\s*[?.!]*$/i.test(
      t,
    )
  );
}

/**
 * Filtered chat list: "contacts without email", "deals expiring this month".
 * Not a live view unless the user also used explicit view language.
 */
export function isFilteredObjectListQuery(
  message: string,
  schemas: CustomObjectSchemaListItem[],
): boolean {
  const trimmed = message.trim();
  if (!trimmed || isLiveViewIntent(trimmed)) {
    return false;
  }
  if (isWriteIntent(trimmed, schemas)) {
    return false;
  }
  if (!FILTERED_LIST_SIGNAL.test(trimmed)) {
    return false;
  }

  const lower = trimmed.toLowerCase();
  for (const schema of schemas) {
    for (const label of labelVariants(schema)) {
      if (label.length >= 3 && lower.includes(label.toLowerCase())) {
        return true;
      }
    }
  }

  return /\b(contacts?|deals?|companies|accounts?|soci[eé]t[eé]s?|affaires?|entreprises?|devis)\b/i.test(
    trimmed,
  );
}

function objectNameFromMessageScan(
  message: string,
  schemas: CustomObjectSchemaListItem[],
): string | null {
  const lower = message.toLowerCase();
  const ordered = [...schemas].sort((a, b) => b.name.length - a.name.length);

  for (const schema of ordered) {
    for (const label of labelVariants(schema)) {
      if (label.length >= 3 && lower.includes(label.toLowerCase())) {
        return schema.name;
      }
    }
  }

  return null;
}

function objectFromPriorUserMessages(
  thread: Pick<PilotChatThread, "messages">,
  schemas: CustomObjectSchemaListItem[],
): string | null {
  for (let i = thread.messages.length - 1; i >= 0; i--) {
    const message = thread.messages[i];
    if (message?.role !== "user") continue;

    const parsed = parseMessageForObjectSearch(message.content, schemas);
    if (parsed && isIncidentalFilterText(parsed.filterText)) {
      return parsed.objectName;
    }

    const fromScan = objectNameFromMessageScan(message.content, schemas);
    if (fromScan) {
      return fromScan;
    }
  }

  return null;
}

function objectFromPermissionDenial(
  thread: Pick<PilotChatThread, "messages">,
  schemas: CustomObjectSchemaListItem[],
): string | null {
  for (let i = thread.messages.length - 1; i >= 0; i--) {
    const message = thread.messages[i];
    if (message?.role !== "assistant") continue;
    if (!/permission|access denied|don't have permission|do not have permission/i.test(message.content)) {
      continue;
    }
    const fromScan = objectNameFromMessageScan(message.content, schemas);
    if (fromScan) {
      return fromScan;
    }
  }
  return null;
}

/** Resolve which object a list/browse message refers to using current schema visibility. */
export function resolveListBrowseObjectName(input: {
  message: string;
  thread: Pick<PilotChatThread, "messages">;
  schemas: CustomObjectSchemaListItem[];
}): string | null {
  const { message, thread, schemas } = input;
  const trimmed = message.trim();
  if (!trimmed) {
    return null;
  }

  const parsed = parseMessageForObjectSearch(trimmed, schemas);
  if (parsed) {
    return parsed.objectName;
  }

  if (isListAllOrCountIntent(trimmed)) {
    const countObject = extractObjectHintFromCountQuestion(trimmed, schemas);
    if (countObject) {
      return countObject;
    }
  }

  if (isFollowUpListIntent(trimmed)) {
    const fromUser = objectFromPriorUserMessages(thread, schemas);
    if (fromUser) {
      return fromUser;
    }
    const fromDenial = objectFromPermissionDenial(thread, schemas);
    if (fromDenial) {
      return fromDenial;
    }
  }

  const fromScan = objectNameFromMessageScan(trimmed, schemas);
  if (
    fromScan &&
    (isListBrowseIntent(trimmed) || isFilteredObjectListQuery(trimmed, schemas))
  ) {
    return fromScan;
  }

  const stripped = stripIncidentalListModifiers(
    stripListSearchVerbPrefix(trimmed),
  );
  if (stripped) {
    const resolved = resolveObjectSchema(schemas, stripped);
    if (!("error" in resolved)) {
      return resolved.schema.name;
    }
  }

  return null;
}
