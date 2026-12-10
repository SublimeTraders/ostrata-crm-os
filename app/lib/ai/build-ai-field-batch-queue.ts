import type { SupabaseClient } from "@supabase/supabase-js";

import {
  AI_FIELD_BATCH_MAX_RECORDS,
  type AiFieldBatchJobConfig,
  type AiFieldBatchMode,
  type AiFieldBatchQueueItem,
} from "@/lib/ai/ai-field-batch-types";
import { aiFieldBatchDateRangeToIso } from "@/lib/ai/ai-field-batch-date-range";
import { getImportJobById } from "@/lib/import/import-jobs";
import {
  recordMatchesAiBatchMode,
  schemaHasAiFields,
} from "@/lib/workspace/ai-field";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";

function customDataToStrings(value: unknown): Record<string, string> {
  if (!value || typeof value !== "object") {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    if (entry != null) {
      out[key] = String(entry);
    }
  }
  return out;
}

async function listSchemaRecordsInImportWindow(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  startedAt: string;
  finishedAt: string;
  mode: AiFieldBatchMode;
}): Promise<AiFieldBatchQueueItem[]> {
  if (!schemaHasAiFields(input.schema.fields)) {
    return [];
  }

  const { data, error } = await input.supabase
    .from("custom_records")
    .select("id, name, custom_data, updated_at")
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schema.id)
    .gte("updated_at", input.startedAt)
    .lte("updated_at", input.finishedAt)
    .order("updated_at", { ascending: true });

  if (error) {
    console.error("[ai-field-batch] list import window records", error);
    throw new Error(error.message);
  }

  const queue: AiFieldBatchQueueItem[] = [];
  for (const row of data ?? []) {
    const customData = customDataToStrings(row.custom_data);
    if (!recordMatchesAiBatchMode(input.schema.fields, customData, input.mode)) {
      continue;
    }
    queue.push({
      schemaId: input.schema.id,
      schemaName: input.schema.name,
      recordId: row.id as string,
      recordName: (row.name as string) ?? "",
    });
  }

  return queue;
}

async function listSchemaRecordsInCreatedRange(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schema: CustomObjectSchemaListItem;
  createdFrom: string;
  createdTo: string;
  mode: AiFieldBatchMode;
  maxRecords: number;
}): Promise<AiFieldBatchQueueItem[]> {
  if (!schemaHasAiFields(input.schema.fields)) {
    return [];
  }

  const { data, error } = await input.supabase
    .from("custom_records")
    .select("id, name, custom_data, created_at")
    .eq("org_id", input.organizationId)
    .eq("schema_id", input.schema.id)
    .gte("created_at", input.createdFrom)
    .lte("created_at", input.createdTo)
    .order("created_at", { ascending: true })
    .limit(input.maxRecords);

  if (error) {
    console.error("[ai-field-batch] list created range records", error);
    throw new Error(error.message);
  }

  const queue: AiFieldBatchQueueItem[] = [];
  for (const row of data ?? []) {
    const customData = customDataToStrings(row.custom_data);
    if (!recordMatchesAiBatchMode(input.schema.fields, customData, input.mode)) {
      continue;
    }
    queue.push({
      schemaId: input.schema.id,
      schemaName: input.schema.name,
      recordId: row.id as string,
      recordName: (row.name as string) ?? "",
    });
  }

  return queue;
}

export async function buildAiFieldBatchQueueFromScope(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schemaId: string;
  mode: AiFieldBatchMode;
  createdFrom: string;
  createdTo: string;
}): Promise<
  | { ok: true; queue: AiFieldBatchQueueItem[]; config: AiFieldBatchJobConfig; truncated: boolean }
  | { ok: false; error: string }
> {
  const range = aiFieldBatchDateRangeToIso({
    createdFrom: input.createdFrom,
    createdTo: input.createdTo,
  });
  if ("error" in range) {
    return { ok: false, error: range.error };
  }

  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(
    input.supabase,
    input.organizationId,
  );
  const schema = schemas.find((item) => item.id === input.schemaId);
  if (!schema) {
    return { ok: false, error: "Object not found." };
  }
  if (!schemaHasAiFields(schema.fields)) {
    return { ok: false, error: "This object has no AI fields." };
  }

  const { count, error: countError } = await input.supabase
    .from("custom_records")
    .select("id", { count: "exact", head: true })
    .eq("org_id", input.organizationId)
    .eq("schema_id", schema.id)
    .gte("created_at", range.from)
    .lte("created_at", range.to);

  if (countError) {
    console.error("[ai-field-batch] count created range", countError);
    return { ok: false, error: countError.message };
  }

  const totalInRange = count ?? 0;
  const truncated = totalInRange > AI_FIELD_BATCH_MAX_RECORDS;

  const queue = await listSchemaRecordsInCreatedRange({
    supabase: input.supabase,
    organizationId: input.organizationId,
    schema,
    createdFrom: range.from,
    createdTo: range.to,
    mode: input.mode,
    maxRecords: AI_FIELD_BATCH_MAX_RECORDS,
  });

  return {
    ok: true,
    queue,
    truncated,
    config: {
      source: "scope",
      schemaIds: [schema.id],
      schemaId: schema.id,
      schemaName: schema.name,
      createdFrom: range.from,
      createdTo: range.to,
    },
  };
}

export async function previewAiFieldBatchScope(input: {
  supabase: SupabaseClient;
  organizationId: string;
  schemaId: string;
  mode: AiFieldBatchMode;
  createdFrom: string;
  createdTo: string;
}): Promise<
  | { ok: true; count: number; truncated: boolean }
  | { ok: false; error: string }
> {
  const built = await buildAiFieldBatchQueueFromScope(input);
  if (!built.ok) {
    return built;
  }
  return { ok: true, count: built.queue.length, truncated: built.truncated };
}

export async function buildAiFieldBatchQueueFromImport(input: {
  supabase: SupabaseClient;
  organizationId: string;
  importJobId: string;
  mode: AiFieldBatchMode;
  includeEmbedded: boolean;
}): Promise<
  | {
      ok: true;
      queue: AiFieldBatchQueueItem[];
      config: AiFieldBatchJobConfig;
      importFileName: string;
    }
  | { ok: false; error: string }
> {
  const { data: importRow, error: importError } = await input.supabase
    .from("import_jobs")
    .select("id, status, file_name, started_at, finished_at, primary_schema_id, config")
    .eq("organization_id", input.organizationId)
    .eq("id", input.importJobId)
    .maybeSingle();

  if (importError) {
    console.error("[ai-field-batch] load import job", importError);
    return { ok: false, error: importError.message };
  }
  if (!importRow?.id) {
    return { ok: false, error: "Import job not found." };
  }
  if (importRow.status !== "succeeded") {
    return { ok: false, error: "AI batch can only run after a successful import." };
  }
  if (!importRow.started_at || !importRow.finished_at) {
    return { ok: false, error: "Import job is missing run timestamps." };
  }

  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(
    input.supabase,
    input.organizationId,
  );
  const primarySchema = schemas.find((schema) => schema.id === importRow.primary_schema_id);
  if (!primarySchema) {
    return { ok: false, error: "Imported object no longer exists." };
  }

  const schemaIds = [primarySchema.id];
  const importConfig =
    importRow.config && typeof importRow.config === "object"
      ? (importRow.config as { embedded?: { enabled?: boolean; schemaId?: string } })
      : null;

  if (
    input.includeEmbedded &&
    importConfig?.embedded?.enabled &&
    importConfig.embedded.schemaId?.trim()
  ) {
    schemaIds.push(importConfig.embedded.schemaId.trim());
  }

  const targetSchemas = schemaIds
    .map((schemaId) => schemas.find((schema) => schema.id === schemaId) ?? null)
    .filter((schema): schema is CustomObjectSchemaListItem => schema != null);

  const queue: AiFieldBatchQueueItem[] = [];
  for (const schema of targetSchemas) {
    const items = await listSchemaRecordsInImportWindow({
      supabase: input.supabase,
      organizationId: input.organizationId,
      schema,
      startedAt: importRow.started_at as string,
      finishedAt: importRow.finished_at as string,
      mode: input.mode,
    });
    queue.push(...items);
  }

  return {
    ok: true,
    queue,
    config: {
      source: "import",
      schemaIds,
      includeEmbedded: input.includeEmbedded,
    },
    importFileName: importRow.file_name as string,
  };
}

export async function countAiFieldBatchCandidatesForImport(input: {
  supabase: SupabaseClient;
  organizationId: string;
  importJobId: string;
  mode: AiFieldBatchMode;
  includeEmbedded: boolean;
}): Promise<{ ok: true; count: number; hasEmbedded: boolean } | { ok: false; error: string }> {
  const loaded = await getImportJobById(input.supabase, input.organizationId, input.importJobId);
  if (!loaded) {
    return { ok: false, error: "Import job not found." };
  }

  const hasEmbedded = Boolean(
    loaded.config.embedded?.enabled && loaded.config.embedded.schemaId?.trim(),
  );

  const built = await buildAiFieldBatchQueueFromImport(input);
  if (!built.ok) {
    return built;
  }

  return { ok: true, count: built.queue.length, hasEmbedded };
}
