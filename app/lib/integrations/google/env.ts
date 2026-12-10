export const GOOGLE_DRIVE_READONLY_SCOPE =
  "https://www.googleapis.com/auth/drive.readonly";
/** Read/write events on calendars the user can access (create meetings, list, update). */
export const GOOGLE_CALENDAR_EVENTS_SCOPE =
  "https://www.googleapis.com/auth/calendar.events";
/** Inbox and message read. */
export const GOOGLE_GMAIL_READONLY_SCOPE =
  "https://www.googleapis.com/auth/gmail.readonly";
/** Send mail (including replies). */
export const GOOGLE_GMAIL_SEND_SCOPE =
  "https://www.googleapis.com/auth/gmail.send";
/** Legacy grant: read + send + labels. Still accepted on stored tokens. */
export const GOOGLE_GMAIL_MODIFY_SCOPE =
  "https://www.googleapis.com/auth/gmail.modify";
export const GOOGLE_USERINFO_EMAIL_SCOPE =
  "https://www.googleapis.com/auth/userinfo.email";

export type GoogleIntegrationFlow = "workspace" | "calendar";

export function isGoogleIntegrationsConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_INTEGRATIONS_CLIENT_ID?.trim() &&
      process.env.GOOGLE_INTEGRATIONS_CLIENT_SECRET?.trim() &&
      process.env.INTEGRATION_TOKEN_ENCRYPTION_KEY?.trim(),
  );
}

export function getGoogleIntegrationsClientId(): string {
  const id = process.env.GOOGLE_INTEGRATIONS_CLIENT_ID?.trim();
  if (!id) {
    throw new Error("GOOGLE_INTEGRATIONS_CLIENT_ID is not configured.");
  }
  return id;
}

export function getGoogleIntegrationsClientSecret(): string {
  const secret = process.env.GOOGLE_INTEGRATIONS_CLIENT_SECRET?.trim();
  if (!secret) {
    throw new Error("GOOGLE_INTEGRATIONS_CLIENT_SECRET is not configured.");
  }
  return secret;
}

export function scopesForFlow(flow: GoogleIntegrationFlow): string[] {
  if (flow === "workspace") {
    return [GOOGLE_DRIVE_READONLY_SCOPE, GOOGLE_USERINFO_EMAIL_SCOPE];
  }
  return [
    GOOGLE_CALENDAR_EVENTS_SCOPE,
    GOOGLE_GMAIL_READONLY_SCOPE,
    GOOGLE_GMAIL_SEND_SCOPE,
    GOOGLE_USERINFO_EMAIL_SCOPE,
  ];
}
