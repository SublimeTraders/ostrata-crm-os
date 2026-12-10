import type {
  PilotCalendarListMeta,
  PilotChatThread,
  PilotMessage,
} from "@/lib/operations/types";

export function isMeetingFollowUpIntent(message: string): boolean {
  const t = message.trim().toLowerCase();
  if (!t) {
    return false;
  }

  if (
    /\b(?:move|reschedule|postpone|shift|cancel|delete)\b/.test(t) &&
    /\b(?:meeting|appointment|event|calendar)\b/.test(t)
  ) {
    return true;
  }

  if (/\b(?:the|that|this)\s+meeting\b/.test(t)) {
    return true;
  }

  if (/\b\d+\s*(?:min(?:ute)?s?|hours?)\s+(?:later|earlier|sooner)\b/.test(t)) {
    return true;
  }

  return (
    /\b(?:later|earlier|sooner)\b/.test(t) &&
    /\b(?:meeting|appointment|event)\b/.test(t)
  );
}

export function formatCalendarListContextForModel(
  meta: PilotCalendarListMeta,
): string {
  if (meta.events.length === 0) {
    return "No calendar events in the prior list.";
  }

  const lines = meta.events.map((event, index) => {
    const parts = [
      `${index + 1}. **${event.summary}**`,
      `start=${event.start}`,
      `end=${event.end}`,
      `event_id=${event.id}`,
    ];
    if (event.htmlLink) {
      parts.push(`link=${event.htmlLink}`);
    }
    return parts.join(" | ");
  });

  return ["Calendar events from the previous turn:", ...lines].join("\n");
}

function calendarMetaFromMessage(
  message: PilotMessage,
): PilotCalendarListMeta | null {
  if (message.role !== "assistant" || message.meta?.type !== "calendar_list") {
    return null;
  }
  return message.meta;
}

/** Last Google Calendar listing shown in the thread. */
export function resolveThreadCalendarContext(
  thread: Pick<PilotChatThread, "messages">,
): PilotCalendarListMeta | null {
  for (let i = thread.messages.length - 1; i >= 0; i--) {
    const message = thread.messages[i];
    if (!message) {
      continue;
    }
    const meta = calendarMetaFromMessage(message);
    if (meta) {
      return meta;
    }
  }
  return null;
}
