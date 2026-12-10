import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  ExportJobConfig,
  ExportJobListItem,
  ExportJobStatus,
  ExportJobTrigger,
  ExportObjectSummary,
} from "@/lib/export/types";
import { EXPORT_HISTORY_PAGE_SIZE } from "@/lib/export/types";
import { normalizeExportEncoding } from "@/lib/export/export-encodings";

type MemberNameRow = {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  username: string | null;
};

function memberDisplayName(row: MemberNameRow): string {
  const full = [row.first_name, row.last_name].filter(Boolean).join(" ").trim();
  if (full) {
    return full;
  }
  if (row.username?.trim()) {
    return row.username.trim();
  }
  return "—";
}

async function resolveExportJobAuthorLabels(
  supabase: SupabaseClient,
  organizationId: string,
  userIds: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(userIds.filter(Boolean))];
  const map = new Map<string, string>();
  if (unique.length === 0) {
    return map;
  }

  const { data, error } = await supabase
    .from("organization_members")
    .select("user_id, first_name, last_name, username")
    .eq("organization_id", organizationId)
    .in("user_id", unique);

  if (error) {
    console.error("[export-jobs] resolve authors", error.message ?? error.code ?? error);
    return map;
  }

  for (const row of data ?? []) {
    map.set(row.user_id as string, memberDisplayName(row as MemberNameRow));
  }

  return map;
}

function mapJobRow(row: ExportJobRow, authorLabels: Map<string, string>): ExportJobListItem {
  return {
    id: row.id,
    trigger: row.trigger as ExportJobTrigger,
    status: row.status as ExportJobStatus,
    encoding: normalizeExportEncoding(row.encoding),
    replaceCarriageReturns: row.replace_carriage_returns,
    includeAllObjects: row.include_all_objects,
    schemaIds: row.schema_ids ?? [],
    objectSummaries: parseObjectSummaries(row.object_summaries),
    totalRecordCount: row.total_record_count,
    storagePath: row.storage_path,
    fileSizeBytes: row.file_size_bytes,
    expiresAt: row.expires_at,
    errorSummary: row.error_summary,
    createdBy: row.created_by,
    createdByLabel: authorLabels.get(row.created_by) ?? "—",
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    createdAt: row.created_at,
  };
}

type ExportJobRow = {
  id: string;
  organization_id: string;
  created_by: string;
  trigger: string;
  status: string;
  encoding: string;
  replace_carriage_returns: boolean;
  include_all_objects: boolean;
  schema_ids: string[] | null;
  object_summaries: unknown;
  total_record_count: number;
  storage_path: string | null;
  file_size_bytes: number | null;
  expires_at: string | null;
  error_summary: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
};

function parseObjectSummaries(value: unknown): ExportObjectSummary[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      schemaId: String(item.schemaId ?? ""),
      apiName: String(item.apiName ?? ""),
      label: String(item.label ?? ""),
      recordCount: Number(item.recordCount ?? 0),
    }))
    .filter((item) => item.schemaId.length > 0);
}

export async function listExportJobsForOrg(
  supabase: SupabaseClient,
  organizationId: string,
  limit = 50,
): Promise<ExportJobListItem[]> {
  const page = await listExportJobsPage(supabase, organizationId, 1, limit);
  return page.jobs;
}

export async function listExportJobsPage(
  supabase: SupabaseClient,
  organizationId: string,
  page: number,
  pageSize = EXPORT_HISTORY_PAGE_SIZE,
): Promise<{ jobs: ExportJobListItem[]; total: number; page: number; pageSize: number }> {
  const safePage = Math.max(1, page);
  const offset = (safePage - 1) * pageSize;

  const { count, error: countError } = await supabase
    .from("workspace_export_jobs")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId);

  if (countError) {
    console.error("[export-jobs] count", countError.message ?? countError.code ?? countError);
    return { jobs: [], total: 0, page: safePage, pageSize };
  }

  const total = count ?? 0;
  if (total === 0) {
    return { jobs: [], total: 0, page: 1, pageSize };
  }

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const clampedPage = Math.min(safePage, totalPages);
  const clampedOffset = (clampedPage - 1) * pageSize;

  const { data, error } = await supabase
    .from("workspace_export_jobs")
    .select(
      "id, organization_id, created_by, trigger, status, encoding, replace_carriage_returns, include_all_objects, schema_ids, object_summaries, total_record_count, storage_path, file_size_bytes, expires_at, error_summary, started_at, finished_at, created_at",
    )
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .range(clampedOffset, clampedOffset + pageSize - 1);

  if (error) {
    console.error("[export-jobs] list", error.message ?? error.code ?? error);
    return { jobs: [], total, page: clampedPage, pageSize };
  }

  const rows = (data as ExportJobRow[] | null) ?? [];
  const authorLabels = await resolveExportJobAuthorLabels(
    supabase,
    organizationId,
    rows.map((row) => row.created_by),
  );

  return {
    jobs: rows.map((row) => mapJobRow(row, authorLabels)),
    total,
    page: clampedPage,
    pageSize,
  };
}

export async function getExportJobById(
  supabase: SupabaseClient,
  organizationId: string,
  jobId: string,
): Promise<ExportJobListItem | null> {
  const { data, error } = await supabase
    .from("workspace_export_jobs")
    .select(
      "id, organization_id, created_by, trigger, status, encoding, replace_carriage_returns, include_all_objects, schema_ids, object_summaries, total_record_count, storage_path, file_size_bytes, expires_at, error_summary, started_at, finished_at, created_at",
    )
    .eq("organization_id", organizationId)
    .eq("id", jobId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const authorLabels = await resolveExportJobAuthorLabels(supabase, organizationId, [
    (data as ExportJobRow).created_by,
  ]);
  return mapJobRow(data as ExportJobRow, authorLabels);
}

export async function hasRunningExportJob(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<boolean> {
  const { count, error } = await supabase
    .from("workspace_export_jobs")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("status", "running");

  if (error) {
    console.error("[export-jobs] running check", error);
    return false;
  }

  return (count ?? 0) > 0;
}

export async function createExportJob(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    createdBy: string;
    trigger: ExportJobTrigger;
    config: ExportJobConfig;
  },
): Promise<{ ok: true; jobId: string } | { ok: false; error: string }> {
  const { data, error } = await supabase
    .from("workspace_export_jobs")
    .insert({
      organization_id: input.organizationId,
      created_by: input.createdBy,
      trigger: input.trigger,
      status: "pending",
      encoding: normalizeExportEncoding(input.config.encoding),
      replace_carriage_returns: input.config.replaceCarriageReturns,
      include_all_objects: input.config.includeAllObjects,
      schema_ids: input.config.schemaIds,
    })
    .select("id")
    .single();

  if (error || !data) {
    console.error("[export-jobs] create", error);
    return { ok: false, error: error?.message ?? "Could not start export." };
  }

  return { ok: true, jobId: data.id as string };
}

export async function markExportJobRunning(
  supabase: SupabaseClient,
  jobId: string,
): Promise<void> {
  await supabase
    .from("workspace_export_jobs")
    .update({
      status: "running",
      started_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId);
}

export async function markExportJobSucceeded(
  supabase: SupabaseClient,
  jobId: string,
  input: {
    objectSummaries: ExportObjectSummary[];
    totalRecordCount: number;
    storagePath: string;
    fileSizeBytes: number;
    expiresAt: string;
  },
): Promise<void> {
  const finishedAt = new Date().toISOString();
  await supabase
    .from("workspace_export_jobs")
    .update({
      status: "succeeded",
      object_summaries: input.objectSummaries,
      total_record_count: input.totalRecordCount,
      storage_path: input.storagePath,
      file_size_bytes: input.fileSizeBytes,
      expires_at: input.expiresAt,
      finished_at: finishedAt,
      updated_at: finishedAt,
    })
    .eq("id", jobId);
}

export async function markExportJobFailed(
  supabase: SupabaseClient,
  jobId: string,
  errorSummary: string,
): Promise<void> {
  const finishedAt = new Date().toISOString();
  await supabase
    .from("workspace_export_jobs")
    .update({
      status: "failed",
      error_summary: errorSummary,
      finished_at: finishedAt,
      updated_at: finishedAt,
    })
    .eq("id", jobId);
}

export async function clearExportJobStoragePath(
  supabase: SupabaseClient,
  jobId: string,
): Promise<void> {
  await supabase
    .from("workspace_export_jobs")
    .update({
      storage_path: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId);
}

export async function listExpiredExportJobs(
  supabase: SupabaseClient,
  limit = 100,
): Promise<Array<{ id: string; organizationId: string; storagePath: string }>> {
  const { data, error } = await supabase
    .from("workspace_export_jobs")
    .select("id, organization_id, storage_path, expires_at")
    .not("storage_path", "is", null)
    .lte("expires_at", new Date().toISOString())
    .order("expires_at", { ascending: true })
    .limit(limit);

  if (error) {
    console.error("[export-jobs] list expired", error);
    return [];
  }

  return (data ?? [])
    .filter((row) => typeof row.storage_path === "string" && row.storage_path.length > 0)
    .map((row) => ({
      id: row.id as string,
      organizationId: row.organization_id as string,
      storagePath: row.storage_path as string,
    }));
}
