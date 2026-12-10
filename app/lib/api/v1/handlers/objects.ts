import {
  canCreateObject,
  canDeleteObject,
  canUpdateObject,
  filterVisibleSchemas,
  serializeApiObject,
} from "@/lib/api/api-permissions";
import {
  apiBadRequest,
  apiForbidden,
  apiInternal,
  apiJson,
  apiNotFound,
  apiConflict,
} from "@/lib/api/responses";
import { createObjectBodySchema, updateObjectBodySchema } from "@/lib/api/schemas/v1";
import type { ApiHandlerContext } from "@/lib/api/with-api-auth";
import { mutationErrorToApiStatus, readJsonBody } from "@/lib/api/with-api-auth";
import {
  apiActorUserId,
  createApiSupabaseClient,
  resolveObjectByApiName,
} from "@/lib/api/resolve-object-by-api-name";
import { loadViewableObject } from "@/lib/api/v1/load-viewable-object";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import {
  createCustomObjectSchema,
  deleteCustomObjectSchema,
  updateCustomObjectApiName,
  updateCustomObjectName,
} from "@/lib/workspace/object-schema-mutations";
import { isUserDeletableObject } from "@/lib/workspace/custom-object-schemas";

export async function handleListObjects(ctx: ApiHandlerContext) {
  const supabase = createApiSupabaseClient();
  const { data: schemas, error } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    ctx.auth.orgId,
  );

  if (error) {
    return apiInternal(error);
  }

  const visible = filterVisibleSchemas(schemas, ctx.auth.capabilities);
  return apiJson({
    objects: visible.map((schema) => serializeApiObject(schema, ctx.auth.capabilities)),
  });
}

export async function handleCreateObject(ctx: ApiHandlerContext) {
  if (!canCreateObject(ctx.auth.capabilities)) {
    return apiForbidden();
  }

  const body = await readJsonBody<unknown>(ctx.request);
  const parsed = createObjectBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiBadRequest(parsed.error.errors[0]?.message ?? "Invalid request body.");
  }

  const supabase = createApiSupabaseClient();
  const result = await createCustomObjectSchema(
    supabase,
    ctx.auth.orgId,
    apiActorUserId(ctx.auth),
    parsed.data.name,
    parsed.data.apiName,
    parsed.data.attachmentsEnabled ?? true,
  );

  if (!result.ok) {
    const mapped = mutationErrorToApiStatus(result.error);
    if (mapped.apiCode === "conflict") {
      return apiConflict(mapped.message);
    }
    if (mapped.apiCode === "bad_request") {
      return apiBadRequest(mapped.message);
    }
    return apiInternal(mapped.message);
  }

  const resolved = await resolveObjectByIdAfterCreate(supabase, ctx.auth.orgId, result.id);
  if (!resolved) {
    return apiJson({ id: result.id });
  }

  return apiJson(
    { object: serializeApiObject(resolved, ctx.auth.capabilities) },
    { status: 201 },
  );
}

async function resolveObjectByIdAfterCreate(
  supabase: ReturnType<typeof createApiSupabaseClient>,
  orgId: string,
  schemaId: string,
) {
  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(supabase, orgId);
  return schemas.find((item) => item.id === schemaId) ?? null;
}

export async function handleGetObject(ctx: ApiHandlerContext, objectApiName: string) {
  const loaded = await loadViewableObject(ctx, objectApiName);
  if (loaded instanceof Response) {
    return loaded;
  }

  return apiJson({
    object: serializeApiObject(loaded.schema, ctx.auth.capabilities),
  });
}

export async function handleUpdateObject(ctx: ApiHandlerContext, objectApiName: string) {
  if (!canUpdateObject(ctx.auth.capabilities)) {
    return apiForbidden();
  }

  const body = await readJsonBody<unknown>(ctx.request);
  const parsed = updateObjectBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiBadRequest(parsed.error.errors[0]?.message ?? "Invalid request body.");
  }

  const loaded = await loadViewableObject(ctx, objectApiName);
  if (loaded instanceof Response) {
    return loaded;
  }
  const { supabase, schema } = loaded;

  const actorId = apiActorUserId(ctx.auth);

  if (parsed.data.name !== undefined) {
    const nameResult = await updateCustomObjectName(
      supabase,
      ctx.auth.orgId,
      actorId,
      schema.id,
      parsed.data.name,
    );
    if (!nameResult.ok) {
      const mapped = mutationErrorToApiStatus(nameResult.error);
      if (mapped.status === 404) return apiNotFound(mapped.message);
      if (mapped.status === 409) return apiConflict(mapped.message);
      if (mapped.status === 400) return apiBadRequest(mapped.message);
      return apiInternal(mapped.message);
    }
  }

  if (parsed.data.apiName !== undefined) {
    const apiResult = await updateCustomObjectApiName(
      supabase,
      ctx.auth.orgId,
      actorId,
      schema.id,
      parsed.data.apiName,
    );
    if (!apiResult.ok) {
      const mapped = mutationErrorToApiStatus(apiResult.error);
      if (mapped.status === 404) return apiNotFound(mapped.message);
      if (mapped.status === 403) return apiForbidden(mapped.message);
      if (mapped.status === 409) return apiConflict(mapped.message);
      if (mapped.status === 400) return apiBadRequest(mapped.message);
      return apiInternal(mapped.message);
    }
  }

  const apiName = parsed.data.apiName ?? schema.apiName;
  return handleGetObject(ctx, apiName);
}

export async function handleDeleteObject(ctx: ApiHandlerContext, objectApiName: string) {
  if (!canDeleteObject(ctx.auth.capabilities)) {
    return apiForbidden();
  }

  const supabase = createApiSupabaseClient();
  const resolved = await resolveObjectByApiName(supabase, ctx.auth.orgId, objectApiName);

  if ("error" in resolved) {
    return apiNotFound("Object not found.");
  }

  if (!isUserDeletableObject(resolved.schema)) {
    return apiForbidden("Default CRM objects cannot be deleted.");
  }

  const result = await deleteCustomObjectSchema(
    supabase,
    ctx.auth.orgId,
    resolved.schema.id,
    { isDefault: resolved.schema.isDefault },
  );

  if (!result.ok) {
    if (result.error === "not_deletable") {
      return apiForbidden("Default CRM objects cannot be deleted.");
    }
    const mapped = mutationErrorToApiStatus(result.error);
    if (mapped.status === 404) return apiNotFound(mapped.message);
    if (mapped.status === 400) return apiBadRequest(mapped.message);
    return apiInternal(mapped.message);
  }

  return apiJson({ deleted: true });
}
