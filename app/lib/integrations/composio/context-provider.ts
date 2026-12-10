import "server-only";

import {
  listUserComposioConnections,
} from "./user-connections";
import { listWorkspaceComposioDriveConnections } from "./workspace-drive-connections";

/** Google integrations always go through Composio (legacy OAuth removed). */
export async function shouldUseComposioForGoogle(
  _organizationId: string,
): Promise<boolean> {
  return true;
}

export async function buildComposioConnectionContext(input: {
  organizationId: string;
  userId: string;
}): Promise<string> {
  const { memberHasProSeat } = await import("@/lib/billing/plan-entitlements");
  const { createServiceRoleClient } = await import(
    "@/lib/supabase/service-role"
  );
  const service = createServiceRoleClient();
  const canUseDriveContext = await memberHasProSeat(
    service,
    input.organizationId,
    input.userId,
  );

  const [gmail, calendar, outlook, drives] = await Promise.all([
    listUserComposioConnections({
      organizationId: input.organizationId,
      userId: input.userId,
      toolkit: "gmail",
    }),
    listUserComposioConnections({
      organizationId: input.organizationId,
      userId: input.userId,
      toolkit: "googlecalendar",
    }),
    listUserComposioConnections({
      organizationId: input.organizationId,
      userId: input.userId,
      toolkit: "outlook",
    }),
    canUseDriveContext
      ? listWorkspaceComposioDriveConnections(input.organizationId)
      : Promise.resolve([]),
  ]);

  const lines: string[] = [
    "## Google & Outlook integrations (Personal space → Connect for mail/calendar; Setup → Integrations → Google for Drive)",
    "",
    "## Connected accounts (this user — Personal space → Connect)",
  ];

  const formatAccounts = (
    label: string,
    rows: {
      accountEmail: string | null;
      composioConnectedAccountId: string;
      isPrimary: boolean;
    }[],
  ) => {
    if (rows.length === 0) {
      lines.push(`- ${label}: **not connected**`);
      return;
    }
    for (const row of rows) {
      const email = row.accountEmail ?? row.composioConnectedAccountId;
      const primary = row.isPrimary ? " (primary — send/write)" : "";
      lines.push(`- ${label}: **${email}**${primary}`);
    }
  };

  formatAccounts("Gmail", gmail);
  formatAccounts("Google Calendar", calendar);
  formatAccounts("Outlook", outlook);

  lines.push("", "## Google Drive (workspace — admin Setup → Integrations → Google)");
  if (!canUseDriveContext) {
    lines.push(
      "- Drive RAG/context: **requires a PRO (paid) seat for this user**. Do not use Drive search tools. Suggest upgrading their seat.",
    );
  } else if (drives.length === 0) {
    lines.push(
      "- Drive: **not connected**. Tell the user an admin must connect under **Setup → Integrations → Google**.",
    );
  } else {
    for (const row of drives) {
      const email = row.accountEmail ?? row.composioConnectedAccountId;
      lines.push(`- Drive: **${email}**`);
    }
    lines.push(
      "- Connected Drive accounts (max two) are indexed and searched together. Drive questions → call **search_google_drive** or GOOGLEDRIVE_* tools. Never claim you cannot access Drive when connected.",
    );
  }

  return lines.join("\n");
}
