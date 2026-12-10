import type { SupabaseClient } from "@supabase/supabase-js";

import { buildExportZip } from "@/lib/export/build-export-zip";
import { buildObjectCsv } from "@/lib/export/build-object-csv";
import { fetchAllRecordsForExport } from "@/lib/export/fetch-records-for-export";
import {
  getExportJobById,
  hasRunningExportJob,
  markExportJobFailed,
  markExportJobRunning,
  markExportJobSucceeded,
} from "@/lib/export/export-jobs";
import type { ExportEncodingId } from "@/lib/export/export-encodings";
import { normalizeExportEncoding } from "@/lib/export/export-encodings";
import { resolveExportSchemas } from "@/lib/export/resolve-export-schemas";
import { EXPORT_ZIP_RETENTION_MS, WORKSPACE_EXPORTS_BUCKET } from "@/lib/export/types";
import type { ExportObjectSummary } from "@/lib/export/types";
import {
  normalizeNotificationLocale,
  type NotificationLocale,
} from "@/lib/notifications/email-helpers";
import { sendExportCompletionEmail } from "@/lib/notifications/export-completion-email";
import { getExportNotificationCopy } from "@/lib/notifications/export-notification-copy";
import { createWorkspaceNotification, WORKSPACE_NOTIFICATION_TYPE } from "@/lib/notifications/workspace-notifications";

function exportStoragePath(organizationId: string, jobId: string): string {
  return `${organizationId}/${jobId}/export.zip`;
}

function safeCsvFileName(apiName: string): string {
  const trimmed = apiName.trim() || "records";
  return `${trimmed.replace(/[^a-zA-Z0-9_-]+/g, "_")}.csv`;
}

export async function executeExportJob(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    jobId: string;
    locale?: NotificationLocale | string | null;
    workspaceName?: string;
    userEmail?: string | null;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const locale = normalizeNotificationLocale(input.locale);
  const copy = getExportNotificationCopy(locale);

  const job = await getExportJobById(supabase, input.organizationId, input.jobId);
  if (!job) {
    return { ok: false, error: "Export job not found." };
  }

  if (job.status !== "pending") {
    return { ok: false, error: "Export job is not pending." };
  }

  if (await hasRunningExportJob(supabase, input.organizationId)) {
    await markExportJobFailed(supabase, input.jobId, "Another export is already running.");
    return { ok: false, error: "Another export is already running." };
  }

  await markExportJobRunning(supabase, input.jobId);

  try {
    const schemasResult = await resolveExportSchemas(supabase, {
      organizationId: input.organizationId,
      includeAllObjects: job.includeAllObjects,
      schemaIds: job.schemaIds,
    });

    if (!schemasResult.ok) {
      await markExportJobFailed(supabase, input.jobId, schemasResult.error);
      await notifyExportFailure(supabase, input, copy.failedTitle, schemasResult.error);
      return schemasResult;
    }

    const encoding = normalizeExportEncoding(job.encoding) as ExportEncodingId;
    const zipEntries: Array<{ fileName: string; csvText: string }> = [];
    const objectSummaries: ExportObjectSummary[] = [];
    let totalRecordCount = 0;

    for (const schema of schemasResult.schemas) {
      const recordsResult = await fetchAllRecordsForExport(supabase, {
        organizationId: input.organizationId,
        schema,
      });

      if (!recordsResult.ok) {
        await markExportJobFailed(supabase, input.jobId, recordsResult.error);
        await notifyExportFailure(supabase, input, copy.failedTitle, recordsResult.error);
        return recordsResult;
      }

      const csvText = buildObjectCsv({
        schema,
        records: recordsResult.records,
        replaceCarriageReturns: job.replaceCarriageReturns,
      });

      zipEntries.push({
        fileName: safeCsvFileName(schema.apiName),
        csvText,
      });

      objectSummaries.push({
        schemaId: schema.id,
        apiName: schema.apiName,
        label: schema.name,
        recordCount: recordsResult.records.length,
      });
      totalRecordCount += recordsResult.records.length;
    }

    const zipBuffer = await buildExportZip(zipEntries, encoding);
    const storagePath = exportStoragePath(input.organizationId, input.jobId);
    const finishedAt = new Date();
    const expiresAt = new Date(finishedAt.getTime() + EXPORT_ZIP_RETENTION_MS);

    const { error: uploadError } = await supabase.storage
      .from(WORKSPACE_EXPORTS_BUCKET)
      .upload(storagePath, zipBuffer, {
        contentType: "application/zip",
        upsert: true,
      });

    if (uploadError) {
      await markExportJobFailed(supabase, input.jobId, uploadError.message);
      await notifyExportFailure(supabase, input, copy.failedTitle, uploadError.message);
      return { ok: false, error: uploadError.message };
    }

    await markExportJobSucceeded(supabase, input.jobId, {
      objectSummaries,
      totalRecordCount,
      storagePath,
      fileSizeBytes: zipBuffer.byteLength,
      expiresAt: expiresAt.toISOString(),
    });

    await createWorkspaceNotification(supabase, {
      organizationId: input.organizationId,
      userId: input.userId,
      type: WORKSPACE_NOTIFICATION_TYPE.exportJob,
      title: copy.completedTitle,
      body: copy.completedBody(objectSummaries, totalRecordCount),
      metadata: { jobId: input.jobId, objectSummaries, totalRecordCount },
    });

    if (input.userEmail) {
      await sendExportCompletionEmail({
        to: input.userEmail,
        locale,
        workspaceName: input.workspaceName ?? "Workspace",
        jobId: input.jobId,
        objectSummaries,
        totalRecordCount,
        succeeded: true,
      });
    }

    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Export failed.";
    await markExportJobFailed(supabase, input.jobId, message);
    await notifyExportFailure(supabase, input, copy.failedTitle, message);
    return { ok: false, error: message };
  }
}

async function notifyExportFailure(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    jobId: string;
    locale?: NotificationLocale | string | null;
    workspaceName?: string;
    userEmail?: string | null;
  },
  title: string,
  body: string,
): Promise<void> {
  const locale = normalizeNotificationLocale(input.locale);
  await createWorkspaceNotification(supabase, {
    organizationId: input.organizationId,
    userId: input.userId,
    type: WORKSPACE_NOTIFICATION_TYPE.exportJob,
    title,
    body,
    metadata: { jobId: input.jobId },
  });

  if (input.userEmail) {
    await sendExportCompletionEmail({
      to: input.userEmail,
      locale,
      workspaceName: input.workspaceName ?? "Workspace",
      jobId: input.jobId,
      objectSummaries: [],
      totalRecordCount: 0,
      succeeded: false,
      errorSummary: body,
    });
  }
}
