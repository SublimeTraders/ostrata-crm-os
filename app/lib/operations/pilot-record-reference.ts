import {
  resolveThreadRecordContext,
  type ThreadRecordContext,
} from "@/lib/operations/pilot-record-followup";
import type { PilotChatThread } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export type ThreadRecordReference = {
  recordId: string;
  recordName: string;
  objectName: string;
  schemaId: string;
  listIndex: number;
};

import { isThreadMeetingReferenceIntent } from "@/lib/operations/resolve-thread-event-context";

/** User refers to a row from the previous record list ("the first one", "second company"). */
export function isRecordListReferenceIntent(message: string): boolean {
  const t = message.trim().toLowerCase();
  if (!t) {
    return false;
  }

  if (isThreadMeetingReferenceIntent(message)) {
    return true;
  }

  if (/\b(?:that|this)\s+one\b/.test(t)) {
    return true;
  }

  if (/\bfirst\s+(?:in\s+)?(?:the\s+)?list\b/.test(t)) {
    return true;
  }

  if (
    /\b(?:the\s+)?(?:first|second|third|fourth|fifth|last|\d+(?:st|nd|rd|th))\b/.test(t) &&
    /\b(?:one|record|company|companies|contact|contacts|deal|deals|item|in\s+the\s+list)\b/.test(
      t,
    )
  ) {
    return true;
  }

  return /\b(?:the\s+)?first\b/.test(t) && /\b(?:one|company|record)\b/.test(t);
}

function parseOrdinalIndex(text: string, listLength: number): number {
  if (listLength <= 0) {
    return 0;
  }

  const t = text.toLowerCase();

  if (/\blast\b/.test(t)) {
    return listLength - 1;
  }
  if (/\b(?:the\s+)?first\b|\b1st\b/.test(t)) {
    return 0;
  }
  if (/\bsecond\b|\b2nd\b/.test(t)) {
    return Math.min(1, listLength - 1);
  }
  if (/\bthird\b|\b3rd\b/.test(t)) {
    return Math.min(2, listLength - 1);
  }
  if (/\bfourth\b|\b4th\b/.test(t)) {
    return Math.min(3, listLength - 1);
  }
  if (/\bfifth\b|\b5th\b/.test(t)) {
    return Math.min(4, listLength - 1);
  }

  const numMatch = t.match(
    /\b(\d+)\s*(?:st|nd|rd|th)?\s*(?:one|record|company|contact|deal)?/,
  );
  if (numMatch) {
    const n = Number.parseInt(numMatch[1]!, 10);
    if (n >= 1) {
      return Math.min(n - 1, listLength - 1);
    }
  }

  if (/\b(?:that|this)\s+one\b/.test(t)) {
    return listLength === 1 ? 0 : 0;
  }

  return 0;
}

function pickRecordFromContext(
  userText: string,
  ctx: ThreadRecordContext,
): ThreadRecordReference | null {
  if (ctx.records.length === 0) {
    return null;
  }

  const listIndex = parseOrdinalIndex(userText, ctx.records.length);
  const record = ctx.records[listIndex];
  if (!record) {
    return null;
  }

  return {
    recordId: record.id,
    recordName: record.name,
    objectName: ctx.objectName,
    schemaId: record.schemaId || ctx.schema.id,
    listIndex,
  };
}

/** Map "the first one" (etc.) to a concrete record from the last list in the thread. */
export function resolveRecordReferenceFromThread(
  userText: string,
  thread: Pick<PilotChatThread, "messages">,
  schemas: CustomObjectSchemaListItem[],
): ThreadRecordReference | null {
  if (!isRecordListReferenceIntent(userText)) {
    return null;
  }

  const ctx = resolveThreadRecordContext(thread, schemas);
  if (!ctx) {
    return null;
  }

  return pickRecordFromContext(userText, ctx);
}

export function formatThreadRecordListForCrud(
  thread: Pick<PilotChatThread, "messages">,
  schemas: CustomObjectSchemaListItem[],
): string {
  const ctx = resolveThreadRecordContext(thread, schemas);
  if (!ctx || ctx.records.length === 0) {
    return "";
  }

  const lines = ctx.records.slice(0, 10).map((record, index) => {
    return `${index + 1}. **${record.name}** (id=${record.id})`;
  });

  const more =
    ctx.records.length > 10 ? `\n(+${ctx.records.length - 10} more)` : "";

  return [
    `Previous **${ctx.objectName}** list shown to the user:`,
    ...lines,
    more,
    "For ordinals (first, second, last), use the matching line above as record_name.",
  ]
    .filter(Boolean)
    .join("\n");
}
