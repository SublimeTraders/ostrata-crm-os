import {
  canCreateRecord,
  canDeleteRecord,
  canUpdateRecord,
  sanitizeRecordValues,
  serializeApiRecord,
} from "@/lib/api/api-permissions";
import {
  apiBadRequest,
  apiForbidden,
  apiInternal,
  apiJson,
  apiNotFound,
} from "@/lib/api/responses";
import { createRecordBodySchema, updateRecordBodySchema } from "@/lib/api/schemas/v1";
import type { ApiHandlerContext } from "@/lib/api/with-api-auth";
import { readJsonBody } from "@/lib/api/with-api-auth";
import { apiActorUserId } from "@/lib/api/resolve-object-by-api-name";
import {
  normalizeApiRecordListPagination,
  parseOptionalQueryInt,
} from "@/lib/api/record-list-pagination";
import { loadViewableObject } from "@/lib/api/v1/load-viewable-object";
import { buildTextSearchFilter } from "@/lib/operations/pilot-text-search";
import {
  createPilotRecord,
  deletePilotRecord,
  getPilotRecord,
  listPilotRecords,
} from "@/lib/workspace/pilot-records";

const loadObjectForRecords = loadViewableObject;

function assertLoaded<T extends { supabase: unknown; schema: unknown }>(
  loaded: T | Response,
): loaded is T {
  return !(loaded instanceof Response);
}

export async function handleListRecords(ctx: ApiHandlerContext, objectApiName: string) {
  const loaded = await loadObjectForRecords(ctx, objectApiName);
  if (!assertLoaded(loaded)) {
    return loaded;
  }

  const url = new URL(ctx.request.url);
  const { limit, offset } = normalizeApiRecordListPagination({
    limit: parseOptionalQueryInt(url.searchParams.get("limit")),
    offset: parseOptionalQueryInt(url.searchParams.get("offset")),
  });
  const q = url.searchParams.get("q")?.trim();

  const textSearch = q ? buildTextSearchFilter(q, "matching") : undefined;

  const result = await listPilotRecords(loaded.supabase, {
    organizationId: ctx.auth.orgId,
    schema: loaded.schema,
    limit,
    offset,
    filters: textSearch ? { textSearch } : undefined,
  });

  if (!result.ok) {
    return apiInternal(result.error);
  }

  return apiJson({
    records: result.records.map((record) =>
      serializeApiRecord(record, loaded.schema, ctx.auth.capabilities),
    ),
    count: result.records.length,
    offset,
    limit,
    hasMore: result.hasMore ?? false,
  });
}

export async function handleCreateRecord(ctx: ApiHandlerContext, objectApiName: string) {
  const loaded = await loadObjectForRecords(ctx, objectApiName);
  if (!assertLoaded(loaded)) {
    return loaded;
  }

  if (!canCreateRecord(ctx.auth.capabilities, loaded.schema.id)) {
    return apiForbidden();
  }

  const body = await readJsonBody<unknown>(ctx.request);
  const parsed = createRecordBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiBadRequest(parsed.error.errors[0]?.message ?? "Invalid request body.");
  }

  const rawValues: Record<string, string> = { ...(parsed.data.fields ?? {}) };
  if (parsed.data.name?.trim()) {
    rawValues.name = parsed.data.name.trim();
  }

  const values = sanitizeRecordValues(
    loaded.schema.id,
    loaded.schema.fields,
    rawValues,
    ctx.auth.capabilities,
  );

  const created = await createPilotRecord(loaded.supabase, {
    organizationId: ctx.auth.orgId,
    userId: apiActorUserId(ctx.auth),
    schema: loaded.schema,
    values,
    webhookContext: { source: "api", actorUserId: apiActorUserId(ctx.auth) },
  });

  if (!created.ok) {
    return apiBadRequest(created.error);
  }

  const { applyEventCalendarSyncAfterCreate } = await import(
    "@/lib/integrations/google/event-calendar-sync"
  );
  const result = await applyEventCalendarSyncAfterCreate(
    loaded.supabase,
    {
      organizationId: ctx.auth.orgId,
      userId: apiActorUserId(ctx.auth),
      schema: loaded.schema,
      recordId: created.recordId,
      recordName: created.recordName,
    },
    created,
  );

  if (!result.ok) {
    return apiBadRequest(result.error);
  }

  return apiJson(
    {
      record: serializeApiRecord(result.record, loaded.schema, ctx.auth.capabilities),
    },
    { status: 201 },
  );
}

export async function handleGetRecord(
  ctx: ApiHandlerContext,
  objectApiName: string,
  recordId: string,
) {
  const loaded = await loadObjectForRecords(ctx, objectApiName);
  if (!assertLoaded(loaded)) {
    return loaded;
  }

  const result = await getPilotRecord(loaded.supabase, {
    organizationId: ctx.auth.orgId,
    schema: loaded.schema,
    recordId,
  });

  if (!result.ok) {
    return apiNotFound(result.error);
  }

  return apiJson({
    record: serializeApiRecord(result.record, loaded.schema, ctx.auth.capabilities),
  });
}

export async function handleUpdateRecord(
  ctx: ApiHandlerContext,
  objectApiName: string,
  recordId: string,
) {
  const loaded = await loadObjectForRecords(ctx, objectApiName);
  if (!assertLoaded(loaded)) {
    return loaded;
  }

  if (!canUpdateRecord(ctx.auth.capabilities, loaded.schema.id)) {
    return apiForbidden();
  }

  const body = await readJsonBody<unknown>(ctx.request);
  const parsed = updateRecordBodySchema.safeParse(body);
  if (!parsed.success) {
    return apiBadRequest(parsed.error.errors[0]?.message ?? "Invalid request body.");
  }

  const rawValues: Record<string, string> = { ...(parsed.data.fields ?? {}) };
  if (parsed.data.name !== undefined) {
    rawValues.name = parsed.data.name;
  }

  const values = sanitizeRecordValues(
    loaded.schema.id,
    loaded.schema.fields,
    rawValues,
    ctx.auth.capabilities,
  );

  const { updatePilotRecordWithEventCalendarSync } = await import(
    "@/lib/integrations/google/event-calendar-sync"
  );

  const updated = await updatePilotRecordWithEventCalendarSync(loaded.supabase, {
    organizationId: ctx.auth.orgId,
    userId: apiActorUserId(ctx.auth),
    schema: loaded.schema,
    recordId,
    values,
    webhookContext: { source: "api", actorUserId: apiActorUserId(ctx.auth) },
  });

  if (!updated.ok) {
    if (updated.notFound) {
      return apiNotFound(updated.error);
    }
    return apiBadRequest(updated.error);
  }

  return apiJson({
    record: serializeApiRecord(updated.record, loaded.schema, ctx.auth.capabilities),
  });
}

export async function handleDeleteRecord(
  ctx: ApiHandlerContext,
  objectApiName: string,
  recordId: string,
) {
  const loaded = await loadObjectForRecords(ctx, objectApiName);
  if (!assertLoaded(loaded)) {
    return loaded;
  }

  if (!canDeleteRecord(ctx.auth.capabilities, loaded.schema.id)) {
    return apiForbidden();
  }

  if (loaded.schema.name === "Events") {
    const { deleteGoogleCalendarEventForPilotRecord } = await import(
      "@/lib/integrations/google/event-calendar-sync"
    );
    const calendarDelete = await deleteGoogleCalendarEventForPilotRecord(loaded.supabase, {
      organizationId: ctx.auth.orgId,
      schema: loaded.schema,
      recordId,
      actingUserId: apiActorUserId(ctx.auth),
    });
    if (!calendarDelete.ok) {
      console.error("[api delete record] Google Calendar delete", calendarDelete.error);
    }
  }

  const result = await deletePilotRecord(loaded.supabase, {
    organizationId: ctx.auth.orgId,
    schemaId: loaded.schema.id,
    recordId,
    schema: loaded.schema,
    webhookContext: { source: "api", actorUserId: apiActorUserId(ctx.auth) },
    actorUserId: apiActorUserId(ctx.auth),
  });

  if (!result.ok) {
    return apiNotFound(result.error);
  }

  return apiJson({ deleted: true });
}
