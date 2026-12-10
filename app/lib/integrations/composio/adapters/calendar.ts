import "server-only";

import type { GoogleCalendarEventSummary } from "@/lib/integrations/google/google-calendar-client";

import { executeComposioTool } from "../execute";
import {
  getPrimaryUserComposioConnection,
  listUserComposioConnections,
} from "../user-connections";

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function pickString(...values: unknown[]): string {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return "";
}

function extractList(data: unknown): unknown[] {
  const row = asRecord(data);
  if (!row) return Array.isArray(data) ? data : [];
  for (const key of ["events", "items", "data", "response_data", "response"]) {
    const value = row[key];
    if (Array.isArray(value)) return value;
  }
  return [];
}

function mapEvent(raw: unknown): GoogleCalendarEventSummary | null {
  const row = asRecord(raw);
  if (!row) return null;
  const id = pickString(row.id, row.event_id, row.eventId);
  if (!id) return null;
  const startObj = asRecord(row.start);
  const endObj = asRecord(row.end);
  return {
    id,
    summary: pickString(row.summary, row.title) || "(No title)",
    start: pickString(row.start, startObj?.dateTime, startObj?.date),
    end: pickString(row.end, endObj?.dateTime, endObj?.date),
    location: pickString(row.location) || null,
    htmlLink: pickString(row.htmlLink, row.html_link, row.link) || null,
    attendeeCount: Array.isArray(row.attendees) ? row.attendees.length : 0,
  };
}

export async function composioListCalendarEvents(input: {
  organizationId: string;
  userId: string;
  timeMin: string;
  timeMax: string;
  textQuery?: string;
  maxResults?: number;
}): Promise<
  | { ok: true; events: GoogleCalendarEventSummary[] }
  | { ok: false; error: string; needsConnect?: boolean }
> {
  const connections = await listUserComposioConnections({
    organizationId: input.organizationId,
    userId: input.userId,
    toolkit: "googlecalendar",
  });
  if (connections.length === 0) {
    return {
      ok: false,
      needsConnect: true,
      error: "Google Calendar is not connected.",
    };
  }

  const maxResults = Math.min(Math.max(input.maxResults ?? 20, 1), 50);
  const events: GoogleCalendarEventSummary[] = [];
  const seen = new Set<string>();

  for (const connection of connections) {
    const result = await executeComposioTool({
      toolSlug: "GOOGLECALENDAR_EVENTS_LIST",
      userId: connection.composioUserId,
      connectedAccountId: connection.composioConnectedAccountId,
      arguments: {
        calendarId: "primary",
        timeMin: input.timeMin,
        timeMax: input.timeMax,
        q: input.textQuery ?? undefined,
        maxResults,
        singleEvents: true,
        orderBy: "startTime",
      },
    });
    if (!result.ok) continue;
    for (const item of extractList(result.data)) {
      const mapped = mapEvent(item);
      if (!mapped || seen.has(mapped.id)) continue;
      if (
        input.textQuery &&
        !mapped.summary.toLowerCase().includes(input.textQuery.toLowerCase())
      ) {
        continue;
      }
      seen.add(mapped.id);
      events.push(mapped);
    }
  }

  return { ok: true, events: events.slice(0, maxResults) };
}

export async function composioCreateCalendarEvent(input: {
  organizationId: string;
  userId: string;
  summary: string;
  startDateTime: string;
  endDateTime: string;
  description?: string;
  location?: string;
  attendeeEmails?: string[];
  addGoogleMeet?: boolean;
  timeZone?: string;
}): Promise<
  | { ok: true; event: GoogleCalendarEventSummary; meetLink: string | null }
  | { ok: false; error: string; needsConnect?: boolean }
> {
  const primary = await getPrimaryUserComposioConnection({
    organizationId: input.organizationId,
    userId: input.userId,
    toolkit: "googlecalendar",
  });
  if (!primary) {
    return {
      ok: false,
      needsConnect: true,
      error: "Google Calendar is not connected.",
    };
  }

  const result = await executeComposioTool({
    toolSlug: "GOOGLECALENDAR_CREATE_EVENT",
    userId: primary.composioUserId,
    connectedAccountId: primary.composioConnectedAccountId,
    arguments: {
      summary: input.summary,
      start_datetime: input.startDateTime,
      end_datetime: input.endDateTime,
      description: input.description,
      location: input.location,
      attendees: input.attendeeEmails?.map((email) => ({ email })),
      // Composio defaults create_meeting_room to true; only enable when requested.
      create_meeting_room: Boolean(input.addGoogleMeet),
      ...(input.timeZone ? { timezone: input.timeZone } : {}),
    },
  });

  if (!result.ok) {
    return {
      ok: false,
      error: result.error ?? "Failed to create calendar event.",
    };
  }

  const row = asRecord(result.data) ?? {};
  const nested =
    asRecord(row.response_data) ?? asRecord(row.data) ?? asRecord(row.event) ?? {};
  const mapped = mapEvent(result.data) ?? mapEvent(nested) ?? {
    id: pickString(row.id, nested.id) || "created",
    summary: input.summary,
    start: input.startDateTime,
    end: input.endDateTime,
    location: input.location ?? null,
    htmlLink: pickString(row.htmlLink, nested.htmlLink, nested.html_link) || null,
    attendeeCount: input.attendeeEmails?.length ?? 0,
  };

  const conference =
    asRecord(row.conferenceData) ??
    asRecord(row.conference_data) ??
    asRecord(nested.conferenceData) ??
    asRecord(nested.conference_data);
  const entryPoints = Array.isArray(conference?.entryPoints)
    ? (conference!.entryPoints as unknown[])
    : Array.isArray(conference?.entry_points)
      ? (conference!.entry_points as unknown[])
      : [];
  const entryUri = entryPoints
    .map((ep) => asRecord(ep))
    .find((ep) => ep && pickString(ep.uri, ep.entryPoint).startsWith("http"));
  const meetLink =
    pickString(
      row.hangout_link,
      row.hangoutLink,
      nested.hangout_link,
      nested.hangoutLink,
      entryUri?.uri,
      entryUri?.entryPoint,
    ) || null;

  return { ok: true, event: mapped, meetLink };
}

export async function composioUpdateCalendarEvent(input: {
  organizationId: string;
  userId: string;
  eventId: string;
  summary: string;
  startDateTime: string;
  endDateTime: string;
  description?: string;
  location?: string;
  attendeeEmails?: string[];
}): Promise<
  | { ok: true; event: GoogleCalendarEventSummary }
  | { ok: false; error: string; needsConnect?: boolean }
> {
  const primary = await getPrimaryUserComposioConnection({
    organizationId: input.organizationId,
    userId: input.userId,
    toolkit: "googlecalendar",
  });
  if (!primary) {
    return {
      ok: false,
      needsConnect: true,
      error: "Google Calendar is not connected.",
    };
  }

  const result = await executeComposioTool({
    toolSlug: "GOOGLECALENDAR_UPDATE_EVENT",
    userId: primary.composioUserId,
    connectedAccountId: primary.composioConnectedAccountId,
    arguments: {
      calendar_id: "primary",
      event_id: input.eventId,
      summary: input.summary,
      start_datetime: input.startDateTime,
      end_datetime: input.endDateTime,
      description: input.description,
      location: input.location,
      attendees: input.attendeeEmails?.map((email) => ({ email })),
    },
  });

  if (!result.ok) {
    return {
      ok: false,
      error: result.error ?? "Failed to update calendar event.",
    };
  }

  const mapped = mapEvent(result.data) ?? {
    id: input.eventId,
    summary: input.summary,
    start: input.startDateTime,
    end: input.endDateTime,
    location: input.location ?? null,
    htmlLink: null,
    attendeeCount: input.attendeeEmails?.length ?? 0,
  };
  return { ok: true, event: mapped };
}

export async function composioDeleteCalendarEvent(input: {
  organizationId: string;
  userId: string;
  eventId: string;
}): Promise<{ ok: true } | { ok: false; error: string; needsConnect?: boolean }> {
  const primary = await getPrimaryUserComposioConnection({
    organizationId: input.organizationId,
    userId: input.userId,
    toolkit: "googlecalendar",
  });
  if (!primary) {
    return {
      ok: false,
      needsConnect: true,
      error: "Google Calendar is not connected.",
    };
  }

  const result = await executeComposioTool({
    toolSlug: "GOOGLECALENDAR_DELETE_EVENT",
    userId: primary.composioUserId,
    connectedAccountId: primary.composioConnectedAccountId,
    arguments: {
      calendar_id: "primary",
      event_id: input.eventId,
    },
  });

  if (!result.ok) {
    const message = result.error ?? "";
    if (/not found|404|410/i.test(message)) {
      return { ok: true };
    }
    return {
      ok: false,
      error: result.error ?? "Failed to delete calendar event.",
    };
  }
  return { ok: true };
}
