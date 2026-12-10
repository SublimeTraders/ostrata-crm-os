import type { SupabaseClient } from "@supabase/supabase-js";

export const WORKSPACE_NOTIFICATION_TYPE = {
  importJob: "import_job",
  exportJob: "export_job",
  aiFieldBatch: "ai_field_batch",
  taskReminder: "task_reminder",
  platform: "platform",
} as const;

export type WorkspaceNotificationType =
  (typeof WORKSPACE_NOTIFICATION_TYPE)[keyof typeof WORKSPACE_NOTIFICATION_TYPE];

export type WorkspaceNotificationItem = {
  id: string;
  title: string;
  body: string;
  type: string;
  readAt: string | null;
  createdAt: string;
  metadata: Record<string, unknown>;
};

function mapNotificationRow(row: Record<string, unknown>): WorkspaceNotificationItem {
  return {
    id: row.id as string,
    title: row.title as string,
    body: (row.body as string) ?? "",
    type: row.type as string,
    readAt: (row.read_at as string | null) ?? null,
    createdAt: row.created_at as string,
    metadata:
      row.metadata && typeof row.metadata === "object"
        ? (row.metadata as Record<string, unknown>)
        : {},
  };
}

export async function createWorkspaceNotification(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    type: string;
    title: string;
    body: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await supabase.from("workspace_notifications").insert({
    organization_id: input.organizationId,
    user_id: input.userId,
    type: input.type,
    title: input.title,
    body: input.body,
    metadata: input.metadata ?? {},
  });

  if (error) {
    if (error.code === "23505") {
      return;
    }
    console.error("[workspace-notifications] create", error);
  }
}

export async function hasWorkspaceNotificationForJob(
  supabase: SupabaseClient,
  input: {
    userId: string;
    type: string;
    jobId: string;
  },
): Promise<boolean> {
  const { data, error } = await supabase
    .from("workspace_notifications")
    .select("id")
    .eq("user_id", input.userId)
    .eq("type", input.type)
    .contains("metadata", { jobId: input.jobId })
    .limit(1)
    .maybeSingle();

  if (error) {
    console.error("[workspace-notifications] has job", error);
    return false;
  }

  return Boolean(data);
}

export async function createWorkspaceNotificationsFanOut(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userIds: string[];
    type: string;
    title: string;
    body: string;
    metadata?: Record<string, unknown>;
  },
): Promise<{ inserted: number }> {
  if (input.userIds.length === 0) {
    return { inserted: 0 };
  }

  const rows = input.userIds.map((userId) => ({
    organization_id: input.organizationId,
    user_id: userId,
    type: input.type,
    title: input.title,
    body: input.body,
    metadata: input.metadata ?? {},
  }));

  const { error, count } = await supabase
    .from("workspace_notifications")
    .insert(rows, { count: "exact" });

  if (error) {
    console.error("[workspace-notifications] fan-out", error);
    return { inserted: 0 };
  }

  return { inserted: count ?? rows.length };
}

export async function listNotificationsForUser(
  supabase: SupabaseClient,
  userId: string,
  options?: {
    limit?: number;
    unreadOnly?: boolean;
  },
): Promise<WorkspaceNotificationItem[]> {
  const limit = options?.limit ?? 50;
  let query = supabase
    .from("workspace_notifications")
    .select("id, title, body, type, read_at, created_at, metadata")
    .eq("user_id", userId);

  if (options?.unreadOnly) {
    query = query.is("read_at", null);
  }

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[workspace-notifications] list", error);
    return [];
  }

  return (data ?? []).map((row) => mapNotificationRow(row as Record<string, unknown>));
}

/** @deprecated Prefer listNotificationsForUser — kept for import/export banners. */
export async function listUnreadNotificationsForUser(
  supabase: SupabaseClient,
  userId: string,
  options?: {
    limit?: number;
    types?: WorkspaceNotificationType[];
  },
): Promise<WorkspaceNotificationItem[]> {
  const limit = options?.limit ?? 10;
  let query = supabase
    .from("workspace_notifications")
    .select("id, title, body, type, read_at, created_at, metadata")
    .eq("user_id", userId)
    .is("read_at", null);

  if (options?.types && options.types.length > 0) {
    query = query.in("type", options.types);
  }

  const { data, error } = await query
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[workspace-notifications] list", error);
    return [];
  }

  return (data ?? []).map((row) => mapNotificationRow(row as Record<string, unknown>));
}

export async function countUnreadNotificationsForUser(
  supabase: SupabaseClient,
  userId: string,
): Promise<number> {
  const { count, error } = await supabase
    .from("workspace_notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .is("read_at", null);

  if (error) {
    console.error("[workspace-notifications] count", error);
    return 0;
  }

  return count ?? 0;
}

export async function markNotificationRead(
  supabase: SupabaseClient,
  userId: string,
  notificationId: string,
): Promise<void> {
  const { error } = await supabase
    .from("workspace_notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("user_id", userId);

  if (error) {
    console.error("[workspace-notifications] mark read", error);
  }
}

export async function deleteNotificationForUser(
  supabase: SupabaseClient,
  userId: string,
  notificationId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error, count } = await supabase
    .from("workspace_notifications")
    .delete({ count: "exact" })
    .eq("id", notificationId)
    .eq("user_id", userId);

  if (error) {
    console.error("[workspace-notifications] delete", error);
    return { ok: false, error: error.message };
  }

  if (count === 0) {
    return { ok: false, error: "Notification not found or not deletable" };
  }

  return { ok: true };
}

export async function deleteAllNotificationsForUser(
  supabase: SupabaseClient,
  userId: string,
): Promise<{ ok: true; deleted: number } | { ok: false; error: string }> {
  const { error, count } = await supabase
    .from("workspace_notifications")
    .delete({ count: "exact" })
    .eq("user_id", userId);

  if (error) {
    console.error("[workspace-notifications] delete all", error);
    return { ok: false, error: error.message };
  }

  return { ok: true, deleted: count ?? 0 };
}
