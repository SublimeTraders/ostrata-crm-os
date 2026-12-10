"use server";

import { getLocale } from "next-intl/server";

import {
  countUnreadNotificationsForUser,
  deleteAllNotificationsForUser,
  deleteNotificationForUser,
  listNotificationsForUser,
} from "@/lib/notifications/workspace-notifications";
import { processDueTaskRemindersForAssignee } from "@/lib/notifications/task-reminders";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export async function listWorkspaceNotificationsAction(limit = 50) {
  const membership = await requireWorkspaceMembership();
  const locale = await getLocale();
  // Service role: insert notifications + stamp reminder_sent_at (user RLS cannot).
  try {
    await processDueTaskRemindersForAssignee(
      createServiceRoleClient(),
      membership.userId,
      { locale },
    );
  } catch (err) {
    console.error("[notifications] process due task reminders", err);
  }

  const supabase = await createClient();
  const items = await listNotificationsForUser(supabase, membership.userId, { limit });
  const unreadCount = await countUnreadNotificationsForUser(supabase, membership.userId);
  return { ok: true as const, items, unreadCount };
}

export async function deleteWorkspaceNotificationAction(notificationId: string) {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const result = await deleteNotificationForUser(supabase, membership.userId, notificationId);
  if (!result.ok) {
    return { ok: false as const, error: result.error };
  }
  return { ok: true as const };
}

export async function clearAllWorkspaceNotificationsAction() {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const result = await deleteAllNotificationsForUser(supabase, membership.userId);
  if (!result.ok) {
    return { ok: false as const, error: result.error };
  }
  return { ok: true as const, deleted: result.deleted };
}
