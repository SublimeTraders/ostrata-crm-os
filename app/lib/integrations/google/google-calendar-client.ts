import {
  composioCreateCalendarEvent,
  composioDeleteCalendarEvent,
  composioListCalendarEvents,
  composioUpdateCalendarEvent,
} from "@/lib/integrations/composio/adapters/calendar";

export type GoogleCalendarEventSummary = {
  id: string;
  summary: string;
  start: string;
  end: string;
  location: string | null;
  htmlLink: string | null;
  attendeeCount: number;
};

export type GoogleCalendarCreatedEvent = {
  id: string;
  summary: string;
  start: string;
  end: string;
  htmlLink: string | null;
  meetLink: string | null;
};

export async function listUserGoogleCalendarEvents(input: {
  organizationId: string;
  userId: string;
  timeMin: string;
  timeMax: string;
  textQuery?: string;
  maxResults?: number;
}): Promise<
  | { ok: true; events: GoogleCalendarEventSummary[] }
  | { ok: false; error: string; needsConnect?: boolean; needsScopeUpgrade?: boolean }
> {
  return composioListCalendarEvents(input);
}

export async function createUserGoogleCalendarEvent(input: {
  organizationId: string;
  userId: string;
  summary: string;
  startDateTime: string;
  endDateTime: string;
  timeZone?: string;
  description?: string;
  location?: string;
  attendeeEmails?: string[];
  addGoogleMeet?: boolean;
}): Promise<
  | { ok: true; event: GoogleCalendarCreatedEvent }
  | {
      ok: false;
      error: string;
      needsConnect?: boolean;
      needsScopeUpgrade?: boolean;
    }
> {
  const created = await composioCreateCalendarEvent(input);
  if (!created.ok) return created;
  return {
    ok: true,
    event: {
      id: created.event.id,
      summary: created.event.summary,
      start: created.event.start,
      end: created.event.end,
      htmlLink: created.event.htmlLink,
      meetLink: created.meetLink,
    },
  };
}

export async function updateUserGoogleCalendarEvent(input: {
  organizationId: string;
  userId: string;
  eventId: string;
  summary: string;
  startDateTime: string;
  endDateTime: string;
  timeZone?: string;
  description?: string;
  location?: string;
  meetingLink?: string;
  attendeeEmails?: string[];
}): Promise<
  | { ok: true; event: GoogleCalendarCreatedEvent }
  | {
      ok: false;
      error: string;
      needsConnect?: boolean;
      needsScopeUpgrade?: boolean;
    }
> {
  const meetingLink = input.meetingLink?.trim() || undefined;
  const baseDescription = input.description?.trim() || "";
  const description =
    meetingLink && !baseDescription.includes(meetingLink)
      ? [baseDescription, `Join: ${meetingLink}`].filter(Boolean).join("\n\n")
      : baseDescription || undefined;
  const location =
    meetingLink?.startsWith("http") ? meetingLink : input.location?.trim() || undefined;

  const updated = await composioUpdateCalendarEvent({
    organizationId: input.organizationId,
    userId: input.userId,
    eventId: input.eventId,
    summary: input.summary,
    startDateTime: input.startDateTime,
    endDateTime: input.endDateTime,
    description,
    location,
    attendeeEmails: input.attendeeEmails,
  });
  if (!updated.ok) return updated;
  return {
    ok: true,
    event: {
      id: updated.event.id,
      summary: updated.event.summary,
      start: updated.event.start,
      end: updated.event.end,
      htmlLink: updated.event.htmlLink,
      meetLink: meetingLink ?? null,
    },
  };
}

export async function deleteUserGoogleCalendarEvent(input: {
  organizationId: string;
  userId: string;
  eventId: string;
}): Promise<
  | { ok: true }
  | { ok: false; error: string; needsConnect?: boolean; needsScopeUpgrade?: boolean }
> {
  const eventId = input.eventId.trim();
  if (!eventId) return { ok: true };
  return composioDeleteCalendarEvent({
    organizationId: input.organizationId,
    userId: input.userId,
    eventId,
  });
}
