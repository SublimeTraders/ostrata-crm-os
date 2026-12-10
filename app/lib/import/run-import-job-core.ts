import type { SupabaseClient } from "@supabase/supabase-js";

import {
  getImportJobById,
  markImportJobFailed,
  markImportJobRunning,
  markImportJobSucceeded,
} from "@/lib/import/import-jobs";
import { processImportJob } from "@/lib/import/process-import-job";
import type { ImportResultSummary } from "@/lib/import/types";
import {
  normalizeNotificationLocale,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";
import { getImportNotificationCopy } from "@/lib/notifications/import-notification-copy";
import { createWorkspaceNotification, WORKSPACE_NOTIFICATION_TYPE } from "@/lib/notifications/workspace-notifications";

export async function executeImportJob(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    jobId: string;
    locale?: NotificationLocale | string | null;
  },
): Promise<{ ok: true; summary: ImportResultSummary } | { ok: false; error: string }> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = getImportNotificationCopy(locale);
  const loaded = await getImportJobById(supabase, input.organizationId, input.jobId);
  if (!loaded) {
    return { ok: false, error: "Import job not found." };
  }

  if (loaded.job.status !== "validated") {
    return { ok: false, error: "Validate the import before running it." };
  }

  if (!loaded.validationResult?.ok) {
    return { ok: false, error: "Import has validation errors." };
  }

  await markImportJobRunning(supabase, input.jobId);

  const result = await processImportJob(supabase, {
    organizationId: input.organizationId,
    userId: input.userId,
    primarySchemaId: loaded.job.primarySchemaId,
    duplicateMode: loaded.job.duplicateMode,
    parsed: loaded.parsed,
    config: loaded.config,
  });

  if (!result.ok) {
    await markImportJobFailed(supabase, input.jobId, result.error);
    await createWorkspaceNotification(supabase, {
      organizationId: input.organizationId,
      userId: input.userId,
      type: WORKSPACE_NOTIFICATION_TYPE.importJob,
      title: copy.failedTitle,
      body: result.error,
      metadata: { jobId: input.jobId },
    });
    return result;
  }

  await markImportJobSucceeded(supabase, input.jobId, result.summary);
  await createWorkspaceNotification(supabase, {
    organizationId: input.organizationId,
    userId: input.userId,
    type: WORKSPACE_NOTIFICATION_TYPE.importJob,
    title: copy.completedTitle,
    body: copy.completedBody(result.summary),
    metadata: { jobId: input.jobId, summary: result.summary },
  });

  return result;
}
