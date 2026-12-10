import "server-only";

import {
  getPrimaryUserComposioConnection,
  listUserComposioConnections,
} from "@/lib/integrations/composio/user-connections";

export type UserGoogleCalendarConnectionStatus = {
  status: "connected" | "disconnected" | "error";
  googleAccountEmail: string | null;
  connectedAt: string | null;
  lastApiAt: string | null;
  lastError: string | null;
  scopes: string[];
  hasWriteScope: boolean;
  hasGmailScope: boolean;
  hasGmailReadScope: boolean;
};

/** Personal Calendar/Gmail status via Composio (legacy OAuth removed). */
export async function getUserGoogleCalendarConnectionStatus(
  organizationId: string,
  userId: string,
): Promise<UserGoogleCalendarConnectionStatus> {
  const [gmail, calendar] = await Promise.all([
    listUserComposioConnections({
      organizationId,
      userId,
      toolkit: "gmail",
    }),
    listUserComposioConnections({
      organizationId,
      userId,
      toolkit: "googlecalendar",
    }),
  ]);

  const connected = gmail.length > 0 || calendar.length > 0;
  if (!connected) {
    return {
      status: "disconnected",
      googleAccountEmail: null,
      connectedAt: null,
      lastApiAt: null,
      lastError: null,
      scopes: [],
      hasWriteScope: false,
      hasGmailScope: false,
      hasGmailReadScope: false,
    };
  }

  const primaryGmail =
    (await getPrimaryUserComposioConnection({
      organizationId,
      userId,
      toolkit: "gmail",
    })) ?? gmail[0];
  const primaryCalendar =
    (await getPrimaryUserComposioConnection({
      organizationId,
      userId,
      toolkit: "googlecalendar",
    })) ?? calendar[0];

  return {
    status: "connected",
    googleAccountEmail:
      primaryGmail?.accountEmail ?? primaryCalendar?.accountEmail ?? null,
    connectedAt: primaryGmail?.connectedAt ?? primaryCalendar?.connectedAt ?? null,
    lastApiAt: null,
    lastError: null,
    scopes: [],
    hasWriteScope: calendar.length > 0,
    hasGmailScope: gmail.length > 0,
    hasGmailReadScope: gmail.length > 0,
  };
}

export function calendarConnectionHasWriteScope(_scopes: string[]): boolean {
  return true;
}

export function calendarConnectionHasGmailScope(_scopes: string[]): boolean {
  return true;
}

export function calendarConnectionHasGmailReadScope(_scopes: string[]): boolean {
  return true;
}
