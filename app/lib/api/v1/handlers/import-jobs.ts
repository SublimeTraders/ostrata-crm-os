import { canBulkImport } from "@/lib/api/api-permissions";
import {
  apiActorUserId,
  createApiSupabaseClient,
  resolveObjectByApiName,
} from "@/lib/api/resolve-object-by-api-name";
import {
  apiAccepted,
  apiBadRequest,
  apiForbidden,
  apiInternal,
  apiJson,
  apiNotFound,
} from "@/lib/api/responses";
import {
  createImportJobBodySchema,
  importEmbeddedConfigSchema,
  updateImportJobBodySchema,
} from "@/lib/api/schemas/v1-import";
import type { ApiHandlerContext } from "@/lib/api/with-api-auth";
import { readJsonBody } from "@/lib/api/with-api-auth";
import {
  serializeImportJobDetail,
  serializeImportJobListItem,
} from "@/lib/api/v1/serialize-import-job";
import {
  createImportJobDraft,
  deleteAbandonedImportJobsForUser,
  deleteImportJob,
  getImportJobById,
  listImportJobsForOrg,
} from "@/lib/import/import-jobs";
import { parseImportFileBuffer } from "@/lib/import/parse-file";
import { executeImportJob } from "@/lib/import/run-import-job-core";
import { parseLocaleFromCookieHeader } from "@/lib/i18n/locale";
import { suggestColumnMappings } from "@/lib/import/suggest-mappings";
import type {
  ImportDuplicateMode,
  ImportEmbeddedObjectConfig,
  ImportJobConfig,
  ImportSourceType,
  ParsedImportFile,
} from "@/lib/import/types";
import {
  buildSchemaSnapshot,
  validateImportJob,
} from "@/lib/import/validate-import";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { z } from "zod";

function requireBulkImportAccess(ctx: ApiHandlerContext) {
  if (!canBulkImport(ctx.auth)) {
    return apiForbidden(
      "Bulk import requires a workspace admin permission profile on the API key.",
    );
  }
  return null;
}

async function loadSchemas(ctx: ApiHandlerContext) {
  const supabase = createApiSupabaseClient();
  const { data: schemas, error } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    ctx.auth.orgId,
  );
  if (error) {
    return apiInternal();
  }
  return { supabase, schemas };
}

function assertSchemasLoaded<T extends { supabase: unknown; schemas: unknown }>(
  loaded: T | Response,
): loaded is T {
  return !(loaded instanceof Response);
}

function resolveEmbeddedConfig(
  embedded: z.infer<typeof importEmbeddedConfigSchema> | null | undefined,
  schemas: CustomObjectSchemaListItem[],
): ImportEmbeddedObjectConfig | null {
  if (!embedded?.enabled) {
    return null;
  }
  const schema = schemas.find(
    (item) => item.apiName.toLowerCase() === embedded.objectApiName.trim().toLowerCase(),
  );
  if (!schema) {
    return null;
  }
  return {
    enabled: true,
    schemaId: schema.id,
    schemaName: schema.name,
    linkFieldApiName: embedded.linkFieldApiName,
    matchKeyColumn: embedded.matchKeyColumn,
    mappings: embedded.mappings,
  };
}

function serializeEmbeddedForApi(
  embedded: ImportEmbeddedObjectConfig | undefined,
  schemas: CustomObjectSchemaListItem[],
) {
  if (!embedded?.enabled) {
    return null;
  }
  const schema = schemas.find((item) => item.id === embedded.schemaId);
  return {
    enabled: true as const,
    objectApiName: schema?.apiName ?? embedded.schemaName,
    linkFieldApiName: embedded.linkFieldApiName,
    matchKeyColumn: embedded.matchKeyColumn,
    mappings: embedded.mappings,
  };
}

function serializeConfigForApi(config: ImportJobConfig, schemas: CustomObjectSchemaListItem[]) {
  return {
    primaryMappings: config.primaryMappings,
    embedded: serializeEmbeddedForApi(config.embedded, schemas),
    warnings: config.warnings,
  };
}

async function resolvePrimarySchema(
  supabase: ReturnType<typeof createApiSupabaseClient>,
  organizationId: string,
  objectApiName: string,
) {
  const resolved = await resolveObjectByApiName(supabase, organizationId, objectApiName);
  if ("error" in resolved) {
    return null;
  }
  return resolved.schema;
}

export async function handleListImportJobs(ctx: ApiHandlerContext) {
  const denied = requireBulkImportAccess(ctx);
  if (denied) {
    return denied;
  }

  const supabase = createApiSupabaseClient();
  const url = new URL(ctx.request.url);
  const limitRaw = url.searchParams.get("limit");
  const limit = limitRaw ? Math.min(Math.max(parseInt(limitRaw, 10) || 25, 1), 100) : 25;

  const jobs = await listImportJobsForOrg(supabase, ctx.auth.orgId, limit);
  return apiJson({
    jobs: jobs.map(serializeImportJobListItem),
  });
}

export async function handleCreateImportJob(ctx: ApiHandlerContext) {
  const denied = requireBulkImportAccess(ctx);
  if (denied) {
    return denied;
  }

  const contentType = ctx.request.headers.get("content-type")?.toLowerCase() ?? "";
  let parsedFile: ParsedImportFile;
  let body: z.infer<typeof createImportJobBodySchema>;

  if (contentType.includes("multipart/form-data")) {
    const formData = await ctx.request.formData().catch(() => null);
    const file = formData?.get("file");
    if (!(file instanceof File)) {
      return apiBadRequest("Multipart requests must include a file field.");
    }
    const buffer = await file.arrayBuffer();
    const parsed = parseImportFileBuffer(buffer, file.name);
    if (!parsed.ok) {
      return apiBadRequest(parsed.error);
    }
    parsedFile = parsed.data;

    const primaryObjectApiName = formData?.get("primaryObjectApiName");
    if (typeof primaryObjectApiName !== "string" || !primaryObjectApiName.trim()) {
      return apiBadRequest("primaryObjectApiName is required.");
    }

    body = {
      fileName: parsed.data.fileName,
      headers: parsed.data.headers,
      rows: parsed.data.rows,
      primaryObjectApiName: primaryObjectApiName.trim(),
      sourceType: (formData?.get("sourceType") as ImportSourceType | null) ?? "spreadsheet",
      duplicateMode: (formData?.get("duplicateMode") as ImportDuplicateMode | null) ?? "update",
    };
  } else {
    const json = await readJsonBody<unknown>(ctx.request);
    const parsedBody = createImportJobBodySchema.safeParse(json);
    if (!parsedBody.success) {
      return apiBadRequest(parsedBody.error.errors[0]?.message ?? "Invalid request body.");
    }
    body = parsedBody.data;
    parsedFile = {
      fileName: body.fileName,
      headers: body.headers,
      rows: body.rows,
    };
  }

  const loaded = await loadSchemas(ctx);
  if (!assertSchemasLoaded(loaded)) {
    return loaded;
  }

  const primarySchema = await resolvePrimarySchema(
    loaded.supabase,
    ctx.auth.orgId,
    body.primaryObjectApiName,
  );
  if (!primarySchema) {
    return apiBadRequest(`Object "${body.primaryObjectApiName}" not found.`);
  }

  const embedded = resolveEmbeddedConfig(body.embedded, loaded.schemas);
  if (body.embedded?.enabled && !embedded) {
    return apiBadRequest(`Embedded object "${body.embedded.objectApiName}" not found.`);
  }

  const sourceType = body.sourceType ?? "spreadsheet";
  const primaryMappings =
    body.primaryMappings ??
    suggestColumnMappings({
      headers: parsedFile.headers,
      schema: primarySchema,
      sourceType,
    });

  const userId = apiActorUserId(ctx.auth);
  await deleteAbandonedImportJobsForUser(loaded.supabase, ctx.auth.orgId, userId);

  const config: ImportJobConfig = {
    primaryMappings,
    embedded: embedded ?? undefined,
    warnings: [],
  };

  const jobId = await createImportJobDraft(loaded.supabase, {
    organizationId: ctx.auth.orgId,
    userId,
    fileName: parsedFile.fileName,
    parsed: parsedFile,
    sourceType,
    primarySchemaId: primarySchema.id,
    duplicateMode: body.duplicateMode ?? "update",
    config,
    status: "draft",
  });

  const detail = await getImportJobById(loaded.supabase, ctx.auth.orgId, jobId);
  if (!detail) {
    return apiInternal();
  }

  return apiJson(
    {
      job: serializeImportJobDetail({
        job: detail.job,
        config: serializeConfigForApi(detail.config, loaded.schemas),
        validation: detail.validationResult,
      }),
    },
    { status: 201 },
  );
}

export async function handleGetImportJob(ctx: ApiHandlerContext, jobId: string) {
  const denied = requireBulkImportAccess(ctx);
  if (denied) {
    return denied;
  }

  const loaded = await loadSchemas(ctx);
  if (!assertSchemasLoaded(loaded)) {
    return loaded;
  }

  const detail = await getImportJobById(loaded.supabase, ctx.auth.orgId, jobId);
  if (!detail) {
    return apiNotFound("Import job not found.");
  }

  return apiJson({
    job: serializeImportJobDetail({
      job: detail.job,
      config: serializeConfigForApi(detail.config, loaded.schemas),
      validation: detail.validationResult,
    }),
  });
}

export async function handleUpdateImportJob(ctx: ApiHandlerContext, jobId: string) {
  const denied = requireBulkImportAccess(ctx);
  if (denied) {
    return denied;
  }

  const json = await readJsonBody<unknown>(ctx.request);
  const parsed = updateImportJobBodySchema.safeParse(json);
  if (!parsed.success) {
    return apiBadRequest(parsed.error.errors[0]?.message ?? "Invalid request body.");
  }

  const loaded = await loadSchemas(ctx);
  if (!assertSchemasLoaded(loaded)) {
    return loaded;
  }

  const existing = await getImportJobById(loaded.supabase, ctx.auth.orgId, jobId);
  if (!existing) {
    return apiNotFound("Import job not found.");
  }

  if (existing.job.status === "running" || existing.job.status === "pending") {
    return apiBadRequest("Cannot update an import that is running.");
  }

  let primarySchemaId = existing.job.primarySchemaId;
  if (parsed.data.primaryObjectApiName) {
    const primarySchema = await resolvePrimarySchema(
      loaded.supabase,
      ctx.auth.orgId,
      parsed.data.primaryObjectApiName,
    );
    if (!primarySchema) {
      return apiBadRequest(`Object "${parsed.data.primaryObjectApiName}" not found.`);
    }
    primarySchemaId = primarySchema.id;
  }

  const embedded =
    parsed.data.embedded === undefined
      ? existing.config.embedded
      : resolveEmbeddedConfig(parsed.data.embedded, loaded.schemas);
  if (parsed.data.embedded?.enabled && !embedded) {
    return apiBadRequest(`Embedded object "${parsed.data.embedded.objectApiName}" not found.`);
  }

  const config: ImportJobConfig = {
    primaryMappings: parsed.data.primaryMappings ?? existing.config.primaryMappings,
    embedded: parsed.data.embedded === null ? undefined : embedded ?? undefined,
    warnings: [],
  };

  const { error } = await loaded.supabase
    .from("import_jobs")
    .update({
      source_type: parsed.data.sourceType ?? existing.job.sourceType,
      primary_schema_id: primarySchemaId,
      duplicate_mode: parsed.data.duplicateMode ?? existing.job.duplicateMode,
      config,
      status: "draft",
      validation_result: null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId)
    .eq("organization_id", ctx.auth.orgId);

  if (error) {
    console.error("[api/import] update", error);
    return apiInternal();
  }

  const detail = await getImportJobById(loaded.supabase, ctx.auth.orgId, jobId);
  if (!detail) {
    return apiNotFound("Import job not found.");
  }

  return apiJson({
    job: serializeImportJobDetail({
      job: detail.job,
      config: serializeConfigForApi(detail.config, loaded.schemas),
      validation: detail.validationResult,
    }),
  });
}

export async function handleDeleteImportJob(ctx: ApiHandlerContext, jobId: string) {
  const denied = requireBulkImportAccess(ctx);
  if (denied) {
    return denied;
  }

  const supabase = createApiSupabaseClient();
  const result = await deleteImportJob(supabase, ctx.auth.orgId, jobId);
  if (!result.ok) {
    if (result.error === "Import not found.") {
      return apiNotFound(result.error);
    }
    return apiBadRequest(result.error);
  }

  return apiJson({ deleted: true });
}

export async function handleValidateImportJob(ctx: ApiHandlerContext, jobId: string) {
  const denied = requireBulkImportAccess(ctx);
  if (denied) {
    return denied;
  }

  const loaded = await loadSchemas(ctx);
  if (!assertSchemasLoaded(loaded)) {
    return loaded;
  }

  const existing = await getImportJobById(loaded.supabase, ctx.auth.orgId, jobId);
  if (!existing) {
    return apiNotFound("Import job not found.");
  }

  const primarySchema = loaded.schemas.find((schema) => schema.id === existing.job.primarySchemaId);
  if (!primarySchema) {
    return apiBadRequest("Primary object not found.");
  }

  const embeddedSchema =
    existing.config.embedded?.enabled && existing.config.embedded.schemaId
      ? loaded.schemas.find((schema) => schema.id === existing.config.embedded?.schemaId) ?? null
      : null;

  const validation = await validateImportJob({
    supabase: loaded.supabase,
    organizationId: ctx.auth.orgId,
    userId: apiActorUserId(ctx.auth),
    parsed: existing.parsed,
    primarySchema,
    embeddedSchema,
    duplicateMode: existing.job.duplicateMode,
    config: existing.config,
  });

  const schemaSnapshot = buildSchemaSnapshot({
    primary: primarySchema,
    embedded: embeddedSchema,
  });

  const { error } = await loaded.supabase
    .from("import_jobs")
    .update({
      status: validation.ok ? "validated" : "draft",
      validation_result: validation,
      schema_snapshot: schemaSnapshot,
      config: {
        ...existing.config,
        warnings: validation.warnings,
      },
      updated_at: new Date().toISOString(),
    })
    .eq("id", jobId)
    .eq("organization_id", ctx.auth.orgId);

  if (error) {
    console.error("[api/import] validate", error);
    return apiInternal();
  }

  const detail = await getImportJobById(loaded.supabase, ctx.auth.orgId, jobId);
  if (!detail) {
    return apiNotFound("Import job not found.");
  }

  return apiJson({
    job: serializeImportJobDetail({
      job: detail.job,
      config: serializeConfigForApi(detail.config, loaded.schemas),
      validation: detail.validationResult,
    }),
  });
}

export async function handleRunImportJob(ctx: ApiHandlerContext, jobId: string) {
  const denied = requireBulkImportAccess(ctx);
  if (denied) {
    return denied;
  }

  const supabase = createApiSupabaseClient();
  const userId = apiActorUserId(ctx.auth);

  const waitUntil = (ctx.request as Request & { waitUntil?: (promise: Promise<unknown>) => void })
    .waitUntil;

  const locale = parseLocaleFromCookieHeader(ctx.request.headers.get("cookie"));

  const work = executeImportJob(supabase, {
    organizationId: ctx.auth.orgId,
    userId,
    jobId,
    locale,
  });

  if (typeof waitUntil === "function") {
    waitUntil(
      work.catch((error) => {
        console.error("[api/import] run", error);
      }),
    );
    return apiAccepted({ jobId, status: "running" });
  }

  let result: Awaited<ReturnType<typeof executeImportJob>>;
  try {
    result = await work;
  } catch (error) {
    console.error("[api/import] run", error);
    return apiInternal();
  }
  if (!result.ok) {
    return apiBadRequest(result.error);
  }

  const detail = await getImportJobById(supabase, ctx.auth.orgId, jobId);
  if (!detail) {
    return apiNotFound("Import job not found.");
  }

  return apiJson({
    job: serializeImportJobListItem(detail.job),
    result: result.summary,
  });
}
