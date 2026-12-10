export const EVENTS_OBJECT_NAME = "Events" as const;

export const EVENT_SUBJECT_FIELD = "subject" as const;
export const EVENT_START_DATETIME_FIELD = "start_datetime" as const;
export const EVENT_END_DATETIME_FIELD = "end_datetime" as const;
export const EVENT_DESCRIPTION_FIELD = "description" as const;
export const EVENT_MEETING_LINK_FIELD = "meeting_link" as const;
/** Google Calendar API event id (primary calendar); set when synced. */
export const EVENT_GOOGLE_CALENDAR_EVENT_ID_FIELD = "google_calendar_event_id" as const;

/** Hidden in Pilot record UI — integration metadata only. */
export const EVENTS_PILOT_HIDDEN_FIELD_API_NAMES = new Set<string>([
  EVENT_GOOGLE_CALENDAR_EVENT_ID_FIELD,
]);
export const EVENT_LOCATION_FIELD = "location" as const;
export const EVENT_CONTACT_FIELD = "contact" as const;

/** Default meeting length when end datetime is omitted (30 minutes). */
export const DEFAULT_EVENT_DURATION_MS = 30 * 60 * 1000;
