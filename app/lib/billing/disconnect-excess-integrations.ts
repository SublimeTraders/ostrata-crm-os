import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

import { workspaceHasProSeat } from "@/lib/billing/plan-entitlements";
import { listUserComposioConnections } from "@/lib/integrations/composio/user-connections";
import { listWorkspaceComposioDriveConnections } from "@/lib/integrations/composio/workspace-drive-connections";

/**
 * After PRO cancel: disconnect accounts beyond Free caps.
 * Free: 1 email (gmail OR outlook), 1 calendar, 1 Drive.
 */
export async function disconnectExcessIntegrationsOnCancel(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ disconnected: number }> {
  if (await workspaceHasProSeat(supabase, organizationId)) {
    return { disconnected: 0 };
  }

  let disconnected = 0;
  const nowIso = new Date().toISOString();

  const { data: members } = await supabase
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organizationId);

  for (const member of members ?? []) {
    const userId = member.user_id as string;
    const connections = await listUserComposioConnections({
      organizationId,
      userId,
    });

    const calendars = connections.filter((c) => c.toolkit === "googlecalendar");
    const emails = connections.filter(
      (c) => c.toolkit === "gmail" || c.toolkit === "outlook",
    );

    // Keep earliest calendar; revoke the rest.
    const calendarsToDrop = calendars.slice(1);
    // Keep earliest email (gmail or outlook); revoke the rest.
    const emailsToDrop = emails.slice(1);

    for (const row of [...calendarsToDrop, ...emailsToDrop]) {
      const { error } = await supabase
        .from("user_composio_connections")
        .update({ status: "revoked", updated_at: nowIso })
        .eq("id", row.id);
      if (!error) disconnected += 1;
    }
  }

  const drives = await listWorkspaceComposioDriveConnections(organizationId);
  for (const drive of drives.slice(1)) {
    const { error } = await supabase
      .from("workspace_composio_drive_connections")
      .update({ status: "revoked", updated_at: nowIso })
      .eq("id", drive.id);
    if (!error) disconnected += 1;
  }

  return { disconnected };
}
