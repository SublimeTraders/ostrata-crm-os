import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  AiFieldBatchJobConfig,
  AiFieldBatchJobDetail,
  AiFieldBatchJobListItem,
  AiFieldBatchJobStatus,
  AiFieldBatchMode,
  AiFieldBatchQueueItem,
} from "@/lib/ai/ai-field-batch-types";
import { formatAiFieldBatchScopeLabel } from "@/lib/ai/ai-field-batch-types";

type AiFieldBatchJobRow = {
  id: string;
  status: string;
  mode: string;
  import_job_id: string | null;
  config: unknown;
  record_queue: unknown;
  cursor: number;
  total_count: number;
  processed_count: number;
  succeeded_count: number;
  failed_count: number;
  error_summary: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  import_jobs?: { file_name: string } | { file_name: string }[] | null;
};

function parseQueue(value: unknown): AiFieldBatchQueueItem[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter((item): item is AiFieldBatchQueueItem => {
    if (!item || typeof item !== "object") {
      return false;
    }
    const row = item as Partial<AiFieldBatchQueueItem>;
    return (
      typeof row.schemaId === "string" &&
      typeof row.schemaName === "string" &&
      typeof row.recordId === "string" &&
      typeof row.recordName === "string"
    );
  });
}

function parseConfig(value: unknown): AiFieldBatchJobConfig {
  if (!value || typeof value !== "object") {
    return { source: "import", schemaIds: [], includeEmbedded: false };
  }
  const raw = value as Partial<AiFieldBatchJobConfig>;
  return {
    source: raw.source === "scope" ? "scope" : "import",
    schemaIds: Array.isArray(raw.schemaIds)
      ? raw.schemaIds.filter((item): item is string => typeof item === "string")
      : [],
    includeEmbedded: raw.includeEmbedded === true,
    schemaId: typeof raw.schemaId === "string" ? raw.schemaId : undefined,
    schemaName: typeof raw.schemaName === "string" ? raw.schemaName : undefined,
    createdFrom: typeof raw.createdFrom === "string" ? raw.createdFrom : undefined,
    createdTo: typeof raw.createdTo === "string" ? raw.createdTo : undefined,
  };
}

function importFileNameFromJoin(join: AiFieldBatchJobRow["import_jobs"]): string | null {
  if (!join) {
    return null;
  }
  if (Array.isArray(join)) {
    return join[0]?.file_name ?? null;
  }
  return join.file_name ?? null;
}

function mapJobRow(row: AiFieldBatchJobRow): AiFieldBatchJobListItem {
  const config = parseConfig(row.config);
  const importFileName = importFileNameFromJoin(row.import_jobs);
  return {
    id: row.id,
    status: row.status as AiFieldBatchJobStatus,
    mode: row.mode as AiFieldBatchMode,
    importJobId: row.import_job_id,
    importFileName,
    schemaName: config.schemaName ?? null,
    scopeLabel: formatAiFieldBatchScopeLabel(config) ?? importFileName,
    totalCount: row.total_count,
    processedCount: row.processed_count,
    succeededCount: row.succeeded_count,
    failedCount: row.failed_count,
    errorSummary: row.error_summary,
    createdAt: row.created_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
  };
}

const JOB_LIST_SELECT =
  "id, status, mode, import_job_id, config, total_count, processed_count, succeeded_count, failed_count, error_summary, started_at, finished_at, created_at, import_jobs(file_name)";

export async function listAiFieldBatchJobsForOrg(
  supabase: SupabaseClient,
  organizationId: string,
  limit = 25,
): Promise<AiFieldBatchJobListItem[]> {
  const { data, error } = await supabase
    .from("ai_field_batch_jobs")
    .select(JOB_LIST_SELECT)
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[ai-field-batch] list", error);
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => mapJobRow(row as AiFieldBatchJobRow));
}

export async function getAiFieldBatchJobById(
  supabase: SupabaseClient,
  organizationId: string,
  jobId: string,
): Promise<
  | {
      job: AiFieldBatchJobDetail;
      queue: AiFieldBatchQueueItem[];
      config: AiFieldBatchJobConfig;
    }
  | null
> {
  const { data, error } = await supabase
    .from("ai_field_batch_jobs")
    .select(
      `${JOB_LIST_SELECT}, cursor, config, record_queue`,
    )
    .eq("organization_id", organizationId)
    .eq("id", jobId)
    .maybeSingle();

  if (error) {
    console.error("[ai-field-batch] get", error);
    throw new Error(error.message);
  }
  if (!data) {
    return null;
  }

  const row = data as AiFieldBatchJobRow;
  return {
    job: {
      ...mapJobRow(row),
      cursor: row.cursor,
    },
    queue: parseQueue(row.record_queue),
    config: parseConfig(row.config),
  };
}

export async function hasRunningAiFieldBatchJob(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("ai_field_batch_jobs")
    .select("id")
    .eq("organization_id", organizationId)
    .in("status", ["pending", "running"])
    .limit(1);

  if (error) {
    console.error("[ai-field-batch] has running", error);
    return true;
  }

  return (data ?? []).length > 0;
}

export async function releaseStaleAiFieldBatchJobs(
  supabase: SupabaseClient,
  organizationId: string,
  maxStaleMs = 20 * 60 * 1000,
): Promise<number> {
  const cutoff = new Date(Date.now() - maxStaleMs).toISOString();
  const { data, error } = await supabase
    .from("ai_field_batch_jobs")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("status", "running")
    .lt("updated_at", cutoff);

  if (error) {
    console.error("[ai-field-batch] list stale running", error);
    return 0;
  }

  const ids = (data ?? []).map((row) => row.id as string);
  if (ids.length === 0) {
    return 0;
  }

  const now = new Date().toISOString();
  const { error: updateError } = await supabase
    .from("ai_field_batch_jobs")
    .update({
      status: "failed",
      error_summary: "Batch timed out. Start a new run.",
      finished_at: now,
      updated_at: now,
    })
    .in("id", ids);

  if (updateError) {
    console.error("[ai-field-batch] mark stale failed", updateError);
    return 0;
  }

  return ids.length;
}

export async function createAiFieldBatchJob(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    mode: AiFieldBatchMode;
    importJobId?: string | null;
    config: AiFieldBatchJobConfig;
    queue: AiFieldBatchQueueItem[];
  },
): Promise<string> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("ai_field_batch_jobs")
    .insert({
      organization_id: input.organizationId,
      created_by: input.userId,
      status: "pending",
      mode: input.mode,
      import_job_id: input.importJobId ?? null,
      config: input.config,
      record_queue: input.queue,
      total_count: input.queue.length,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[ai-field-batch] create", error);
    throw new Error(error.message);
  }

  return data.id as string;
}

export async function markAiFieldBatchJobRunning(
  supabase: SupabaseClient,
  jobId: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("ai_field_batch_jobs")
    .update({
      status: "running",
      started_at: now,
      updated_at: now,
      error_summary: null,
    })
    .eq("id", jobId)
    .in("status", ["pending", "running"]);

  if (error) {
    console.error("[ai-field-batch] mark running", error);
    throw new Error(error.message);
  }
}

export async function updateAiFieldBatchJobProgress(
  supabase: SupabaseClient,
  jobId: string,
  input: {
    cursor: number;
    processedCount: number;
    succeededCount: number;
    failedCount: number;
  },
): Promise<void> {
  const { error } = await supabase
    .from("ai_field_batch_jobs")
    .update({
      cursor: input.cursor,
      processed_count: input.processedCount,
      succeeded_count: input.succeededCount,
      failed_count: input.failedCount,
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId);

  if (error) {
    console.error("[ai-field-batch] update progress", error);
    throw new Error(error.message);
  }
}

export async function markAiFieldBatchJobSucceeded(
  supabase: SupabaseClient,
  jobId: string,
): Promise<boolean> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("ai_field_batch_jobs")
    .update({
      status: "succeeded",
      finished_at: now,
      updated_at: now,
    })
    .eq("id", jobId)
    .in("status", ["pending", "running"])
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[ai-field-batch] mark succeeded", error);
    throw new Error(error.message);
  }

  return Boolean(data);
}

export async function markAiFieldBatchJobFailed(
  supabase: SupabaseClient,
  jobId: string,
  errorSummary: string,
): Promise<boolean> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("ai_field_batch_jobs")
    .update({
      status: "failed",
      error_summary: errorSummary,
      finished_at: now,
      updated_at: now,
    })
    .eq("id", jobId)
    .in("status", ["pending", "running"])
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("[ai-field-batch] mark failed", error);
    throw new Error(error.message);
  }

  return Boolean(data);
}

export async function markAiFieldBatchJobCancelled(
  supabase: SupabaseClient,
  jobId: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("ai_field_batch_jobs")
    .update({
      status: "cancelled",
      finished_at: now,
      updated_at: now,
    })
    .eq("id", jobId)
    .in("status", ["pending", "running"]);

  if (error) {
    console.error("[ai-field-batch] mark cancelled", error);
    throw new Error(error.message);
  }
}

export async function getAiFieldBatchJobStatusOnly(
  supabase: SupabaseClient,
  organizationId: string,
  jobId: string,
): Promise<AiFieldBatchJobStatus | null> {
  const { data, error } = await supabase
    .from("ai_field_batch_jobs")
    .select("status")
    .eq("organization_id", organizationId)
    .eq("id", jobId)
    .maybeSingle();

  if (error) {
    console.error("[ai-field-batch] get status", error);
    return null;
  }

  return (data?.status as AiFieldBatchJobStatus | undefined) ?? null;
}

export async function listActiveAiFieldBatchJobsForImport(
  supabase: SupabaseClient,
  organizationId: string,
  importJobId: string,
): Promise<AiFieldBatchJobListItem[]> {
  const { data, error } = await supabase
    .from("ai_field_batch_jobs")
    .select(JOB_LIST_SELECT)
    .eq("organization_id", organizationId)
    .eq("import_job_id", importJobId)
    .in("status", ["pending", "running", "succeeded", "failed", "cancelled"])
    .order("created_at", { ascending: false })
    .limit(5);

  if (error) {
    console.error("[ai-field-batch] list for import", error);
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => mapJobRow(row as AiFieldBatchJobRow));
}
