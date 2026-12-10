import type { SupabaseClient } from "@supabase/supabase-js";

import {
  getAiFieldBatchJobById,
  getAiFieldBatchJobStatusOnly,
  markAiFieldBatchJobFailed,
  markAiFieldBatchJobRunning,
  markAiFieldBatchJobSucceeded,
  updateAiFieldBatchJobProgress,
} from "@/lib/ai/ai-field-batch-jobs-db";
import { refreshRecordAiFields } from "@/lib/ai/refresh-record-ai-fields";
import type { AppLocale } from "@/i18n/config";
import {
  normalizeNotificationLocale,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";
import { getAiFieldBatchNotificationCopy } from "@/lib/notifications/ai-field-batch-notification-copy";
import {
  createWorkspaceNotification,
  hasWorkspaceNotificationForJob,
  WORKSPACE_NOTIFICATION_TYPE,
} from "@/lib/notifications/workspace-notifications";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { hasPilotAiConfigured } from "@/lib/ai/model-router";
import { checkOrganizationAiCredits } from "@/lib/ai/ai-credits";
import { pilotCreditsExhaustedMember } from "@/lib/ai/pilot-ui-messages";

const CHUNK_MAX_RECORDS = 4;
const CHUNK_MAX_MS = 240_000;

export async function executeAiFieldBatchJob(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    jobId: string;
    locale?: NotificationLocale | string | null;
  },
): Promise<
  | { ok: true; done: true }
  | { ok: true; done: false; processedThisRun: number }
  | { ok: false; error: string }
> {
  const locale = normalizeNotificationLocale(input.locale) as AppLocale;
  const copy = getAiFieldBatchNotificationCopy(locale);

  const loaded = await getAiFieldBatchJobById(supabase, input.organizationId, input.jobId);
  if (!loaded) {
    return { ok: false, error: "AI batch job not found." };
  }

  const { job, queue } = loaded;
  if (job.status === "succeeded" || job.status === "failed" || job.status === "cancelled") {
    return { ok: true, done: true };
  }

  if (!hasPilotAiConfigured()) {
    const claimed = await markAiFieldBatchJobFailed(supabase, input.jobId, copy.aiNotConfigured);
    if (claimed) {
      await notifyAiFieldBatchFailure(supabase, input, copy.failedTitle, copy.aiNotConfigured);
    }
    return { ok: false, error: copy.aiNotConfigured };
  }

  // Credit gate PER CHUNK — batch jobs run in 4-record chunks over repeated
  // invocations; an enqueue-time-only check would overdraft for hours.
  const credits = await checkOrganizationAiCredits(input.organizationId);
  if (!credits.ok) {
    const exhaustedMessage = pilotCreditsExhaustedMember(locale);
    const claimed = await markAiFieldBatchJobFailed(supabase, input.jobId, exhaustedMessage);
    if (claimed) {
      await notifyAiFieldBatchFailure(supabase, input, copy.failedTitle, exhaustedMessage);
    }
    return { ok: false, error: exhaustedMessage };
  }

  if (queue.length === 0) {
    const claimed = await markAiFieldBatchJobSucceeded(supabase, input.jobId);
    if (claimed) {
      await notifyAiFieldBatchSuccess(supabase, input, copy.completedTitle, copy.emptyBody);
    }
    return { ok: true, done: true };
  }

  await markAiFieldBatchJobRunning(supabase, input.jobId);

  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    input.organizationId,
  );
  const schemaById = new Map(schemas.map((schema) => [schema.id, schema]));

  let cursor = job.cursor;
  let processedCount = job.processedCount;
  let succeededCount = job.succeededCount;
  let failedCount = job.failedCount;
  let processedThisRun = 0;
  const startedAt = Date.now();

  while (
    cursor < queue.length &&
    processedThisRun < CHUNK_MAX_RECORDS &&
    Date.now() - startedAt < CHUNK_MAX_MS
  ) {
    const status = await getAiFieldBatchJobStatusOnly(
      supabase,
      input.organizationId,
      input.jobId,
    );
    if (status === "cancelled") {
      return { ok: true, done: true };
    }

    const item = queue[cursor];
    cursor += 1;
    processedCount += 1;
    processedThisRun += 1;

    const schema = schemaById.get(item.schemaId);
    if (!schema) {
      failedCount += 1;
      await updateAiFieldBatchJobProgress(supabase, input.jobId, {
        cursor,
        processedCount,
        succeededCount,
        failedCount,
      });
      continue;
    }

    try {
      const result = await refreshRecordAiFields({
        supabase,
        organizationId: input.organizationId,
        schema,
        recordId: item.recordId,
        actorUserId: input.userId,
        schemas,
        locale,
        webhookContext: { source: "api", actorUserId: input.userId },
        includeActorGmail: false,
      });

      if (result.ok) {
        succeededCount += 1;
      } else {
        failedCount += 1;
        console.error("[ai-field-batch] record refresh failed", {
          jobId: input.jobId,
          recordId: item.recordId,
          error: result.error,
        });
      }
    } catch (error) {
      failedCount += 1;
      console.error("[ai-field-batch] record refresh threw", {
        jobId: input.jobId,
        recordId: item.recordId,
        error,
      });
    }

    await updateAiFieldBatchJobProgress(supabase, input.jobId, {
      cursor,
      processedCount,
      succeededCount,
      failedCount,
    });
  }

  if (cursor >= queue.length) {
    const claimed = await markAiFieldBatchJobSucceeded(supabase, input.jobId);
    if (claimed) {
      await notifyAiFieldBatchSuccess(
        supabase,
        input,
        copy.completedTitle,
        copy.completedBody({ succeeded: succeededCount, failed: failedCount, total: queue.length }),
      );
    }
    return { ok: true, done: true };
  }

  return { ok: true, done: false, processedThisRun };
}

export async function runAiFieldBatchJobUntilDone(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    jobId: string;
    locale?: NotificationLocale | string | null;
  },
): Promise<void> {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const result = await executeAiFieldBatchJob(supabase, input);
    if (!result.ok || result.done) {
      return;
    }
  }

  const claimed = await markAiFieldBatchJobFailed(
    supabase,
    input.jobId,
    "AI batch stopped after too many continuations.",
  );
  if (claimed) {
    const copy = getAiFieldBatchNotificationCopy(
      normalizeNotificationLocale(input.locale),
    );
    await notifyAiFieldBatchFailure(
      supabase,
      input,
      copy.failedTitle,
      "AI batch stopped after too many continuations.",
    );
  }
}

async function notifyAiFieldBatchSuccess(
  supabase: SupabaseClient,
  input: { organizationId: string; userId: string; jobId: string },
  title: string,
  body: string,
): Promise<void> {
  await notifyAiFieldBatchOnce(supabase, input, title, body);
}

async function notifyAiFieldBatchFailure(
  supabase: SupabaseClient,
  input: { organizationId: string; userId: string; jobId: string },
  title: string,
  body: string,
): Promise<void> {
  await notifyAiFieldBatchOnce(supabase, input, title, body);
}

async function notifyAiFieldBatchOnce(
  supabase: SupabaseClient,
  input: { organizationId: string; userId: string; jobId: string },
  title: string,
  body: string,
): Promise<void> {
  const alreadySent = await hasWorkspaceNotificationForJob(supabase, {
    userId: input.userId,
    type: WORKSPACE_NOTIFICATION_TYPE.aiFieldBatch,
    jobId: input.jobId,
  });
  if (alreadySent) {
    return;
  }

  await createWorkspaceNotification(supabase, {
    organizationId: input.organizationId,
    userId: input.userId,
    type: WORKSPACE_NOTIFICATION_TYPE.aiFieldBatch,
    title,
    body,
    metadata: { jobId: input.jobId },
  });
}
