import type { SupabaseClient } from "@supabase/supabase-js";

import { wallTimeToInstant } from "@/lib/dates/timezone";
import {
  normalizeNotificationLocale,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";
import { getTaskReminderNotificationCopy } from "@/lib/notifications/task-reminder-notification-copy";
import {
  createWorkspaceNotification,
  WORKSPACE_NOTIFICATION_TYPE,
} from "@/lib/notifications/workspace-notifications";
import { getResolvedMemberTimezone } from "@/lib/workspace/member-timezone";
import {
  ASSIGNEE_FIELD_API_NAME,
  REMINDER_AT_FIELD_API_NAME,
  REMINDER_SENT_AT_FIELD_API_NAME,
  SET_REMINDER_FIELD_API_NAME,
} from "@/lib/workspace/users-schema";

/** Locale-agnostic Operations deep link (next-intl localizes on navigate). */
export function buildTaskReminderHref(schemaId: string, recordId: string): string {
  const params = new URLSearchParams({ schemaId, recordId });
  return `/dashboard/operations?${params.toString()}`;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isCheckboxTrue(value: unknown): boolean {
  if (value === true) return true;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    return normalized === "true" || normalized === "1" || normalized === "yes";
  }
  return false;
}

function reminderInstant(reminderAt: string, timeZone: string): Date | null {
  const trimmed = reminderAt.trim();
  if (!trimmed) return null;

  // datetime-local values are wall times without offset — interpret in member TZ.
  const fromWall = wallTimeToInstant(trimmed, timeZone);
  if (fromWall) return fromWall;

  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? new Date(parsed) : null;
}

/**
 * True when we already notified for this reminder occurrence.
 * If the user reschedules `reminder_at` to a later wall time after a prior send,
 * `reminder_sent_at` stays set — treat that as a new occurrence so it can fire again.
 */
function alreadyNotifiedForReminder(
  reminderAt: string,
  reminderSentAt: string,
  timeZone: string,
): boolean {
  const sentMs = Date.parse(reminderSentAt.trim());
  if (!Number.isFinite(sentMs)) return Boolean(reminderSentAt.trim());

  const dueAt = reminderInstant(reminderAt, timeZone);
  if (!dueAt) return true;

  return sentMs >= dueAt.getTime();
}

type TaskSchemaRow = {
  id: string;
  org_id: string;
  api_name: string | null;
  name: string;
};

async function loadTaskSchemas(supabase: SupabaseClient): Promise<TaskSchemaRow[]> {
  const { data, error } = await supabase
    .from("custom_object_schemas")
    .select("id, org_id, api_name, name")
    .or("api_name.eq.tasks,name.eq.Tasks,name.eq.Taches,name.eq.Tâches");

  if (error) {
    console.error("[task-reminders] schemas", error);
    return [];
  }

  return (data ?? []) as TaskSchemaRow[];
}

async function notifyDueTask(input: {
  supabase: SupabaseClient;
  orgId: string;
  schemaId: string;
  recordId: string;
  recordName: string;
  customData: Record<string, unknown>;
  assigneeId: string;
  now: Date;
  locale: NotificationLocale;
}): Promise<"notified" | "skipped" | "error"> {
  const timeZone = await getResolvedMemberTimezone(
    input.supabase,
    input.orgId,
    input.assigneeId,
  );
  const reminderAt = asString(input.customData[REMINDER_AT_FIELD_API_NAME]);
  const dueAt = reminderInstant(reminderAt, timeZone);
  if (!dueAt || dueAt.getTime() > input.now.getTime()) {
    return "skipped";
  }

  const recordName = asString(input.recordName) || (input.locale === "fr" ? "Tâche" : "Task");
  const copy = getTaskReminderNotificationCopy(input.locale);
  const href = buildTaskReminderHref(input.schemaId, input.recordId);
  const nowIso = input.now.toISOString();

  try {
    await createWorkspaceNotification(input.supabase, {
      organizationId: input.orgId,
      userId: input.assigneeId,
      type: WORKSPACE_NOTIFICATION_TYPE.taskReminder,
      title: copy.title,
      body: copy.body(recordName),
      metadata: {
        href,
        recordId: input.recordId,
        schemaId: input.schemaId,
        recordName,
        source: "task_reminder",
      },
    });

    const nextData = {
      ...input.customData,
      [REMINDER_SENT_AT_FIELD_API_NAME]: nowIso,
    };
    const { error: updateError } = await input.supabase
      .from("custom_records")
      .update({ custom_data: nextData })
      .eq("id", input.recordId)
      .eq("org_id", input.orgId);

    if (updateError) {
      console.error("[task-reminders] stamp sent", updateError);
      return "error";
    }
    return "notified";
  } catch (err) {
    console.error("[task-reminders] notify", err);
    return "error";
  }
}

/**
 * Find due task reminders and create in-app notifications for assignees.
 * Pass `assigneeUserId` to only process that user's assigned tasks (bell/list path).
 */
export async function processTaskReminders(
  supabase: SupabaseClient,
  options?: { assigneeUserId?: string; locale?: NotificationLocale | string | null },
): Promise<{ processed: number; notified: number; errors: number }> {
  const now = new Date();
  const locale = normalizeNotificationLocale(options?.locale);
  const taskSchemas = await loadTaskSchemas(supabase);
  if (taskSchemas.length === 0) {
    return { processed: 0, notified: 0, errors: 0 };
  }

  let processed = 0;
  let notified = 0;
  let errors = 0;

  for (const schema of taskSchemas) {
    const orgId = schema.org_id;
    const schemaId = schema.id;

    let query = supabase
      .from("custom_records")
      .select("id, name, custom_data")
      .eq("org_id", orgId)
      .eq("schema_id", schemaId)
      .is("deleted_at", null);

    if (options?.assigneeUserId) {
      query = query.contains("custom_data", {
        [ASSIGNEE_FIELD_API_NAME]: options.assigneeUserId,
      });
    }

    const { data: records, error: recordsError } = await query;

    if (recordsError) {
      console.error("[task-reminders] records", recordsError);
      errors += 1;
      continue;
    }

    for (const row of records ?? []) {
      const customData =
        row.custom_data && typeof row.custom_data === "object" && !Array.isArray(row.custom_data)
          ? (row.custom_data as Record<string, unknown>)
          : {};

      if (!isCheckboxTrue(customData[SET_REMINDER_FIELD_API_NAME])) {
        continue;
      }

      const reminderAt = asString(customData[REMINDER_AT_FIELD_API_NAME]);
      if (!reminderAt) {
        continue;
      }

      const assigneeId = asString(customData[ASSIGNEE_FIELD_API_NAME]);
      if (!assigneeId) continue;
      if (options?.assigneeUserId && assigneeId !== options.assigneeUserId) {
        continue;
      }

      const reminderSentAt = asString(customData[REMINDER_SENT_AT_FIELD_API_NAME]);
      if (reminderSentAt) {
        const timeZone = await getResolvedMemberTimezone(supabase, orgId, assigneeId);
        if (alreadyNotifiedForReminder(reminderAt, reminderSentAt, timeZone)) {
          continue;
        }
      }

      processed += 1;
      const result = await notifyDueTask({
        supabase,
        orgId,
        schemaId,
        recordId: row.id as string,
        recordName: asString(row.name),
        customData,
        assigneeId,
        now,
        locale,
      });

      if (result === "notified") {
        notified += 1;
      } else if (result === "error") {
        errors += 1;
      } else {
        // Not due yet — don't count as processed for metrics clarity
        processed -= 1;
      }
    }
  }

  return { processed, notified, errors };
}

/** Process due reminders for one assignee (used when opening/polling the bell). */
export async function processDueTaskRemindersForAssignee(
  supabase: SupabaseClient,
  assigneeUserId: string,
  options?: { locale?: NotificationLocale | string | null },
): Promise<{ processed: number; notified: number; errors: number }> {
  return processTaskReminders(supabase, {
    assigneeUserId,
    locale: options?.locale,
  });
}

export const __testOnly = {
  isCheckboxTrue,
  reminderInstant,
  alreadyNotifiedForReminder,
};
