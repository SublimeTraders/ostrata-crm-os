import type { PilotMessage } from "@/lib/operations/types";

export function recordAiAttentionKey(threadId: string, recordId: string): string {
  return `${threadId}:${recordId}`;
}

export function collectAiFieldsRefreshedMessageIds(
  messages: Pick<PilotMessage, "id" | "meta">[],
): Set<string> {
  const ids = new Set<string>();
  for (const message of messages) {
    if (message.meta?.type === "ai_fields_refreshed") {
      ids.add(message.id);
    }
  }
  return ids;
}

export function findNewSuccessfulAiFieldsRefreshed(
  messages: Pick<PilotMessage, "id" | "meta">[],
  processedMessageIds: Set<string>,
): Array<{ messageId: string; recordId: string }> {
  const updates: Array<{ messageId: string; recordId: string }> = [];

  for (const message of messages) {
    if (processedMessageIds.has(message.id)) {
      continue;
    }
    if (message.meta?.type !== "ai_fields_refreshed" || !message.meta.success) {
      continue;
    }
    updates.push({ messageId: message.id, recordId: message.meta.recordId });
  }

  return updates;
}
