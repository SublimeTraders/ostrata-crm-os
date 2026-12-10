import type { SupabaseClient } from "@supabase/supabase-js";

import {
  createUserGoogleCalendarEvent,
  deleteUserGoogleCalendarEvent,
  listUserGoogleCalendarEvents,
  updateUserGoogleCalendarEvent,
  type GoogleCalendarEventSummary,
} from "@/lib/integrations/google/google-calendar-client";
import { normalizePilotRecordValuesForSave } from "@/lib/operations/normalize-pilot-record-values";
import { getResolvedMemberTimezone } from "@/lib/workspace/member-timezone";
import {
  addWallTimeDurationMs,
  getZonedDateParts,
  instantToWallTimeString,
  wallTimeToInstant,
} from "@/lib/dates/timezone";
import {
  normalizeDateTimeFieldValue,
  parseStoredDateTimeToDate,
} from "@/lib/operations/resolve-relative-datetime";
import { serializeRecordForMeta } from "@/lib/operations/record-display";
import {
  CONTACT_EMAIL_FIELD_API,
  CONTACTS_OBJECT_NAME,
} from "@/lib/workspace/contacts-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  DEFAULT_EVENT_DURATION_MS,
  EVENT_CONTACT_FIELD,
  EVENT_DESCRIPTION_FIELD,
  EVENT_END_DATETIME_FIELD,
  EVENT_GOOGLE_CALENDAR_EVENT_ID_FIELD,
  EVENT_LOCATION_FIELD,
  EVENT_MEETING_LINK_FIELD,
  EVENT_START_DATETIME_FIELD,
  EVENT_SUBJECT_FIELD,
  EVENTS_OBJECT_NAME,
} from "@/lib/workspace/events-schema";
import {
  deletePilotRecord,
  getPilotRecord,
  listPilotRecords,
  loadPilotSchemas,
  updatePilotRecord,
  type CreatePilotRecordResult,
  type EventCalendarSyncSummary,
  type PilotRecordListItem,
  type UpdatePilotRecordResult,
} from "@/lib/workspace/pilot-records";

/** Decode Google Calendar `eid` query param to API event id. */
export function parseGoogleCalendarEventIdFromUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    const eid = parsed.searchParams.get("eid");
    if (!eid) {
      return null;
    }
    const normalized = eid.replace(/-/g, "+").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
    const decoded = Buffer.from(padded, "base64").toString("utf8");
    const id = decoded.split("@")[0]?.trim();
    return id || null;
  } catch {
    return null;
  }
}

export function resolveGoogleCalendarEventIdFromCustomData(
  customData: Record<string, unknown>,
): string | null {
  const stored = customData[EVENT_GOOGLE_CALENDAR_EVENT_ID_FIELD];
  if (typeof stored === "string" && stored.trim()) {
    return stored.trim();
  }

  const meetingLink = customData[EVENT_MEETING_LINK_FIELD];
  if (typeof meetingLink === "string" && meetingLink.includes("google.com/calendar")) {
    return parseGoogleCalendarEventIdFromUrl(meetingLink);
  }

  return null;
}

/** Merge calendar sync fields into custom_data (avoids full-record update validation). */
export async function persistEventCalendarMetadata(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schemaId: string;
    recordId: string;
    meetingLink: string | null;
    googleCalendarEventId: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const eventId = input.googleCalendarEventId.trim();
  const link = input.meetingLink?.trim() || null;

  if (!eventId && !link) {
    return { ok: true };
  }

  const { data: row, error: fetchError } = await supabase
    .from("custom_records")
    .select("custom_data")
    .eq("id", input.recordId)
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schemaId)
    .maybeSingle();

  if (fetchError) {
    console.error("[event-calendar-sync] persist fetch", fetchError);
    return { ok: false, error: fetchError.message };
  }

  if (!row) {
    return { ok: false, error: "Record not found." };
  }

  const existing =
    row.custom_data && typeof row.custom_data === "object"
      ? (row.custom_data as Record<string, unknown>)
      : {};

  const custom_data: Record<string, unknown> = { ...existing };
  if (eventId) {
    custom_data[EVENT_GOOGLE_CALENDAR_EVENT_ID_FIELD] = eventId;
  }
  if (link) {
    custom_data[EVENT_MEETING_LINK_FIELD] = link;
  }

  const { error: updateError } = await supabase
    .from("custom_records")
    .update({ custom_data })
    .eq("id", input.recordId)
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schemaId);

  if (updateError) {
    console.error("[event-calendar-sync] persist update", updateError);
    return { ok: false, error: updateError.message };
  }

  return { ok: true };
}

export type SyncEventRecordToCalendarResult =
  | {
      ok: true;
      meetingLink: string | null;
      calendarHtmlLink: string | null;
      attendeeEmail: string | null;
    }
  | { ok: false; error: string; needsCalendarConnect?: boolean };

function valuesFromSavedEventRecord(
  schema: CustomObjectSchemaListItem,
  record: PilotRecordListItem,
): Record<string, string> {
  const card = serializeRecordForMeta(schema, record);
  return { ...card.customData };
}

function resolveEventWindow(
  values: Record<string, string>,
  timeZone: string,
): {
  startWall: string;
  endWall: string;
} | { error: string } {
  const startRaw = values[EVENT_START_DATETIME_FIELD]?.trim() ?? "";
  const start = parseStoredDateTimeToDate(startRaw, 9, timeZone);
  if (!start) {
    return {
      error:
        "Events require a valid start datetime (e.g. tomorrow 10:00 or 2026-06-04T10:00).",
    };
  }

  const startWall = normalizeDateTimeFieldValue(startRaw, new Date(), timeZone);
  const endRaw = values[EVENT_END_DATETIME_FIELD]?.trim() ?? "";
  let endWall = endRaw ? normalizeDateTimeFieldValue(endRaw, new Date(), timeZone) : "";

  if (!endWall) {
    endWall = addWallTimeDurationMs(startWall, DEFAULT_EVENT_DURATION_MS, timeZone);
  } else {
    const startInstant = parseStoredDateTimeToDate(startWall, 9, timeZone);
    const endInstant = parseStoredDateTimeToDate(endWall, 9, timeZone);
    if (
      !startInstant ||
      !endInstant ||
      endInstant.getTime() <= startInstant.getTime()
    ) {
      endWall = addWallTimeDurationMs(startWall, DEFAULT_EVENT_DURATION_MS, timeZone);
    }
  }

  if (!endWall) {
    return { error: "Events require a valid end datetime." };
  }

  return { startWall, endWall };
}

async function resolveContactAttendeeEmail(
  supabase: SupabaseClient,
  organizationId: string,
  schemas: CustomObjectSchemaListItem[],
  contactRecordId: string,
): Promise<string | null> {
  const contactsSchema = schemas.find((schema) => schema.name === CONTACTS_OBJECT_NAME);
  if (!contactsSchema) {
    return null;
  }

  const loaded = await getPilotRecord(supabase, {
    organizationId,
    schema: contactsSchema,
    recordId: contactRecordId,
  });

  if (!loaded.ok) {
    return null;
  }

  const raw = loaded.record.customData[CONTACT_EMAIL_FIELD_API];
  if (typeof raw !== "string") {
    return null;
  }

  const email = raw.trim();
  return email.includes("@") ? email : null;
}

function resolveMeetingLinkForRecord(
  values: Record<string, string>,
  calendarMeetLink: string | null,
  calendarHtmlLink: string | null,
): string | null {
  const userLink = values[EVENT_MEETING_LINK_FIELD]?.trim();
  if (userLink) {
    return userLink;
  }
  return calendarMeetLink ?? calendarHtmlLink ?? null;
}

/** Create or update a Google Calendar event for an Events record, then persist meeting_link. */
export async function syncEventRecordToGoogleCalendar(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    schema: CustomObjectSchemaListItem;
    recordId: string;
    recordName?: string;
    values?: Record<string, string>;
    /** @deprecated Updates always run when a calendar event id exists. */
    skipIfMeetingLinkExists?: boolean;
  },
): Promise<SyncEventRecordToCalendarResult> {
  if (input.schema.name !== EVENTS_OBJECT_NAME) {
    return { ok: false, error: "Not an Events record." };
  }

  const loaded = await getPilotRecord(supabase, {
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
  });

  if (!loaded.ok) {
    return { ok: false, error: loaded.error };
  }

  let values = valuesFromSavedEventRecord(input.schema, loaded.record);
  if (input.values) {
    values = { ...values, ...input.values };
  }

  const timeZone = await getResolvedMemberTimezone(
    supabase,
    input.organizationId,
    input.userId,
  );
  values = normalizePilotRecordValuesForSave(
    input.schema.fields,
    values,
    new Date(),
    timeZone,
  );

  const window = resolveEventWindow(values, timeZone);
  if ("error" in window) {
    return { ok: false, error: window.error };
  }

  const recordName = input.recordName?.trim() || loaded.record.name.trim() || "Event";
  const title = values[EVENT_SUBJECT_FIELD]?.trim() || recordName || "Event";
  const description = values[EVENT_DESCRIPTION_FIELD]?.trim() || undefined;
  const location = values[EVENT_LOCATION_FIELD]?.trim() || undefined;
  const userMeetingLink = values[EVENT_MEETING_LINK_FIELD]?.trim() || undefined;

  const { schemas } = await loadPilotSchemas(supabase, input.organizationId);
  const contactId = values[EVENT_CONTACT_FIELD]?.trim();
  let attendeeEmail: string | null = null;
  if (contactId) {
    attendeeEmail = await resolveContactAttendeeEmail(
      supabase,
      input.organizationId,
      schemas,
      contactId,
    );
  }

  const existingEventId = resolveGoogleCalendarEventIdFromCustomData(
    loaded.record.customData,
  );

  const calendarInput = {
    organizationId: input.organizationId,
    userId: input.userId,
    summary: title,
    startDateTime: window.startWall,
    endDateTime: window.endWall,
    timeZone,
    description,
    location,
    meetingLink: userMeetingLink,
    attendeeEmails: attendeeEmail ? [attendeeEmail] : undefined,
  };

  const calendarResult = existingEventId
    ? await updateUserGoogleCalendarEvent({
        ...calendarInput,
        eventId: existingEventId,
      })
    : await createUserGoogleCalendarEvent({
        ...calendarInput,
        addGoogleMeet: true,
      });

  if (!calendarResult.ok) {
    return {
      ok: false,
      error: calendarResult.error,
      needsCalendarConnect: calendarResult.needsConnect,
    };
  }

  const meetingLink = resolveMeetingLinkForRecord(
    values,
    calendarResult.event.meetLink,
    calendarResult.event.htmlLink,
  );
  const googleEventId = calendarResult.event.id.trim();

  if (meetingLink || googleEventId) {
    const persist = await persistEventCalendarMetadata(supabase, {
      organizationId: input.organizationId,
      schemaId: input.schema.id,
      recordId: input.recordId,
      meetingLink,
      googleCalendarEventId: googleEventId,
    });
    if (!persist.ok) {
      console.error("[event-calendar-sync] persist calendar metadata", persist.error);
    }
  }

  return {
    ok: true,
    meetingLink,
    calendarHtmlLink: calendarResult.event.htmlLink,
    attendeeEmail,
  };
}

function calendarFieldsFromSync(
  calendarSync: SyncEventRecordToCalendarResult,
): {
  eventCalendarSync?: EventCalendarSyncSummary;
  eventCalendarSyncWarning?: string;
} {
  if (calendarSync.ok) {
    return {
      eventCalendarSync: {
        meetingLink: calendarSync.meetingLink,
        calendarHtmlLink: calendarSync.calendarHtmlLink,
        attendeeEmail: calendarSync.attendeeEmail,
      },
    };
  }
  return { eventCalendarSyncWarning: calendarSync.error };
}

async function mergeRecordAfterCalendarSync(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schema: CustomObjectSchemaListItem;
    recordId: string;
  },
  calendarSync: SyncEventRecordToCalendarResult,
): Promise<{ ok: true; record: PilotRecordListItem } | { ok: false }> {
  if (!calendarSync.ok) {
    return { ok: false };
  }

  const refreshed = await getPilotRecord(supabase, {
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
  });

  if (!refreshed.ok) {
    return { ok: false };
  }

  return { ok: true, record: refreshed.record };
}

/** Runs Google Calendar sync after an Events record create (server-only callers). */
export async function applyEventCalendarSyncAfterCreate(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    schema: CustomObjectSchemaListItem;
    recordId: string;
    recordName: string;
  },
  result: CreatePilotRecordResult,
): Promise<CreatePilotRecordResult> {
  if (!result.ok || input.schema.name !== EVENTS_OBJECT_NAME) {
    return result;
  }

  const calendarSync = await syncEventRecordToGoogleCalendar(supabase, {
    organizationId: input.organizationId,
    userId: input.userId,
    schema: input.schema,
    recordId: input.recordId,
    recordName: input.recordName,
  });

  const fields = calendarFieldsFromSync(calendarSync);
  const merged = await mergeRecordAfterCalendarSync(supabase, input, calendarSync);

  if (merged.ok) {
    return {
      ok: true,
      recordId: result.recordId,
      recordName: result.recordName,
      record: merged.record,
      ...fields,
    };
  }

  if (fields.eventCalendarSyncWarning) {
    console.error("[event-calendar-sync] create", fields.eventCalendarSyncWarning);
  }

  return { ...result, ...fields };
}

/** Persist an Events (or any) record update, then sync Google Calendar when applicable. */
export async function updatePilotRecordWithEventCalendarSync(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    schema: CustomObjectSchemaListItem;
    recordId: string;
    values: Record<string, string>;
    locale?: import("@/i18n/config").AppLocale;
    webhookContext?: import("@/lib/workspace/pilot-records").PilotRecordWebhookContext;
  },
): Promise<
  UpdatePilotRecordResult & {
    eventCalendarSync?: EventCalendarSyncSummary;
    eventCalendarSyncWarning?: string;
  }
> {
  const updated = await updatePilotRecord(supabase, input);
  if (!updated.ok) {
    return updated;
  }

  return applyEventCalendarSyncAfterUpdate(
    supabase,
    {
      organizationId: input.organizationId,
      userId: input.userId,
      schema: input.schema,
      recordId: input.recordId,
    },
    updated,
  );
}

/** Sync Google Calendar after an Events record save (create confirm or edit). */
export async function applyEventCalendarSyncAfterUpdate(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    schema: CustomObjectSchemaListItem;
    recordId: string;
  },
  result: UpdatePilotRecordResult,
): Promise<
  UpdatePilotRecordResult & {
    eventCalendarSync?: EventCalendarSyncSummary;
    eventCalendarSyncWarning?: string;
  }
> {
  if (!result.ok || input.schema.name !== EVENTS_OBJECT_NAME) {
    return result;
  }

  const calendarSync = await syncEventRecordToGoogleCalendar(supabase, {
    organizationId: input.organizationId,
    userId: input.userId,
    schema: input.schema,
    recordId: input.recordId,
  });

  const fields = calendarFieldsFromSync(calendarSync);

  if (fields.eventCalendarSyncWarning) {
    console.error("[event-calendar-sync] update", fields.eventCalendarSyncWarning);
  }

  const merged = await mergeRecordAfterCalendarSync(supabase, input, calendarSync);
  if (merged.ok) {
    return { ok: true, record: merged.record, ...fields };
  }

  return { ...result, ...fields };
}

/**
 * Deletes the linked Google Calendar event before an Events CRM record is removed.
 * Tries the deleting user’s calendar first, then the record creator’s.
 */
export async function deleteGoogleCalendarEventForPilotRecord(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    schema: CustomObjectSchemaListItem;
    recordId: string;
    actingUserId: string;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (input.schema.name !== EVENTS_OBJECT_NAME) {
    return { ok: true };
  }

  const loaded = await getPilotRecord(supabase, {
    organizationId: input.organizationId,
    schema: input.schema,
    recordId: input.recordId,
  });

  if (!loaded.ok) {
    return { ok: true };
  }

  const eventId = resolveGoogleCalendarEventIdFromCustomData(loaded.record.customData);
  if (!eventId) {
    return { ok: true };
  }

  const userIds = [
    input.actingUserId.trim(),
    loaded.record.createdBy?.trim() ?? "",
  ].filter((id, index, list) => id && list.indexOf(id) === index);

  let lastError = "Could not delete the calendar event.";

  for (const userId of userIds) {
    const result = await deleteUserGoogleCalendarEvent({
      organizationId: input.organizationId,
      userId,
      eventId,
    });

    if (result.ok) {
      return { ok: true };
    }

    lastError = result.error;
    if (result.needsConnect) {
      continue;
    }
    console.error("[event-calendar-sync] delete", { userId, eventId, error: result.error });
  }

  return { ok: false, error: lastError };
}

export type ClearMeetingsInWindowResult =
  | {
      ok: true;
      deletedCalendarCount: number;
      deletedCrmCount: number;
      deletedTitles: string[];
      warnings: string[];
      timeMin: string;
      timeMax: string;
    }
  | { ok: false; error: string; needsCalendarConnect?: boolean };

function crmEventStartsInWindow(
  record: PilotRecordListItem,
  timeMin: string,
  timeMax: string,
  timeZone: string,
): boolean {
  const raw = record.customData[EVENT_START_DATETIME_FIELD];
  if (typeof raw !== "string" || !raw.trim()) {
    return false;
  }
  const start = parseStoredDateTimeToDate(raw.trim(), 9, timeZone);
  if (!start) {
    return false;
  }
  const minMs = new Date(timeMin).getTime();
  const maxMs = new Date(timeMax).getTime();
  const t = start.getTime();
  return t >= minMs && t <= maxMs;
}

/**
 * Remove Google Calendar events in a window and matching Events CRM rows.
 * Use for cancel/clear day, batch unavailability, etc.
 */
export async function clearMeetingsInWindow(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    timeMin: string;
    timeMax: string;
    eventIds?: string[];
    textQuery?: string;
    maxResults?: number;
  },
): Promise<ClearMeetingsInWindowResult> {
  const listed = await listUserGoogleCalendarEvents({
    organizationId: input.organizationId,
    userId: input.userId,
    timeMin: input.timeMin,
    timeMax: input.timeMax,
    textQuery: input.textQuery,
    maxResults: input.maxResults ?? 50,
  });

  if (!listed.ok) {
    return {
      ok: false,
      error: listed.error,
      needsCalendarConnect: listed.needsConnect,
    };
  }

  let calendarEvents: GoogleCalendarEventSummary[] = listed.events.filter((event) =>
    Boolean(event.id?.trim()),
  );

  const requestedIds = input.eventIds?.map((id) => id.trim()).filter(Boolean) ?? [];
  if (requestedIds.length > 0) {
    const idSet = new Set(requestedIds);
    calendarEvents = calendarEvents.filter((event) => idSet.has(event.id));
  }

  const deletedCalendarIds = new Set<string>();
  const deletedTitles: string[] = [];
  const warnings: string[] = [];

  for (const event of calendarEvents) {
    const eventId = event.id.trim();
    const deleted = await deleteUserGoogleCalendarEvent({
      organizationId: input.organizationId,
      userId: input.userId,
      eventId,
    });
    if (deleted.ok) {
      deletedCalendarIds.add(eventId);
      deletedTitles.push(event.summary);
      continue;
    }
    warnings.push(`Could not remove calendar event "${event.summary}": ${deleted.error}`);
    console.error("[event-calendar-sync] clear window calendar delete", {
      eventId,
      error: deleted.error,
    });
  }

  const { schemas } = await loadPilotSchemas(supabase, input.organizationId);
  const eventsSchema = schemas.find((schema) => schema.name === EVENTS_OBJECT_NAME);
  let deletedCrmCount = 0;

  if (eventsSchema) {
    const timeZone = await getResolvedMemberTimezone(
      supabase,
      input.organizationId,
      input.userId,
    );
    const crmListed = await listPilotRecords(supabase, {
      organizationId: input.organizationId,
      schema: eventsSchema,
      limit: 500,
    });

    if (crmListed.ok) {
      const crmTargets = crmListed.records.filter((record) => {
        const calendarId = resolveGoogleCalendarEventIdFromCustomData(record.customData);
        if (calendarId && deletedCalendarIds.has(calendarId)) {
          return true;
        }
        return crmEventStartsInWindow(record, input.timeMin, input.timeMax, timeZone);
      });

      const seen = new Set<string>();
      for (const record of crmTargets) {
        if (seen.has(record.id)) {
          continue;
        }
        seen.add(record.id);

        const calendarId = resolveGoogleCalendarEventIdFromCustomData(record.customData);
        if (calendarId && !deletedCalendarIds.has(calendarId)) {
          const calendarDelete = await deleteGoogleCalendarEventForPilotRecord(supabase, {
            organizationId: input.organizationId,
            schema: eventsSchema,
            recordId: record.id,
            actingUserId: input.userId,
          });
          if (!calendarDelete.ok) {
            warnings.push(
              `Could not remove linked calendar event for CRM "${record.name}": ${calendarDelete.error}`,
            );
          }
        }

        const removed = await deletePilotRecord(supabase, {
          organizationId: input.organizationId,
          schemaId: eventsSchema.id,
          recordId: record.id,
        });
        if (removed.ok) {
          deletedCrmCount += 1;
          if (!deletedTitles.includes(record.name)) {
            deletedTitles.push(record.name);
          }
        } else {
          warnings.push(`Could not remove CRM event "${record.name}": ${removed.error}`);
        }
      }
    }
  }

  return {
    ok: true,
    deletedCalendarCount: deletedCalendarIds.size,
    deletedCrmCount,
    deletedTitles,
    warnings,
    timeMin: input.timeMin,
    timeMax: input.timeMax,
  };
}

export type RescheduleMeetingsInWindowResult =
  | {
      ok: true;
      updatedCalendarCount: number;
      updatedCrmCount: number;
      updatedTitles: string[];
      warnings: string[];
      timeMin: string;
      timeMax: string;
    }
  | { ok: false; error: string; needsCalendarConnect?: boolean };

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function parseGoogleEventInstant(iso: string, timeZone: string): Date | null {
  const trimmed = iso.trim();
  if (!trimmed) {
    return null;
  }
  if (!trimmed.includes("T")) {
    return wallTimeToInstant(trimmed, timeZone, 0);
  }
  const instant = new Date(trimmed);
  return Number.isNaN(instant.getTime()) ? null : instant;
}

function shiftEventWallTimes(input: {
  startIso: string;
  endIso: string;
  timeZone: string;
  offsetMinutes?: number;
  targetDate?: string;
  targetStartWall?: string;
}): { startWall: string; endWall: string } | null {
  const start = parseGoogleEventInstant(input.startIso, input.timeZone);
  const end = parseGoogleEventInstant(input.endIso, input.timeZone);
  if (!start || !end) {
    return null;
  }

  const durationMs = Math.max(end.getTime() - start.getTime(), 0);

  if (input.targetStartWall?.trim()) {
    const targetStart = wallTimeToInstant(input.targetStartWall.trim(), input.timeZone);
    if (!targetStart) {
      return null;
    }
    const targetEnd = new Date(targetStart.getTime() + durationMs);
    return {
      startWall: instantToWallTimeString(targetStart, input.timeZone),
      endWall: instantToWallTimeString(targetEnd, input.timeZone),
    };
  }

  if (input.offsetMinutes != null && Number.isFinite(input.offsetMinutes)) {
    const offsetMs = input.offsetMinutes * 60_000;
    const newStart = new Date(start.getTime() + offsetMs);
    const newEnd = new Date(end.getTime() + offsetMs);
    return {
      startWall: instantToWallTimeString(newStart, input.timeZone),
      endWall: instantToWallTimeString(newEnd, input.timeZone),
    };
  }

  const targetDate = input.targetDate?.trim();
  if (!targetDate || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) {
    return null;
  }

  const startParts = getZonedDateParts(start, input.timeZone);
  const [year, month, day] = targetDate.split("-").map((part) => Number.parseInt(part, 10));
  const newStartWall = `${year}-${pad2(month)}-${pad2(day)}T${pad2(startParts.hour)}:${pad2(startParts.minute)}:${pad2(startParts.second)}`;
  const newStartInstant = wallTimeToInstant(newStartWall, input.timeZone);
  if (!newStartInstant) {
    return null;
  }
  const newEndInstant = new Date(newStartInstant.getTime() + durationMs);
  return {
    startWall: newStartWall,
    endWall: instantToWallTimeString(newEndInstant, input.timeZone),
  };
}

/**
 * Reschedule Google Calendar events in a window and sync matching Events CRM rows.
 */
export async function rescheduleMeetingsInWindow(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    timeMin: string;
    timeMax: string;
    offsetMinutes?: number;
    targetDate?: string;
    targetStartWall?: string;
    eventIds?: string[];
    textQuery?: string;
    maxResults?: number;
  },
): Promise<RescheduleMeetingsInWindowResult> {
  if (
    input.offsetMinutes == null &&
    !input.targetStartWall?.trim() &&
    (!input.targetDate?.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(input.targetDate.trim()))
  ) {
    return {
      ok: false,
      error: "Provide offset_minutes, target_date, or target_start to reschedule meetings.",
    };
  }

  const listed = await listUserGoogleCalendarEvents({
    organizationId: input.organizationId,
    userId: input.userId,
    timeMin: input.timeMin,
    timeMax: input.timeMax,
    textQuery: input.textQuery,
    maxResults: input.maxResults ?? 50,
  });

  if (!listed.ok) {
    return {
      ok: false,
      error: listed.error,
      needsCalendarConnect: listed.needsConnect,
    };
  }

  let calendarEvents: GoogleCalendarEventSummary[] = listed.events.filter((event) =>
    Boolean(event.id?.trim()),
  );

  const requestedIds = input.eventIds?.map((id) => id.trim()).filter(Boolean) ?? [];
  if (requestedIds.length > 0) {
    const idSet = new Set(requestedIds);
    calendarEvents = calendarEvents.filter((event) => idSet.has(event.id));
  }

  const timeZone = await getResolvedMemberTimezone(
    supabase,
    input.organizationId,
    input.userId,
  );

  const updatedCalendarIds = new Set<string>();
  const updatedTitles: string[] = [];
  const warnings: string[] = [];

  for (const event of calendarEvents) {
    const shifted = shiftEventWallTimes({
      startIso: event.start,
      endIso: event.end,
      timeZone,
      offsetMinutes: input.offsetMinutes,
      targetDate: input.targetDate,
      targetStartWall: input.targetStartWall,
    });

    if (!shifted) {
      warnings.push(`Could not compute new time for "${event.summary}".`);
      continue;
    }

    const updated = await updateUserGoogleCalendarEvent({
      organizationId: input.organizationId,
      userId: input.userId,
      eventId: event.id.trim(),
      summary: event.summary,
      startDateTime: shifted.startWall,
      endDateTime: shifted.endWall,
      timeZone,
      location: event.location ?? undefined,
    });

    if (!updated.ok) {
      warnings.push(`Could not reschedule "${event.summary}": ${updated.error}`);
      console.error("[event-calendar-sync] reschedule window calendar update", {
        eventId: event.id,
        error: updated.error,
      });
      continue;
    }

    updatedCalendarIds.add(event.id.trim());
    updatedTitles.push(event.summary);
  }

  const { schemas } = await loadPilotSchemas(supabase, input.organizationId);
  const eventsSchema = schemas.find((schema) => schema.name === EVENTS_OBJECT_NAME);
  let updatedCrmCount = 0;

  if (eventsSchema) {
    const crmListed = await listPilotRecords(supabase, {
      organizationId: input.organizationId,
      schema: eventsSchema,
      limit: 500,
    });

    if (crmListed.ok) {
      const crmTargets = crmListed.records.filter((record) => {
        const calendarId = resolveGoogleCalendarEventIdFromCustomData(record.customData);
        if (calendarId) {
          return updatedCalendarIds.has(calendarId);
        }
        return crmEventStartsInWindow(record, input.timeMin, input.timeMax, timeZone);
      });

      const seen = new Set<string>();
      for (const record of crmTargets) {
        if (seen.has(record.id)) {
          continue;
        }
        seen.add(record.id);

        const calendarId = resolveGoogleCalendarEventIdFromCustomData(record.customData);
        const linkedEvent = calendarId
          ? calendarEvents.find((event) => event.id === calendarId)
          : null;

        const startIso = linkedEvent?.start ?? String(record.customData[EVENT_START_DATETIME_FIELD] ?? "");
        const endIso =
          linkedEvent?.end ?? String(record.customData[EVENT_END_DATETIME_FIELD] ?? startIso);

        const shifted = shiftEventWallTimes({
          startIso,
          endIso,
          timeZone,
          offsetMinutes: input.offsetMinutes,
          targetDate: input.targetDate,
          targetStartWall: input.targetStartWall,
        });

        if (!shifted) {
          warnings.push(`Could not compute new CRM time for "${record.name}".`);
          continue;
        }

        const crmUpdate = await updatePilotRecordWithEventCalendarSync(supabase, {
          organizationId: input.organizationId,
          userId: input.userId,
          schema: eventsSchema,
          recordId: record.id,
          values: {
            [EVENT_START_DATETIME_FIELD]: shifted.startWall,
            [EVENT_END_DATETIME_FIELD]: shifted.endWall,
          },
        });

        if (!crmUpdate.ok) {
          warnings.push(`Could not update CRM event "${record.name}": ${crmUpdate.error}`);
          continue;
        }

        updatedCrmCount += 1;
        if (!updatedTitles.includes(record.name)) {
          updatedTitles.push(record.name);
        }
      }
    }
  }

  return {
    ok: true,
    updatedCalendarCount: updatedCalendarIds.size,
    updatedCrmCount,
    updatedTitles,
    warnings,
    timeMin: input.timeMin,
    timeMax: input.timeMax,
  };
}
