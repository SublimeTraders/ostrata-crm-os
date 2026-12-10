"use client";

/**
 * Soft navigation posts Server Actions to the *current* URL. Connect status
 * loaders may still be in flight after leaving Connect, so those actions must
 * be registered on every personal-space route (MCP, Settings, …).
 */
import {
  getUserGoogleCalendarStatusAction,
  getUserTelegramStatusAction,
} from "@/app/[locale]/dashboard/(configure)/integrations/actions";
import {
  getComposioConfiguredAction,
  listUserComposioConnectionsAction,
} from "@/app/[locale]/dashboard/(configure)/integrations/composio-actions";

void getUserGoogleCalendarStatusAction;
void getUserTelegramStatusAction;
void getComposioConfiguredAction;
void listUserComposioConnectionsAction;

export function PersonalServerActionRegistry() {
  return null;
}
