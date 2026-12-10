/** Recorded in PilotMessage.toolCalls after Google tool execution. */
export const PILOT_GOOGLE_TOOL_NAMES = {
  calendarList: "google_calendar",
  calendarCreate: "google_calendar_create",
  calendarDelete: "google_calendar_delete",
  calendarUpdate: "google_calendar_update",
  gmailList: "gmail_list",
  gmailRead: "gmail_read",
  gmailSend: "gmail_send",
  gmailContactHistory: "gmail_contact_history",
  driveSearch: "google_drive",
  driveRead: "google_drive_read",
} as const;

export type PilotGoogleToolCallName =
  (typeof PILOT_GOOGLE_TOOL_NAMES)[keyof typeof PILOT_GOOGLE_TOOL_NAMES];
