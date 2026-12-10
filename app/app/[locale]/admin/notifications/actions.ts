"use server";

import { requirePlatformAdminPage } from "@/lib/admin/require-platform-admin";
import {
  createWorkspaceNotificationsFanOut,
  WORKSPACE_NOTIFICATION_TYPE,
} from "@/lib/notifications/workspace-notifications";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type BroadcastNotificationsResult =
  | { ok: true; organizations: number; recipients: number }
  | { ok: false; error: string };

export async function broadcastPlatformNotificationsAction(input: {
  title: string;
  body: string;
  linkUrl?: string;
  linkText?: string;
  target: "all" | "selected";
  organizationIds: string[];
}): Promise<BroadcastNotificationsResult> {
  await requirePlatformAdminPage("communications");

  const title = input.title.trim();
  const body = input.body.trim();
  const linkUrl = input.linkUrl?.trim() ?? "";
  const linkText = input.linkText?.trim() ?? "";
  if (!title) {
    return { ok: false, error: "Title is required." };
  }

  if (linkUrl) {
    const ok =
      linkUrl.startsWith("/") ||
      /^https?:\/\//i.test(linkUrl);
    if (!ok) {
      return {
        ok: false,
        error: "Link must be a relative path (starts with /) or an http(s) URL.",
      };
    }
  }

  if (linkText && !linkUrl) {
    return { ok: false, error: "Add a link URL when providing link text." };
  }

  const supabase = createServiceRoleClient();
  const broadcastId = crypto.randomUUID();

  let orgIds = input.organizationIds;
  if (input.target === "all") {
    const { data, error } = await supabase.from("organizations").select("id").eq("is_active", true);
    if (error) {
      return { ok: false, error: error.message };
    }
    orgIds = (data ?? []).map((row) => row.id as string);
  }

  if (orgIds.length === 0) {
    return { ok: false, error: "Select at least one workspace." };
  }

  let recipients = 0;
  for (const organizationId of orgIds) {
    const { data: members, error } = await supabase
      .from("organization_members")
      .select("user_id")
      .eq("organization_id", organizationId);

    if (error) {
      console.error("[admin-notifications] members", error);
      continue;
    }

    const userIds = [...new Set((members ?? []).map((row) => row.user_id as string))];
    const result = await createWorkspaceNotificationsFanOut(supabase, {
      organizationId,
      userIds,
      type: WORKSPACE_NOTIFICATION_TYPE.platform,
      title,
      body,
      metadata: {
        source: "platform",
        broadcastId,
        ...(linkUrl
          ? {
              href: linkUrl,
              linkText: linkText || undefined,
            }
          : {}),
      },
    });
    recipients += result.inserted;
  }

  return { ok: true, organizations: orgIds.length, recipients };
}
