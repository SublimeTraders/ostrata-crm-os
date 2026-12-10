import { formatIsoDateInZone } from "@/lib/dates/timezone";
import { resolveGoogleCalendarEventIdFromCustomData } from "@/lib/integrations/google/event-calendar-sync";
import { parseStoredDateTimeToDate } from "@/lib/operations/resolve-relative-datetime";
import { resolveThreadCalendarContext } from "@/lib/operations/pilot-calendar-followup";
import { resolveThreadRecordContext } from "@/lib/operations/pilot-record-followup";
import type { PilotChatThread, PilotRecordListEntry } from "@/lib/operations/types";
import { EVENT_START_DATETIME_FIELD, EVENTS_OBJECT_NAME } from "@/lib/workspace/events-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

export type ThreadEventTarget = {
  schema: CustomObjectSchemaListItem;
  record: PilotRecordListEntry;
  googleCalendarEventId: string | null;
  sourceDateIso: string | null;
};

const THIS_MEETING_RE =
  /\b(?:this|that|the)\s+(?:meeting|event|call|appointment)\b/i;

export function isThreadMeetingReferenceIntent(message: string): boolean {
  return THIS_MEETING_RE.test(message.trim());
}

function startIsoFromRecord(
  record: PilotRecordListEntry,
  timeZone: string,
): string | null {
  const raw = record.customData[EVENT_START_DATETIME_FIELD];
  if (typeof raw !== "string" || !raw.trim()) {
    return null;
  }
  const instant = parseStoredDateTimeToDate(raw.trim(), 9, timeZone);
  if (!instant) {
    return null;
  }
  return formatIsoDateInZone(instant, timeZone);
}

function pickEventRecord(
  records: PilotRecordListEntry[],
  userText: string,
): PilotRecordListEntry | null {
  if (records.length === 0) {
    return null;
  }
  if (records.length === 1 || isThreadMeetingReferenceIntent(userText)) {
    return records[0] ?? null;
  }
  return null;
}

/** Last Events CRM row or calendar listing the user is referring to. */
export function resolveThreadEventTarget(
  thread: Pick<PilotChatThread, "messages">,
  schemas: CustomObjectSchemaListItem[],
  userText: string,
  timeZone: string,
): ThreadEventTarget | null {
  const recordCtx = resolveThreadRecordContext(thread, schemas);
  if (recordCtx?.schema.name === EVENTS_OBJECT_NAME) {
    const record = pickEventRecord(recordCtx.records, userText);
    if (record) {
      return {
        schema: recordCtx.schema,
        record,
        googleCalendarEventId: resolveGoogleCalendarEventIdFromCustomData(record.customData),
        sourceDateIso: startIsoFromRecord(record, timeZone),
      };
    }
  }

  const calendarCtx = resolveThreadCalendarContext(thread);
  if (calendarCtx && calendarCtx.events.length > 0 && isThreadMeetingReferenceIntent(userText)) {
    const event = calendarCtx.events[0]!;
    const eventsSchema = schemas.find((schema) => schema.name === EVENTS_OBJECT_NAME);
    if (!eventsSchema) {
      return null;
    }

    const startIso = event.start.includes("T") ? event.start.slice(0, 10) : event.start;

    return {
      schema: eventsSchema,
      record: {
        id: "",
        name: event.summary,
        schemaId: eventsSchema.id,
        schemaName: eventsSchema.name,
        customData: {
          [EVENT_START_DATETIME_FIELD]: event.start,
        },
        updatedAt: null,
      },
      googleCalendarEventId: event.id,
      sourceDateIso: startIso,
    };
  }

  return null;
}
