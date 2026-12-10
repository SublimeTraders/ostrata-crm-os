"use server";

import { revalidatePath } from "next/cache";

import {
  createImportJobDraft,
  deleteAbandonedImportJobsForUser,
  deleteDraftImportJobsForOrg,
  deleteImportJob,
  deleteStaleImportDraftsForOrg,
  getImportJobById,
  listImportJobsForOrg,
} from "@/lib/import/import-jobs";
import { parseImportFileBuffer } from "@/lib/import/parse-file";
import { executeImportJob } from "@/lib/import/run-import-job-core";
import { suggestColumnMappings, suggestEmbeddedMatchColumn } from "@/lib/import/suggest-mappings";
import { getLocaleFromCookie } from "@/lib/i18n/locale";
import type {
  ImportDuplicateMode,
  ImportEmbeddedObjectConfig,
  ImportJobConfig,
  ImportSourceType,
} from "@/lib/import/types";
import { IMPORT_STALE_DRAFT_MAX_AGE_MS } from "@/lib/import/types";
import {
  buildSchemaSnapshot,
  validateImportJob,
} from "@/lib/import/validate-import";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

async function requireImportJob(
  supabase: Awaited<ReturnType<typeof createClient>>,
  organizationId: string,
  jobId: string,
) {
  const loaded = await getImportJobById(supabase, organizationId, jobId);
  if (!loaded) {
    throw new Error("Import session not found. Upload the file again.");
  }
  return loaded;
}

export async function parseImportFileAction(formData: FormData): Promise<
  | {
      ok: true;
      jobId: string;
      fileName: string;
      headers: string[];
      previewRows: Record<string, string>[];
      rowCount: number;
    }
  | { ok: false; error: string }
> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return { ok: false, error: "Choose a file to upload." };
  }

  const buffer = await file.arrayBuffer();
  const parsed = parseImportFileBuffer(buffer, file.name);
  if (!parsed.ok) {
    return parsed;
  }

  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  const defaultSchema = schemas[0];
  if (!defaultSchema) {
    return { ok: false, error: "No objects found in this workspace." };
  }

  await deleteAbandonedImportJobsForUser(supabase, membership.organizationId, user.id);

  const jobId = await createImportJobDraft(supabase, {
    organizationId: membership.organizationId,
    userId: user.id,
    fileName: parsed.data.fileName,
    parsed: parsed.data,
    sourceType: "spreadsheet",
    primarySchemaId: defaultSchema.id,
    duplicateMode: "update",
    config: { primaryMappings: [], warnings: [] },
    status: "draft",
  });

  return {
    ok: true,
    jobId,
    fileName: parsed.data.fileName,
    headers: parsed.data.headers,
    previewRows: parsed.data.rows.slice(0, 5),
    rowCount: parsed.data.rows.length,
  };
}

export async function updateImportJobSettingsAction(input: {
  jobId: string;
  sourceType: ImportSourceType;
  primarySchemaId: string;
  duplicateMode: ImportDuplicateMode;
  primaryMappings: ImportJobConfig["primaryMappings"];
  embedded: ImportEmbeddedObjectConfig | null;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  try {
    await requireImportJob(supabase, membership.organizationId, input.jobId);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Import not found." };
  }

  const { error } = await supabase
    .from("import_jobs")
    .update({
      source_type: input.sourceType,
      primary_schema_id: input.primarySchemaId,
      duplicate_mode: input.duplicateMode,
      config: {
        primaryMappings: input.primaryMappings,
        embedded: input.embedded ?? undefined,
        warnings: [],
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", input.jobId)
    .eq("organization_id", membership.organizationId);

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true };
}

export async function suggestImportMappingsAction(input: {
  jobId: string;
  sourceType: ImportSourceType;
  primarySchemaId: string;
}): Promise<
  | {
      ok: true;
      primaryMappings: ImportJobConfig["primaryMappings"];
      embeddedMatchColumn: string | null;
    }
  | { ok: false; error: string }
> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  let loaded;
  try {
    loaded = await requireImportJob(supabase, membership.organizationId, input.jobId);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Import not found." };
  }

  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  const schema = schemas.find((item) => item.id === input.primarySchemaId);
  if (!schema) {
    return { ok: false, error: "Object not found." };
  }

  return {
    ok: true,
    primaryMappings: suggestColumnMappings({
      headers: loaded.parsed.headers,
      schema,
      sourceType: input.sourceType,
    }),
    embeddedMatchColumn: suggestEmbeddedMatchColumn(loaded.parsed.headers, input.sourceType),
  };
}

export async function validateImportJobAction(jobId: string): Promise<
  | { ok: true; validation: Awaited<ReturnType<typeof validateImportJob>> }
  | { ok: false; error: string }
> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  let loaded;
  try {
    loaded = await requireImportJob(supabase, membership.organizationId, jobId);
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Import not found." };
  }

  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );
  const primarySchema = schemas.find((schema) => schema.id === loaded.job.primarySchemaId);
  if (!primarySchema) {
    return { ok: false, error: "Primary object not found." };
  }

  const embeddedSchema =
    loaded.config.embedded?.enabled && loaded.config.embedded.schemaId
      ? schemas.find((schema) => schema.id === loaded.config.embedded?.schemaId) ?? null
      : null;

  const validation = await validateImportJob({
    supabase,
    organizationId: membership.organizationId,
    userId: user.id,
    parsed: loaded.parsed,
    primarySchema,
    embeddedSchema,
    duplicateMode: loaded.job.duplicateMode,
    config: loaded.config,
  });

  const schemaSnapshot = buildSchemaSnapshot({
    primary: primarySchema,
    embedded: embeddedSchema,
  });

  const { error } = await supabase
    .from("import_jobs")
    .update({
      status: validation.ok ? "validated" : "draft",
      validation_result: validation,
      schema_snapshot: schemaSnapshot,
      config: {
        ...loaded.config,
        warnings: validation.warnings,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId)
    .eq("organization_id", membership.organizationId);

  if (error) {
    return { ok: false, error: error.message };
  }

  return { ok: true, validation };
}

export async function listImportJobsAction() {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  return listImportJobsForOrg(supabase, membership.organizationId);
}

export async function getImportJobStatusAction(jobId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const job = await getImportJobById(supabase, membership.organizationId, jobId);
  if (!job) {
    return { ok: false as const, error: "Import job not found." };
  }
  return { ok: true as const, job: job.job, validation: job.validationResult };
}

export async function runImportJobNow(jobId: string): Promise<
  | { ok: true }
  | { ok: false; error: string }
> {
  const membership = await requireWorkspaceAdmin();
  const service = createServiceRoleClient();
  const userClient = await createClient();
  const {
    data: { user },
  } = await userClient.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const result = await executeImportJob(service, {
    organizationId: membership.organizationId,
    userId: user.id,
    jobId,
    locale: await getLocaleFromCookie(),
  });

  revalidatePath("/dashboard/import");
  revalidatePath("/dashboard/import/history");
  return result.ok ? { ok: true } : { ok: false, error: result.error };
}

export async function deleteImportJobAction(
  jobId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const result = await deleteImportJob(supabase, membership.organizationId, jobId);
  if (result.ok) {
    revalidatePath("/dashboard/import/history");
  }
  return result;
}

export async function clearDraftImportsAction(): Promise<
  { ok: true; removed: number } | { ok: false; error: string }
> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const removed = await deleteDraftImportJobsForOrg(supabase, membership.organizationId);
  revalidatePath("/dashboard/import/history");
  return { ok: true, removed };
}

export async function cleanupStaleImportDraftsAction(): Promise<number> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const removed = await deleteStaleImportDraftsForOrg(
    supabase,
    membership.organizationId,
    IMPORT_STALE_DRAFT_MAX_AGE_MS,
  );
  if (removed > 0) {
    revalidatePath("/dashboard/import/history");
  }
  return removed;
}
