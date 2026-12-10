import { formatIsoDateLocal } from "@/lib/dates/format-iso-date";
import {
  buildGmailSearchQueryForContact,
  extractEmailAddress,
  shouldIgnoreGmailTimeRange,
} from "@/lib/ai/gmail-contact-search";
import {
  createUserGoogleCalendarEvent,
  listUserGoogleCalendarEvents,
} from "@/lib/integrations/google/google-calendar-client";
import { getWorkspaceGoogleDriveItemName, searchWorkspaceGoogleDrive } from "@/lib/integrations/google/google-drive-client";
import {
  getUserGmailMessage,
  listUserGmailMessages,
  sendUserGmailMessage,
  type GmailMessageDetail,
  type GmailMessageSummary,
} from "@/lib/integrations/google/google-gmail-client";
import { getEffectiveGmailStatus } from "@/lib/integrations/composio/gmail-status";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  CONTACT_EMAIL_FIELD_API,
  CONTACTS_OBJECT_NAME,
} from "@/lib/workspace/contacts-schema";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { getPilotRecord, listPilotRecords } from "@/lib/workspace/pilot-records";

import { resolveRelativeDatePhrase, resolveRelativeDateRangePhrase } from "@/lib/operations/resolve-relative-date";
import { resolveTargetDateInput } from "@/lib/operations/resolve-calendar-reschedule";
import { extractScheduleDateTimeFromText } from "@/lib/operations/resolve-relative-datetime";
import { formatIsoDateInZone, wallTimeToInstant } from "@/lib/dates/timezone";

type CalendarTimeRange =
  | "today"
  | "yesterday"
  | "tomorrow"
  | "this_week"
  | "next_week"
  | "this_month";

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

function localBoundsFromIsoDate(
  isoDate: string,
  timeZone?: string,
): { timeMin: string; timeMax: string } {
  if (timeZone) {
    const start = wallTimeToInstant(`${isoDate}T00:00:00`, timeZone);
    const end = wallTimeToInstant(`${isoDate}T23:59:59`, timeZone);
    if (start && end) {
      return { timeMin: start.toISOString(), timeMax: end.toISOString() };
    }
  }

  const [y, m, d] = isoDate.split("-").map((part) => Number.parseInt(part, 10));
  const start = new Date(y, m - 1, d, 0, 0, 0);
  const end = new Date(y, m - 1, d, 23, 59, 59);
  return { timeMin: start.toISOString(), timeMax: end.toISOString() };
}

function resolveCalendarWindow(input: {
  timeRange?: CalendarTimeRange;
  startDate?: string;
  endDate?: string;
  timeZone?: string;
  reference?: Date;
}): { timeMin: string; timeMax: string } | { error: string } {
  const now = input.reference ?? new Date();
  const timeZone = input.timeZone;

  if (input.startDate && input.endDate) {
    return {
      timeMin: localBoundsFromIsoDate(input.startDate, timeZone).timeMin,
      timeMax: localBoundsFromIsoDate(input.endDate, timeZone).timeMax,
    };
  }

  if (input.startDate) {
    return localBoundsFromIsoDate(input.startDate, timeZone);
  }

  const range = input.timeRange ?? "today";

  if (range === "today") {
    const iso = timeZone
      ? formatIsoDateInZone(now, timeZone)
      : formatIsoDateLocal(startOfLocalDay(now));
    return localBoundsFromIsoDate(iso, timeZone);
  }

  if (range === "tomorrow") {
    const iso =
      resolveRelativeDatePhrase("tomorrow", now, timeZone) ??
      formatIsoDateLocal(addDays(startOfLocalDay(now), 1));
    return localBoundsFromIsoDate(iso, timeZone);
  }

  if (range === "this_week" || range === "next_week") {
    const weekPhrase = range === "this_week" ? "this week" : "next week";
    const weekRange = resolveRelativeDateRangePhrase(weekPhrase, now, timeZone);
    if (weekRange) {
      return {
        timeMin: localBoundsFromIsoDate(weekRange.from, timeZone).timeMin,
        timeMax: localBoundsFromIsoDate(weekRange.to, timeZone).timeMax,
      };
    }
    const today = startOfLocalDay(now);
    const day = today.getDay();
    const mondayOffset = (day + 6) % 7;
    const monday = addDays(today, -mondayOffset + (range === "next_week" ? 7 : 0));
    const sunday = addDays(monday, 6);
    return {
      timeMin: localBoundsFromIsoDate(formatIsoDateLocal(monday), timeZone).timeMin,
      timeMax: localBoundsFromIsoDate(formatIsoDateLocal(sunday), timeZone).timeMax,
    };
  }

  if (range === "this_month") {
    const today = timeZone ? formatIsoDateInZone(now, timeZone) : formatIsoDateLocal(startOfLocalDay(now));
    const [year, month] = today.split("-").map((part) => Number.parseInt(part, 10));
    const first = `${year}-${String(month).padStart(2, "0")}-01`;
    const lastDay = new Date(year, month, 0).getDate();
    const last = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
    return {
      timeMin: localBoundsFromIsoDate(first, timeZone).timeMin,
      timeMax: localBoundsFromIsoDate(last, timeZone).timeMax,
    };
  }

  return { error: "Could not resolve calendar time range." };
}

export async function executeSearchGoogleDriveTool(input: {
  organizationId: string;
  query?: string;
  folderId?: string;
  maxResults?: number;
}) {
  const folderId = input.folderId?.trim() || undefined;
  const [result, folderName] = await Promise.all([
    searchWorkspaceGoogleDrive({
      organizationId: input.organizationId,
      query: input.query,
      folderId,
      maxResults: input.maxResults,
    }),
    folderId
      ? getWorkspaceGoogleDriveItemName({
          organizationId: input.organizationId,
          fileId: folderId,
        })
      : Promise.resolve(null),
  ]);

  if (!result.ok) {
    return { error: result.error };
  }

  return {
    count: result.files.length,
    folder_id: folderId,
    folder_name: folderName ?? undefined,
    files: result.files.map((file) => ({
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      modifiedTime: file.modifiedTime,
      link: file.webViewLink,
      excerpt: file.excerpt,
      is_folder: file.isFolder,
    })),
  };
}

export async function executeReadGoogleDriveFileTool(input: {
  organizationId: string;
  fileId: string;
}) {
  const { readWorkspaceGoogleDriveFileText } = await import(
    "@/lib/integrations/google/drive-file-text"
  );
  const result = await readWorkspaceGoogleDriveFileText({
    organizationId: input.organizationId,
    fileId: input.fileId.trim(),
  });

  if (!result.ok) {
    return { error: result.error };
  }

  return {
    file_id: input.fileId,
    name: result.name,
    mime_type: result.mimeType,
    text: result.text,
    truncated: result.text.length >= 50_000,
  };
}

export async function executeListGoogleCalendarEventsTool(input: {
  organizationId: string;
  userId: string;
  timeRange?: CalendarTimeRange;
  startDate?: string;
  endDate?: string;
  textQuery?: string;
  maxResults?: number;
}) {
  const window = resolveCalendarWindow({
    timeRange: input.timeRange,
    startDate: input.startDate,
    endDate: input.endDate,
  });

  if ("error" in window) {
    return { error: window.error };
  }

  const result = await listUserGoogleCalendarEvents({
    organizationId: input.organizationId,
    userId: input.userId,
    timeMin: window.timeMin,
    timeMax: window.timeMax,
    textQuery: input.textQuery,
    maxResults: input.maxResults,
  });

  if (!result.ok) {
    return {
      error: result.error,
      needs_calendar_connect: result.needsConnect ?? false,
    };
  }

  return {
    count: result.events.length,
    events: result.events,
    timeMin: window.timeMin,
    timeMax: window.timeMax,
  };
}

export async function executeDeleteGoogleCalendarEventsTool(input: {
  organizationId: string;
  userId: string;
  timeRange?: CalendarTimeRange;
  startDate?: string;
  endDate?: string;
  textQuery?: string;
  eventIds?: string[];
  maxResults?: number;
  timeZone?: string;
  reference?: Date;
}) {
  const { createClient } = await import("@/lib/supabase/server");
  const { getResolvedMemberTimezone } = await import("@/lib/workspace/member-timezone");
  const supabase = await createClient();
  const timeZone =
    input.timeZone ??
    (await getResolvedMemberTimezone(supabase, input.organizationId, input.userId));
  const reference = input.reference ?? new Date();

  const window = resolveCalendarWindow({
    timeRange: input.timeRange,
    startDate: input.startDate,
    endDate: input.endDate,
    timeZone,
    reference,
  });

  if ("error" in window) {
    return { error: window.error };
  }

  const { clearMeetingsInWindow } = await import(
    "@/lib/integrations/google/event-calendar-sync"
  );

  const result = await clearMeetingsInWindow(supabase, {
    organizationId: input.organizationId,
    userId: input.userId,
    timeMin: window.timeMin,
    timeMax: window.timeMax,
    eventIds: input.eventIds,
    textQuery: input.textQuery,
    maxResults: input.maxResults,
  });

  if (!result.ok) {
    return {
      error: result.error,
      needs_calendar_connect: result.needsCalendarConnect ?? false,
    };
  }

  const message =
    result.deletedCalendarCount === 0 && result.deletedCrmCount === 0
      ? "No meetings found in that time window."
      : `Removed ${result.deletedCalendarCount} calendar event(s) and ${result.deletedCrmCount} CRM event record(s).`;

  return {
    deleted_calendar_count: result.deletedCalendarCount,
    deleted_crm_count: result.deletedCrmCount,
    deleted_titles: result.deletedTitles,
    warnings: result.warnings,
    time_min: result.timeMin,
    time_max: result.timeMax,
    message,
  };
}

export async function executeUpdateGoogleCalendarEventsTool(input: {
  organizationId: string;
  userId: string;
  timeRange?: CalendarTimeRange;
  startDate?: string;
  endDate?: string;
  textQuery?: string;
  eventIds?: string[];
  maxResults?: number;
  offsetMinutes?: number;
  targetDate?: string;
  targetDatePhrase?: string;
  targetStartWall?: string;
  userMessage?: string;
  timeZone?: string;
  reference?: Date;
}) {
  const { createClient } = await import("@/lib/supabase/server");
  const { getResolvedMemberTimezone } = await import("@/lib/workspace/member-timezone");
  const supabase = await createClient();
  const timeZone =
    input.timeZone ??
    (await getResolvedMemberTimezone(supabase, input.organizationId, input.userId));
  const reference = input.reference ?? new Date();

  const targetStartWall =
    input.targetStartWall?.trim() ||
    extractScheduleDateTimeFromText(input.userMessage ?? "", reference, timeZone) ||
    undefined;

  const targetDate =
    resolveTargetDateInput({
      targetDate: input.targetDate,
      targetDatePhrase: input.targetDatePhrase,
      userMessage: input.userMessage,
      now: reference,
      timeZone,
    }) ?? targetStartWall?.slice(0, 10);

  if (input.offsetMinutes == null && !targetDate && !targetStartWall) {
    return { error: "Provide offset_minutes, target_date, or target_date_phrase (e.g. monday 10am)." };
  }

  const window = resolveCalendarWindow({
    timeRange: input.timeRange,
    startDate: input.startDate,
    endDate: input.endDate,
    timeZone,
    reference,
  });

  if ("error" in window) {
    return { error: window.error };
  }

  const { rescheduleMeetingsInWindow } = await import(
    "@/lib/integrations/google/event-calendar-sync"
  );

  const result = await rescheduleMeetingsInWindow(supabase, {
    organizationId: input.organizationId,
    userId: input.userId,
    timeMin: window.timeMin,
    timeMax: window.timeMax,
    eventIds: input.eventIds,
    textQuery: input.textQuery,
    maxResults: input.maxResults,
    offsetMinutes: input.offsetMinutes,
    targetDate,
    targetStartWall,
  });

  if (!result.ok) {
    return {
      error: result.error,
      needs_calendar_connect: result.needsCalendarConnect ?? false,
    };
  }

  const message =
    result.updatedCalendarCount === 0 && result.updatedCrmCount === 0
      ? "No meetings found to reschedule in that time window."
      : `Rescheduled ${result.updatedCalendarCount} calendar event(s) and ${result.updatedCrmCount} CRM event record(s).`;

  return {
    updated_calendar_count: result.updatedCalendarCount,
    updated_crm_count: result.updatedCrmCount,
    updated_titles: result.updatedTitles,
    warnings: result.warnings,
    time_min: result.timeMin,
    time_max: result.timeMax,
    message,
  };
}

export async function executeCreateGoogleCalendarEventTool(input: {
  organizationId: string;
  userId: string;
  title: string;
  startDateTime: string;
  endDateTime: string;
  description?: string;
  location?: string;
  attendeeEmails?: string[];
  addGoogleMeet?: boolean;
}) {
  const result = await createUserGoogleCalendarEvent({
    organizationId: input.organizationId,
    userId: input.userId,
    summary: input.title,
    startDateTime: input.startDateTime,
    endDateTime: input.endDateTime,
    description: input.description,
    location: input.location,
    attendeeEmails: input.attendeeEmails,
    addGoogleMeet: input.addGoogleMeet,
  });

  if (!result.ok) {
    return {
      error: result.error,
      needs_calendar_connect: result.needsConnect ?? false,
      needs_scope_upgrade: result.needsScopeUpgrade ?? false,
    };
  }

  return {
    event_id: result.event.id,
    title: result.event.summary,
    start: result.event.start,
    end: result.event.end,
    link: result.event.htmlLink,
    meet_link: result.event.meetLink,
    message: `Created calendar event **${result.event.summary}**.`,
  };
}

function formatGmailAfterDate(date: Date): string {
  const year = date.getFullYear();
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return `${year}/${month}/${day}`;
}

export type ResolvedGmailSearch = {
  /** Final Gmail `q` sent to the API. */
  query: string | undefined;
  /** Relative window actually applied (null when query/person_name took precedence). */
  appliedTimeRange: CalendarTimeRange | null;
  /** time_range that was ignored because an explicit query/person_name was set. */
  ignoredTimeRange: CalendarTimeRange | null;
};

/**
 * Build the Gmail search string.
 * Any non-empty `query` or `person_name` wins completely — `time_range` is never
 * AND'd onto it (fixes historical searches being clamped to "today").
 */
export function resolveGmailSearchQuery(input: {
  timeRange?: CalendarTimeRange;
  query?: string;
  personName?: string;
}): ResolvedGmailSearch {
  const ignoreTimeRange = shouldIgnoreGmailTimeRange({
    query: input.query,
    personName: input.personName,
  });
  const ignoredTimeRange =
    ignoreTimeRange && input.timeRange ? input.timeRange : null;

  // 1) Explicit Gmail query — pass through unchanged (native operators kept).
  const explicit = input.query?.trim();
  if (explicit) {
    return {
      query: explicit,
      appliedTimeRange: null,
      ignoredTimeRange,
    };
  }

  // 2) Contact / person history — sent AND received unless the query says otherwise.
  const person = input.personName?.trim();
  if (person) {
    const contactQuery =
      buildGmailSearchQueryForContact({
        email: person.includes("@") ? person : undefined,
        name: person.includes("@") ? undefined : person,
      }) ?? `"${person}" in:anywhere newer_than:2y`;
    return {
      query: contactQuery,
      appliedTimeRange: null,
      ignoredTimeRange,
    };
  }

  // 3) Relative inbox window only (default today when neither query nor person set).
  const now = new Date();
  const today = startOfLocalDay(now);
  const range = input.timeRange ?? "today";

  let query: string;
  if (range === "today") {
    query = `after:${formatGmailAfterDate(today)}`;
  } else if (range === "yesterday") {
    const yesterday = addDays(today, -1);
    query = `after:${formatGmailAfterDate(yesterday)} before:${formatGmailAfterDate(today)}`;
  } else if (range === "tomorrow") {
    const tomorrow = addDays(today, 1);
    query = `after:${formatGmailAfterDate(tomorrow)} before:${formatGmailAfterDate(addDays(tomorrow, 1))}`;
  } else if (range === "this_week" || range === "next_week") {
    const day = today.getDay();
    const mondayOffset = (day + 6) % 7;
    const monday = addDays(today, -mondayOffset + (range === "next_week" ? 7 : 0));
    query = `after:${formatGmailAfterDate(monday)}`;
  } else if (range === "this_month") {
    const first = new Date(today.getFullYear(), today.getMonth(), 1);
    query = `after:${formatGmailAfterDate(first)}`;
  } else {
    query = `after:${formatGmailAfterDate(today)}`;
  }

  return {
    query,
    appliedTimeRange: range,
    ignoredTimeRange: null,
  };
}

export async function executeListGmailMessagesTool(input: {
  organizationId: string;
  userId: string;
  timeRange?: CalendarTimeRange;
  personName?: string;
  query?: string;
  maxResults?: number;
}) {
  const resolved = resolveGmailSearchQuery({
    timeRange: input.timeRange,
    query: input.query,
    personName: input.personName,
  });

  const result = await listUserGmailMessages({
    organizationId: input.organizationId,
    userId: input.userId,
    query: resolved.query,
    maxResults: input.maxResults,
  });

  if (!result.ok) {
    return {
      error: result.error,
      needs_google_connect: result.needsConnect ?? false,
      needs_reconnect: result.needsReconnect ?? false,
      needs_scope_upgrade: result.needsScopeUpgrade ?? false,
      resolved_query: resolved.query,
      time_range_applied: resolved.appliedTimeRange,
      time_range_ignored: resolved.ignoredTimeRange,
    };
  }

  return {
    count: result.messages.length,
    messages: result.messages,
    resolved_query: resolved.query,
    time_range_applied: resolved.appliedTimeRange,
    time_range_ignored: resolved.ignoredTimeRange,
  };
}

export async function executeGetGmailMessageTool(input: {
  organizationId: string;
  userId: string;
  messageId: string;
}) {
  const result = await getUserGmailMessage({
    organizationId: input.organizationId,
    userId: input.userId,
    messageId: input.messageId,
  });

  if (!result.ok) {
    return {
      error: result.error,
      needs_google_connect: result.needsConnect ?? false,
      needs_reconnect: result.needsReconnect ?? false,
      needs_scope_upgrade: result.needsScopeUpgrade ?? false,
    };
  }

  return { message: result.message };
}

function findContactsSchema(schemas: CustomObjectSchemaListItem[]) {
  return (
    schemas.find((s) => s.name === CONTACTS_OBJECT_NAME) ??
    schemas.find((s) => s.apiName === "contacts") ??
    null
  );
}

function parseMessageDateMs(value: string | undefined): number | null {
  if (!value?.trim()) return null;
  const asNum = Number(value);
  if (Number.isFinite(asNum) && asNum > 0) {
    // Gmail internalDate is often ms since epoch as a string.
    return asNum < 1e12 ? asNum * 1000 : asNum;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isOutboundMessage(
  message: Pick<GmailMessageSummary, "from">,
  userEmail: string | null,
): boolean {
  const userAddr = userEmail ? extractEmailAddress(userEmail) : "";
  if (!userAddr) return false;
  return extractEmailAddress(message.from) === userAddr;
}

/**
 * Contact email history for Pilot.
 *
 * Pagination note: Composio Gmail list tools used here do not expose a stable
 * pageToken in our adapter — we fetch up to `max_results` (capped) in one shot.
 */
export async function executeGetContactEmailHistoryTool(input: {
  organizationId: string;
  userId: string;
  schemas: CustomObjectSchemaListItem[];
  contactId?: string;
  email?: string;
  personName?: string;
  maxThreads?: number;
}) {
  const maxThreads = Math.min(Math.max(input.maxThreads ?? 5, 1), 10);
  const listCap = Math.min(Math.max(maxThreads * 4, 15), 50);

  let contactEmail = input.email?.trim() || "";
  let contactName = input.personName?.trim() || "";
  let resolvedContactId = input.contactId?.trim() || "";

  const contactsSchema = findContactsSchema(input.schemas);
  if (contactsSchema && (resolvedContactId || contactName) && !contactEmail) {
    const supabase = createServiceRoleClient();
    if (resolvedContactId) {
      const loaded = await getPilotRecord(supabase, {
        organizationId: input.organizationId,
        schema: contactsSchema,
        recordId: resolvedContactId,
      });
      if (loaded.ok) {
        contactName = contactName || loaded.record.name;
        contactEmail =
          String(loaded.record.customData[CONTACT_EMAIL_FIELD_API] ?? "").trim() ||
          contactEmail;
      }
    } else if (contactName) {
      const listed = await listPilotRecords(supabase, {
        organizationId: input.organizationId,
        schema: contactsSchema,
        limit: 10,
        filters: {
          textSearch: {
            label: `named "${contactName}"`,
            phrases: [contactName],
            matchScope: "record_name",
          },
        },
      });
      if (listed.ok) {
        const needle = contactName.toLowerCase();
        const exact = listed.records.filter((r) => r.name.toLowerCase() === needle);
        const pool = exact.length > 0 ? exact : listed.records;
        const match = pool[0];
        if (match) {
          resolvedContactId = match.id;
          contactName = match.name;
          contactEmail =
            String(match.customData[CONTACT_EMAIL_FIELD_API] ?? "").trim() || contactEmail;
        }
      }
    }
  }

  const query = buildGmailSearchQueryForContact({
    email: contactEmail || undefined,
    name: contactName || undefined,
  });
  if (!query) {
    return {
      error: "Provide contact_id, email, or person_name to look up email history.",
    };
  }

  const listed = await listUserGmailMessages({
    organizationId: input.organizationId,
    userId: input.userId,
    query,
    maxResults: listCap,
  });
  if (!listed.ok) {
    return {
      error: listed.error,
      needs_google_connect: listed.needsConnect ?? false,
      needs_reconnect: listed.needsReconnect ?? false,
      needs_scope_upgrade: listed.needsScopeUpgrade ?? false,
    };
  }

  const gmailStatus = await getEffectiveGmailStatus({
    organizationId: input.organizationId,
    userId: input.userId,
  });
  const userEmail = gmailStatus.googleAccountEmail;

  type ThreadBucket = {
    threadId: string;
    summaries: GmailMessageSummary[];
    latestMs: number;
  };
  const threadsById = new Map<string, ThreadBucket>();
  for (const summary of listed.messages) {
    const threadId = summary.threadId || summary.id;
    const ms = parseMessageDateMs(summary.date) ?? 0;
    const existing = threadsById.get(threadId);
    if (!existing) {
      threadsById.set(threadId, { threadId, summaries: [summary], latestMs: ms });
    } else {
      existing.summaries.push(summary);
      existing.latestMs = Math.max(existing.latestMs, ms);
    }
  }

  const orderedThreads = [...threadsById.values()]
    .sort((a, b) => b.latestMs - a.latestMs)
    .slice(0, maxThreads);

  let lastInboundAt: string | null = null;
  let lastOutboundAt: string | null = null;
  let lastInboundMs = -1;
  let lastOutboundMs = -1;

  const threads: Array<{
    thread_id: string;
    last_message_id: string;
    messages: Array<{
      id: string;
      date: string;
      subject: string;
      from: string;
      to: string;
      direction: "inbound" | "outbound" | "unknown";
      body_text: string;
    }>;
  }> = [];

  for (const bucket of orderedThreads) {
    const sortedSummaries = [...bucket.summaries].sort((a, b) => {
      return (parseMessageDateMs(a.date) ?? 0) - (parseMessageDateMs(b.date) ?? 0);
    });
    const messages: Array<{
      id: string;
      date: string;
      subject: string;
      from: string;
      to: string;
      direction: "inbound" | "outbound" | "unknown";
      body_text: string;
    }> = [];

    for (const summary of sortedSummaries) {
      let bodyText = summary.snippet ?? "";
      const detail = await getUserGmailMessage({
        organizationId: input.organizationId,
        userId: input.userId,
        messageId: summary.id,
      });
      const full: GmailMessageDetail | null = detail.ok ? detail.message : null;
      if (full?.bodyText?.trim()) {
        bodyText = full.bodyText.trim();
      }

      const outbound = isOutboundMessage(full ?? summary, userEmail);
      const direction: "inbound" | "outbound" | "unknown" = userEmail
        ? outbound
          ? "outbound"
          : "inbound"
        : "unknown";
      const date = full?.date || summary.date || "";
      const ms = parseMessageDateMs(date) ?? 0;
      if (direction === "inbound" && ms >= lastInboundMs) {
        lastInboundMs = ms;
        lastInboundAt = date || null;
      }
      if (direction === "outbound" && ms >= lastOutboundMs) {
        lastOutboundMs = ms;
        lastOutboundAt = date || null;
      }

      messages.push({
        id: summary.id,
        date,
        subject: full?.subject || summary.subject || "(No subject)",
        from: full?.from || summary.from || "",
        to: full?.to || summary.to || "",
        direction,
        body_text: bodyText,
      });
    }

    const last = messages[messages.length - 1];
    threads.push({
      thread_id: bucket.threadId,
      last_message_id: last?.id ?? sortedSummaries[sortedSummaries.length - 1]?.id ?? "",
      messages,
    });
  }

  return {
    contact_id: resolvedContactId || null,
    contact_email: contactEmail || null,
    contact_name: contactName || null,
    query,
    /** Composio list path has no pageToken; results capped by max_results. */
    pagination: {
      page_token_available: false,
      fetched_max_results: listCap,
      note: "Composio Gmail list does not expose pageToken in this adapter; fetched a single max_results page.",
    },
    last_inbound_at: lastInboundAt,
    last_outbound_at: lastOutboundAt,
    thread_count: threads.length,
    threads,
  };
}

export async function executeSendGmailMessageTool(input: {
  organizationId: string;
  userId: string;
  to: string;
  subject: string;
  body: string;
  threadId?: string;
  inReplyToMessageId?: string;
}) {
  const result = await sendUserGmailMessage({
    organizationId: input.organizationId,
    userId: input.userId,
    to: input.to,
    subject: input.subject,
    body: input.body,
    threadId: input.threadId,
    inReplyToMessageId: input.inReplyToMessageId,
  });

  if (!result.ok) {
    return {
      error: result.error,
      needs_google_connect: result.needsConnect ?? false,
      needs_scope_upgrade: result.needsScopeUpgrade ?? false,
    };
  }

  return {
    message_id: result.messageId,
    thread_id: result.threadId,
    message: "Email sent.",
  };
}
