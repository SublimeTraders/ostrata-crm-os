import {
  canCreateField,
  canDeleteField,
  canUpdateField,
  filterReadableFields,
  serializeApiField,
} from "@/lib/api/api-permissions";
import {
  apiBadRequest,
  apiForbidden,
  apiInternal,
  apiJson,
  apiNotFound,
  apiConflict,
} from "@/lib/api/responses";
import { createFieldBodySchema, updateFieldBodySchema } from "@/lib/api/schemas/v1";
import type { ApiHandlerContext } from "@/lib/api/with-api-auth";
import { mutationErrorToApiStatus, readJsonBody } from "@/lib/api/with-api-auth";
import {
  apiActorUserId,
  resolveObjectByApiName,
} from "@/lib/api/resolve-object-by-api-name";
import { loadViewableObject } from "@/lib/api/v1/load-viewable-object";
import {
  appendFieldToObjectSchema,
  changeFieldTypeOnObjectSchema,
  removeFieldFromObjectSchema,
  updateFieldApiNameOnObjectSchema,
  updateFieldNameOnObjectSchema,
  updateSelectFieldOptionsOnObjectSchema,
  updateCurrencyCodeOnObjectSchema,
} from "@/lib/workspace/object-schema-mutations";
import { getCustomObjectSchema } from "@/lib/workspace/custom-object-schemas";
import { canReadField } from "@/lib/workspace/permission-resolution";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

const loadObject = loadViewableObject;

function findFieldByApiName(
  schema: { fields: SchemaFieldDefinition[] },
  fieldApiName: string,
): SchemaFieldDefinition | null {
  const normalized = fieldApiName.trim().toLowerCase();
  return schema.fields.find((field) => field.apiName.toLowerCase() === normalized) ?? null;
}

export async function handleListFields(ctx: ApiHandlerContext, objectApiName: string) {
  const loaded = await loadObject(ctx, objectApiName);
  if (loaded instanceof Response) {
    return loaded;
  }

  const fields = filterReadableFields(
    loaded.schema.id,
    loaded.schema.fields,
    ctx.auth.capabilities,
  ).map(serializeApiField);

  return apiJson({ fields });
}

export async function handleGetField(
  ctx: ApiHandlerContext,
  objectApiName: string,
  fieldApiName: string,
) {
  const loaded = await loadObject(ctx, objectApiName);
  if (loaded instanceof Response) {
    return loaded;
  }

  const field = findFieldByApiName(loaded.schema, fieldApiName);
  if (!field || !canReadField(ctx.auth.capabilities, loaded.schema.id, field.apiName)) {
    return apiNotFound("Field not found.");
  }

  return apiJson({ field: serializeApiField(field) });
}

export async function handleCreateField(ctx: ApiHandlerContext, objectApiName: string) {
  if (!canCreateField(ctx.auth.capabilities)) {
    return apiForbidden();
  }

  const body = await readJsonBody<unknown>(ctx.request);
  const parsed = createFieldBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiBadRequest(parsed.error.errors[0]?.message ?? "Invalid request body.");
  }

  const loaded = await loadObject(ctx, objectApiName);
  if (loaded instanceof Response) {
    return loaded;
  }

  if (parsed.data.type === "select" && !parsed.data.selectOptions?.length) {
    return apiBadRequest("selectOptions are required for select fields.");
  }

  let lookupTargetSchemaId: string | undefined;
  if (parsed.data.type === "lookup") {
    if (!parsed.data.lookupTargetObjectApiName) {
      return apiBadRequest("lookupTargetObjectApiName is required for lookup fields.");
    }
    const target = await resolveObjectByApiName(
      loaded.supabase,
      ctx.auth.orgId,
      parsed.data.lookupTargetObjectApiName,
    );
    if ("error" in target) {
      return apiBadRequest("Lookup target object not found.");
    }
    lookupTargetSchemaId = target.schema.id;
  }

  const result = await appendFieldToObjectSchema(
    loaded.supabase,
    ctx.auth.orgId,
    apiActorUserId(ctx.auth),
    loaded.schema.id,
    {
      name: parsed.data.name,
      apiName: parsed.data.apiName,
      type: parsed.data.type,
      required: parsed.data.required ?? false,
      lookup: lookupTargetSchemaId
        ? { targetSchemaId: lookupTargetSchemaId, cardinality: "one" as const }
        : undefined,
      selectOptions: parsed.data.selectOptions,
      currencyCode: parsed.data.currencyCode,
      autoNumberFormat: parsed.data.autoNumberFormat,
      autoNumberStart: parsed.data.autoNumberStart,
    },
  );

  if (!result.ok) {
    const mapped = mutationErrorToApiStatus(result.error);
    if (mapped.status === 404) return apiNotFound(mapped.message);
    if (mapped.status === 409) return apiConflict(mapped.message);
    if (mapped.status === 400) return apiBadRequest(mapped.message);
    return apiInternal(mapped.message);
  }

  const fieldResponse = await handleGetField(ctx, objectApiName, result.apiName);
  if (fieldResponse.status === 200) {
    const body = await fieldResponse.clone().json();
    return apiJson(body.data, { status: 201 });
  }
  return fieldResponse;
}

export async function handleUpdateField(
  ctx: ApiHandlerContext,
  objectApiName: string,
  fieldApiName: string,
) {
  if (!canUpdateField(ctx.auth.capabilities)) {
    return apiForbidden();
  }

  const body = await readJsonBody<unknown>(ctx.request);
  const parsed = updateFieldBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiBadRequest(parsed.error.errors[0]?.message ?? "Invalid request body.");
  }

  const loaded = await loadObject(ctx, objectApiName);
  if (loaded instanceof Response) {
    return loaded;
  }

  const field = findFieldByApiName(loaded.schema, fieldApiName);
  if (!field) {
    return apiNotFound("Field not found.");
  }

  const actorId = apiActorUserId(ctx.auth);
  const schemaId = loaded.schema.id;

  if (parsed.data.name !== undefined) {
    const result = await updateFieldNameOnObjectSchema(
      loaded.supabase,
      ctx.auth.orgId,
      actorId,
      schemaId,
      field.apiName,
      parsed.data.name,
    );
    if (!result.ok) {
      const mapped = mutationErrorToApiStatus(result.error);
      if (mapped.status === 404) return apiNotFound(mapped.message);
      if (mapped.status === 409) return apiConflict(mapped.message);
      return apiBadRequest(mapped.message);
    }
  }

  let currentApiName = field.apiName;
  if (parsed.data.apiName !== undefined) {
    const result = await updateFieldApiNameOnObjectSchema(
      loaded.supabase,
      ctx.auth.orgId,
      actorId,
      schemaId,
      currentApiName,
      parsed.data.apiName,
    );
    if (!result.ok) {
      const mapped = mutationErrorToApiStatus(result.error);
      if (mapped.status === 404) return apiNotFound(mapped.message);
      if (mapped.status === 409) return apiConflict(mapped.message);
      return apiBadRequest(mapped.message);
    }
    currentApiName = result.apiName;
  }

  if (parsed.data.type !== undefined) {
    const result = await changeFieldTypeOnObjectSchema(
      loaded.supabase,
      ctx.auth.orgId,
      actorId,
      schemaId,
      currentApiName,
      parsed.data.type,
    );
    if (!result.ok) {
      const mapped = mutationErrorToApiStatus(result.error);
      return apiBadRequest(mapped.message);
    }
  }

  if (parsed.data.selectOptions !== undefined) {
    const result = await updateSelectFieldOptionsOnObjectSchema(
      loaded.supabase,
      ctx.auth.orgId,
      actorId,
      schemaId,
      currentApiName,
      parsed.data.selectOptions,
    );
    if (!result.ok) {
      const mapped = mutationErrorToApiStatus(result.error);
      return apiBadRequest(mapped.message);
    }
  }

  if (parsed.data.currencyCode !== undefined) {
    const result = await updateCurrencyCodeOnObjectSchema(
      loaded.supabase,
      ctx.auth.orgId,
      actorId,
      schemaId,
      currentApiName,
      parsed.data.currencyCode,
    );
    if (!result.ok) {
      const mapped = mutationErrorToApiStatus(result.error);
      return apiBadRequest(mapped.message);
    }
  }

  const refreshed = await getCustomObjectSchema(loaded.supabase, ctx.auth.orgId, schemaId);
  const updatedField = refreshed.data
    ? findFieldByApiName(refreshed.data, currentApiName)
    : null;

  if (!updatedField) {
    return apiNotFound("Field not found.");
  }

  return apiJson({ field: serializeApiField(updatedField) });
}

export async function handleDeleteField(
  ctx: ApiHandlerContext,
  objectApiName: string,
  fieldApiName: string,
) {
  if (!canDeleteField(ctx.auth.capabilities)) {
    return apiForbidden();
  }

  const loaded = await loadObject(ctx, objectApiName);
  if (loaded instanceof Response) {
    return loaded;
  }

  const field = findFieldByApiName(loaded.schema, fieldApiName);
  if (!field) {
    return apiNotFound("Field not found.");
  }

  const result = await removeFieldFromObjectSchema(
    loaded.supabase,
    ctx.auth.orgId,
    apiActorUserId(ctx.auth),
    loaded.schema.id,
    field.apiName,
  );

  if (!result.ok) {
    const mapped = mutationErrorToApiStatus(result.error);
    if (mapped.status === 404) return apiNotFound(mapped.message);
    return apiBadRequest(mapped.message);
  }

  return apiJson({ deleted: true });
}
