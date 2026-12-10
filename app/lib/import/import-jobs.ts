import type { SupabaseClient } from "@supabase/supabase-js";

import type {
  ImportDuplicateMode,
  ImportJobConfig,
  ImportJobStatus,
  ImportResultSummary,
  ImportSourceType,
  ImportValidationResult,
  ParsedImportFile,
  ImportSchemaSnapshot,
} from "@/lib/import/types";
import { canDeleteImportJob, isAbandonedImportJob } from "@/lib/import/types";

export type ImportJobListItem = {
  id: string;
  fileName: string;
  status: ImportJobStatus;
  rowCount: number;
  sourceType: ImportSourceType;
  duplicateMode: ImportDuplicateMode;
  primarySchemaId: string;
  primarySchemaName: string | null;
  primarySchemaApiName: string | null;
  errorSummary: string | null;
  resultSummary: ImportResultSummary | null;
  createdAt: string;
  finishedAt: string | null;
};

type ImportJobRow = {
  id: string;
  file_name: string;
  status: string;
  row_count: number;
  source_type: string;
  duplicate_mode: string;
  primary_schema_id: string;
  parsed_data: unknown;
  config: unknown;
  schema_snapshot: unknown;
  validation_result: unknown;
  result_summary: unknown;
  error_summary: string | null;
  created_by: string;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  custom_object_schemas?: { name: string; api_name?: string | null } | { name: string; api_name?: string | null }[] | null;
};

function parseParsedData(value: unknown): ParsedImportFile {
  if (!value || typeof value !== "object") {
    return { fileName: "", headers: [], rows: [] };
  }
  const raw = value as Record<string, unknown>;
  return {
    fileName: typeof raw.fileName === "string" ? raw.fileName : "",
    headers: Array.isArray(raw.headers)
      ? raw.headers.filter((item): item is string => typeof item === "string")
      : [],
    rows: Array.isArray(raw.rows)
      ? raw.rows.filter(
          (item): item is Record<string, string> =>
            Boolean(item) && typeof item === "object" && !Array.isArray(item),
        )
      : [],
  };
}

function parseConfig(value: unknown): ImportJobConfig {
  if (!value || typeof value !== "object") {
    return { primaryMappings: [], warnings: [] };
  }
  const raw = value as Partial<ImportJobConfig>;
  return {
    primaryMappings: Array.isArray(raw.primaryMappings) ? raw.primaryMappings : [],
    embedded: raw.embedded,
    warnings: Array.isArray(raw.warnings) ? raw.warnings : [],
  };
}

function schemaNameFromJoin(
  join: ImportJobRow["custom_object_schemas"],
): string | null {
  if (!join) {
    return null;
  }
  if (Array.isArray(join)) {
    return join[0]?.name ?? null;
  }
  return join.name ?? null;
}

function schemaApiNameFromJoin(
  join: ImportJobRow["custom_object_schemas"],
): string | null {
  if (!join) {
    return null;
  }
  if (Array.isArray(join)) {
    return join[0]?.api_name?.trim() || null;
  }
  return join.api_name?.trim() || null;
}

function mapJobRow(row: ImportJobRow): ImportJobListItem {
  return {
    id: row.id,
    fileName: row.file_name,
    status: row.status as ImportJobStatus,
    rowCount: row.row_count,
    sourceType: row.source_type as ImportSourceType,
    duplicateMode: row.duplicate_mode as ImportDuplicateMode,
    primarySchemaId: row.primary_schema_id,
    primarySchemaName: schemaNameFromJoin(row.custom_object_schemas),
    primarySchemaApiName: schemaApiNameFromJoin(row.custom_object_schemas),
    errorSummary: row.error_summary,
    resultSummary:
      row.result_summary && typeof row.result_summary === "object"
        ? (row.result_summary as ImportResultSummary)
        : null,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
  };
}

const JOB_LIST_SELECT =
  "id, file_name, status, row_count, source_type, duplicate_mode, primary_schema_id, result_summary, error_summary, created_at, finished_at, custom_object_schemas(name, api_name)";

export async function listImportJobsForOrg(
  supabase: SupabaseClient,
  organizationId: string,
  limit = 25,
): Promise<ImportJobListItem[]> {
  const { data, error } = await supabase
    .from("import_jobs")
    .select(JOB_LIST_SELECT)
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.error("[import-jobs] list", error);
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => mapJobRow(row as ImportJobRow));
}

export async function getImportJobById(
  supabase: SupabaseClient,
  organizationId: string,
  jobId: string,
): Promise<{
  job: ImportJobListItem;
  parsed: ParsedImportFile;
  config: ImportJobConfig;
  validationResult: ImportValidationResult | null;
  schemaSnapshot: ImportSchemaSnapshot | null;
  createdBy: string;
} | null> {
  const { data, error } = await supabase
    .from("import_jobs")
    .select(
      "id, file_name, status, row_count, source_type, duplicate_mode, primary_schema_id, parsed_data, config, schema_snapshot, validation_result, result_summary, error_summary, created_by, created_at, finished_at, custom_object_schemas(name, api_name)",
    )
    .eq("organization_id", organizationId)
    .eq("id", jobId)
    .maybeSingle();

  if (error) {
    console.error("[import-jobs] get", error);
    throw new Error(error.message);
  }
  if (!data) {
    return null;
  }

  const row = data as ImportJobRow;
  return {
    job: mapJobRow(row),
    parsed: parseParsedData(row.parsed_data),
    config: parseConfig(row.config),
    validationResult:
      row.validation_result && typeof row.validation_result === "object"
        ? (row.validation_result as ImportValidationResult)
        : null,
    schemaSnapshot:
      row.schema_snapshot && typeof row.schema_snapshot === "object"
        ? (row.schema_snapshot as ImportSchemaSnapshot)
        : null,
    createdBy: row.created_by,
  };
}

export async function createImportJobDraft(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    fileName: string;
    parsed: ParsedImportFile;
    sourceType: ImportSourceType;
    primarySchemaId: string;
    duplicateMode: ImportDuplicateMode;
    config: ImportJobConfig;
    schemaSnapshot?: ImportSchemaSnapshot;
    validationResult?: ImportValidationResult;
    status?: ImportJobStatus;
  },
): Promise<string> {
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("import_jobs")
    .insert({
      organization_id: input.organizationId,
      created_by: input.userId,
      status: input.status ?? "draft",
      file_name: input.fileName,
      row_count: input.parsed.rows.length,
      source_type: input.sourceType,
      duplicate_mode: input.duplicateMode,
      primary_schema_id: input.primarySchemaId,
      parsed_data: input.parsed,
      config: input.config,
      schema_snapshot: input.schemaSnapshot ?? null,
      validation_result: input.validationResult ?? null,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[import-jobs] create draft", error);
    throw new Error(error.message);
  }

  return data.id as string;
}

export async function markImportJobRunning(
  supabase: SupabaseClient,
  jobId: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("import_jobs")
    .update({
      status: "running",
      started_at: now,
      updated_at: now,
      error_summary: null,
    })
    .eq("id", jobId)
    .in("status", ["validated", "pending"]);

  if (error) {
    console.error("[import-jobs] mark running", error);
    throw new Error(error.message);
  }
}

export async function markImportJobSucceeded(
  supabase: SupabaseClient,
  jobId: string,
  summary: ImportResultSummary,
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("import_jobs")
    .update({
      status: "succeeded",
      result_summary: summary,
      finished_at: now,
      updated_at: now,
    })
    .eq("id", jobId);

  if (error) {
    console.error("[import-jobs] mark succeeded", error);
    throw new Error(error.message);
  }
}

export async function markImportJobFailed(
  supabase: SupabaseClient,
  jobId: string,
  errorSummary: string,
): Promise<void> {
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("import_jobs")
    .update({
      status: "failed",
      error_summary: errorSummary,
      finished_at: now,
      updated_at: now,
    })
    .eq("id", jobId);

  if (error) {
    console.error("[import-jobs] mark failed", error);
    throw new Error(error.message);
  }
}

export async function deleteImportJob(
  supabase: SupabaseClient,
  organizationId: string,
  jobId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const loaded = await getImportJobById(supabase, organizationId, jobId);
  if (!loaded) {
    return { ok: false, error: "Import not found." };
  }

  if (!canDeleteImportJob(loaded.job.status)) {
    return { ok: false, error: "This import is still running and cannot be deleted." };
  }

  const { error } = await supabase
    .from("import_jobs")
    .delete()
    .eq("id", jobId)
    .eq("organization_id", organizationId);

  if (error) {
    console.error("[import-jobs] delete", error);
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

export async function deleteAbandonedImportJobsForUser(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<number> {
  const { data, error } = await supabase
    .from("import_jobs")
    .select("id, status")
    .eq("organization_id", organizationId)
    .eq("created_by", userId);

  if (error) {
    console.error("[import-jobs] list for abandoned cleanup", error);
    return 0;
  }

  const ids = (data ?? [])
    .filter((row) => isAbandonedImportJob(row.status as ImportJobStatus))
    .map((row) => row.id as string);

  if (ids.length === 0) {
    return 0;
  }

  const { error: deleteError } = await supabase
    .from("import_jobs")
    .delete()
    .eq("organization_id", organizationId)
    .in("id", ids);

  if (deleteError) {
    console.error("[import-jobs] delete abandoned", deleteError);
    return 0;
  }

  return ids.length;
}

export async function deleteDraftImportJobsForOrg(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<number> {
  const { data, error } = await supabase
    .from("import_jobs")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("status", "draft");

  if (error) {
    console.error("[import-jobs] list drafts for cleanup", error);
    return 0;
  }

  const ids = (data ?? []).map((row) => row.id as string);
  if (ids.length === 0) {
    return 0;
  }

  const { error: deleteError } = await supabase
    .from("import_jobs")
    .delete()
    .eq("organization_id", organizationId)
    .in("id", ids);

  if (deleteError) {
    console.error("[import-jobs] delete drafts", deleteError);
    return 0;
  }

  return ids.length;
}

/** Remove draft jobs older than the given age (lazy cleanup on history load). */
export async function deleteStaleImportDraftsForOrg(
  supabase: SupabaseClient,
  organizationId: string,
  maxAgeMs: number,
): Promise<number> {
  const cutoff = new Date(Date.now() - maxAgeMs).toISOString();
  const { data, error } = await supabase
    .from("import_jobs")
    .select("id")
    .eq("organization_id", organizationId)
    .eq("status", "draft")
    .lt("created_at", cutoff);

  if (error) {
    console.error("[import-jobs] list stale drafts", error);
    return 0;
  }

  const ids = (data ?? []).map((row) => row.id as string);
  if (ids.length === 0) {
    return 0;
  }

  const { error: deleteError } = await supabase
    .from("import_jobs")
    .delete()
    .eq("organization_id", organizationId)
    .in("id", ids);

  if (deleteError) {
    console.error("[import-jobs] delete stale drafts", deleteError);
    return 0;
  }

  return ids.length;
}
