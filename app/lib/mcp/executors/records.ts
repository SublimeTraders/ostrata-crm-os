import {
  canViewSchema,
  filterVisibleSchemas,
  serializeApiObject,
  serializeApiRecord,
} from "@/lib/api/api-permissions";
import { resolveObjectByApiName } from "@/lib/api/resolve-object-by-api-name";
import type { StructuredSearchFilters } from "@/lib/ai/structured-search-filters";
import { searchRecordsAcrossSchemasWithContext } from "@/lib/operations/pilot-cross-schema-search";
import { normalizeMcpRecordListPagination } from "@/lib/api/record-list-pagination";
import { resolveSearchFilters } from "@/lib/ai/augment-search-filters";
import { buildTextSearchFilter } from "@/lib/operations/pilot-text-search";
import {
  applyPilotPostFetchFilters,
  describePilotFilters,
  pilotFiltersNeedPostFetch,
} from "@/lib/operations/pilot-record-filters";
import { getMcpExecutorContext } from "@/lib/mcp/context";
import { mcpErrorResult, mcpTextResult } from "@/lib/mcp/helpers";
import {
  canCreateRecord,
  canDeleteRecord,
  canUpdateRecord,
  sanitizeRecordValues,
} from "@/lib/api/api-permissions";
import {
  createPilotRecord,
  deletePilotRecord,
  getPilotRecord,
  listPilotRecords,
} from "@/lib/workspace/pilot-records";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  getReverseLookupRelations,
  listRelatedRecords,
} from "@/lib/workspace/related-records";

export async function mcpListObjects() {
  const ctx = getMcpExecutorContext();
  const { data: schemas, error } = await listCustomObjectSchemasEnsuringDefaults(
    ctx.supabase,
    ctx.orgId,
  );
  if (error) {
    return mcpErrorResult(error);
  }
  const visible = filterVisibleSchemas(schemas, ctx.capabilities);
  return mcpTextResult({
    objects: visible.map((schema) => serializeApiObject(schema, ctx.capabilities)),
  });
}

export async function mcpDescribeObject(objectApiName: string) {
  const ctx = getMcpExecutorContext();
  const resolved = await resolveObjectByApiName(ctx.supabase, ctx.orgId, objectApiName);
  if ("error" in resolved) {
    return mcpErrorResult("Object not found.");
  }
  if (!canViewSchema(ctx.capabilities, resolved.schema.id)) {
    return mcpErrorResult("You do not have permission to view this object.");
  }
  return mcpTextResult({ object: serializeApiObject(resolved.schema, ctx.capabilities) });
}

async function resolveTargetSchemas(objectName?: string, objectNames?: string[]) {
  const ctx = getMcpExecutorContext();
  const { data: schemas, error } = await listCustomObjectSchemasEnsuringDefaults(
    ctx.supabase,
    ctx.orgId,
  );
  if (error) {
    return { ok: false as const, error };
  }

  const visible = filterVisibleSchemas(schemas, ctx.capabilities);
  const names = [
    ...(objectNames ?? []),
    ...(objectName?.trim() ? [objectName.trim()] : []),
  ].map((n) => n.toLowerCase());

  if (names.length === 0 || names.includes("all") || names.includes("*")) {
    return { ok: true as const, schemas: visible };
  }

  const matched = visible.filter((schema) =>
    names.some(
      (name) =>
        schema.apiName.toLowerCase() === name ||
        schema.name.toLowerCase() === name,
    ),
  );

  if (matched.length === 0) {
    return { ok: false as const, error: "No matching object types found." };
  }

  return { ok: true as const, schemas: matched };
}

function mergeMcpSearchFilters(
  filters: StructuredSearchFilters | undefined,
  query?: string,
): StructuredSearchFilters | undefined {
  const merged: StructuredSearchFilters = { ...(filters ?? {}) };
  const textQuery = query?.trim() || merged.text_search?.trim();
  if (textQuery) {
    merged.text_search = textQuery;
  }
  return Object.keys(merged).length > 0 ? merged : undefined;
}

function resolveMcpSearchFilters(
  schema: CustomObjectSchemaListItem,
  filters: StructuredSearchFilters | undefined,
  schemas: CustomObjectSchemaListItem[],
) {
  const resolved = resolveSearchFilters(schema, filters, filters?.text_search, {
    trustStructuredFilters: true,
    schemas,
  });
  const explicitQuery = filters?.text_search?.trim();
  if (explicitQuery && !resolved.textSearch?.phrases.length) {
    const textSearch = buildTextSearchFilter(explicitQuery, "matching");
    if (textSearch) {
      resolved.textSearch = textSearch;
    }
  }
  return resolved;
}

export async function mcpSearchRecords(input: {
  object_name?: string;
  object_names?: string[];
  filters?: StructuredSearchFilters;
  query?: string;
  limit?: number;
  offset?: number;
}) {
  const ctx = getMcpExecutorContext();
  const { limit, offset } = normalizeMcpRecordListPagination(input);
  const filters = mergeMcpSearchFilters(input.filters, input.query);
  const resolved = await resolveTargetSchemas(input.object_name, input.object_names);
  if (!resolved.ok) {
    return mcpErrorResult(resolved.error);
  }

  if (resolved.schemas.length === 1) {
    const schema = resolved.schemas[0]!;
    const resolvedFilters = resolveMcpSearchFilters(schema, filters, resolved.schemas);
    const needsPostFetch = pilotFiltersNeedPostFetch(resolvedFilters);
    const listResult = await listPilotRecords(ctx.supabase, {
      organizationId: ctx.orgId,
      schema,
      limit: needsPostFetch ? offset + limit : limit,
      offset: needsPostFetch ? 0 : offset,
      filters: {
        dateRange: resolvedFilters.dateRange,
        fieldFilters: resolvedFilters.fields,
        textSearch: resolvedFilters.textSearch,
      },
    });
    if (!listResult.ok) {
      return mcpErrorResult(listResult.error);
    }
    let records = listResult.records;
    let hasMore = listResult.hasMore ?? false;
    if (needsPostFetch) {
      records = await applyPilotPostFetchFilters(ctx.supabase, {
        organizationId: ctx.orgId,
        parentSchema: schema,
        records,
        filters: resolvedFilters,
        schemas: resolved.schemas,
      });
      hasMore = records.length > offset + limit;
      records = records.slice(offset, offset + limit);
    }
    return mcpTextResult({
      count: records.length,
      offset,
      limit,
      hasMore,
      filterDescription: describePilotFilters(resolvedFilters) || null,
      records: records.map((record) =>
        serializeApiRecord(record, schema, ctx.capabilities),
      ),
    });
  }

  const cross = await searchRecordsAcrossSchemasWithContext({
    organizationId: ctx.orgId,
    supabase: ctx.supabase,
    capabilities: ctx.capabilities,
    schemas: resolved.schemas,
    structured: filters,
    userMessage: filters?.text_search,
    limit,
    offset,
  });

  if (!cross.ok) {
    return mcpErrorResult(cross.error);
  }

  return mcpTextResult({
    count: cross.count,
    offset: cross.offset ?? offset,
    limit: cross.limit ?? limit,
    hasMore: cross.hasMore ?? false,
    filterDescription: cross.filterDescription,
    records: cross.meta.records.map((record) => {
      const schema = resolved.schemas.find((s) => s.id === record.schemaId);
      if (!schema) {
        return {
          id: record.id,
          name: record.name,
          schemaId: record.schemaId,
          schemaName: record.schemaName,
        };
      }
      return {
        schemaName: record.schemaName,
        ...serializeApiRecord(
          {
            id: record.id,
            name: record.name,
            customData: record.customData,
            createdAt: record.createdAt ?? null,
            updatedAt: record.updatedAt,
          },
          schema,
          ctx.capabilities,
        ),
      };
    }),
  });
}

export async function mcpGetRecord(objectApiName: string, recordId: string) {
  const ctx = getMcpExecutorContext();
  const resolved = await resolveObjectByApiName(ctx.supabase, ctx.orgId, objectApiName);
  if ("error" in resolved) {
    return mcpErrorResult("Object not found.");
  }
  if (!canViewSchema(ctx.capabilities, resolved.schema.id)) {
    return mcpErrorResult("Forbidden.");
  }

  const result = await getPilotRecord(ctx.supabase, {
    organizationId: ctx.orgId,
    schema: resolved.schema,
    recordId,
  });
  if (!result.ok) {
    return mcpErrorResult(result.error);
  }

  return mcpTextResult({
    record: serializeApiRecord(result.record, resolved.schema, ctx.capabilities),
  });
}

export async function mcpCreateRecord(
  objectApiName: string,
  input: { name?: string; fields?: Record<string, string> },
) {
  const ctx = getMcpExecutorContext();
  const resolved = await resolveObjectByApiName(ctx.supabase, ctx.orgId, objectApiName);
  if ("error" in resolved) {
    return mcpErrorResult("Object not found.");
  }
  if (!canCreateRecord(ctx.capabilities, resolved.schema.id)) {
    return mcpErrorResult("You do not have permission to create records on this object.");
  }

  const rawValues: Record<string, string> = { ...(input.fields ?? {}) };
  if (input.name?.trim()) {
    rawValues.name = input.name.trim();
  }

  const values = sanitizeRecordValues(
    resolved.schema.id,
    resolved.schema.fields,
    rawValues,
    ctx.capabilities,
  );

  const created = await createPilotRecord(ctx.supabase, {
    organizationId: ctx.orgId,
    userId: ctx.userId,
    schema: resolved.schema,
    values,
    webhookContext: { source: "mcp", actorUserId: ctx.userId },
  });

  if (!created.ok) {
    return mcpErrorResult(created.error);
  }

  const loaded = await getPilotRecord(ctx.supabase, {
    organizationId: ctx.orgId,
    schema: resolved.schema,
    recordId: created.recordId,
  });

  if (!loaded.ok) {
    return mcpTextResult({ id: created.recordId, name: created.recordName });
  }

  return mcpTextResult({
    record: serializeApiRecord(loaded.record, resolved.schema, ctx.capabilities),
  });
}

export async function mcpUpdateRecord(
  objectApiName: string,
  recordId: string,
  input: { name?: string; fields?: Record<string, string> },
) {
  const ctx = getMcpExecutorContext();
  const resolved = await resolveObjectByApiName(ctx.supabase, ctx.orgId, objectApiName);
  if ("error" in resolved) {
    return mcpErrorResult("Object not found.");
  }
  if (!canUpdateRecord(ctx.capabilities, resolved.schema.id)) {
    return mcpErrorResult("Forbidden.");
  }

  const rawValues: Record<string, string> = { ...(input.fields ?? {}) };
  if (input.name !== undefined) {
    rawValues.name = input.name;
  }

  const values = sanitizeRecordValues(
    resolved.schema.id,
    resolved.schema.fields,
    rawValues,
    ctx.capabilities,
  );

  const { updatePilotRecordWithEventCalendarSync } = await import(
    "@/lib/integrations/google/event-calendar-sync"
  );

  const updated = await updatePilotRecordWithEventCalendarSync(ctx.supabase, {
    organizationId: ctx.orgId,
    userId: ctx.userId,
    schema: resolved.schema,
    recordId,
    values,
    webhookContext: { source: "mcp", actorUserId: ctx.userId },
  });

  if (!updated.ok) {
    return mcpErrorResult(updated.error);
  }

  return mcpTextResult({
    record: serializeApiRecord(updated.record, resolved.schema, ctx.capabilities),
  });
}

export async function mcpDeleteRecord(objectApiName: string, recordId: string) {
  const ctx = getMcpExecutorContext();
  const resolved = await resolveObjectByApiName(ctx.supabase, ctx.orgId, objectApiName);
  if ("error" in resolved) {
    return mcpErrorResult("Object not found.");
  }
  if (!canDeleteRecord(ctx.capabilities, resolved.schema.id)) {
    return mcpErrorResult("Forbidden.");
  }

  const result = await deletePilotRecord(ctx.supabase, {
    organizationId: ctx.orgId,
    schemaId: resolved.schema.id,
    recordId,
    schema: resolved.schema,
    webhookContext: { source: "mcp", actorUserId: ctx.userId },
    actorUserId: ctx.userId,
  });

  if (!result.ok) {
    return mcpErrorResult(result.error);
  }

  return mcpTextResult({ deleted: true, recordId });
}

export async function mcpListRelatedRecords(input: {
  objectApiName: string;
  recordId: string;
  childObjectApiName?: string;
  limit?: number;
}) {
  const ctx = getMcpExecutorContext();
  const parentResolved = await resolveObjectByApiName(
    ctx.supabase,
    ctx.orgId,
    input.objectApiName,
  );
  if ("error" in parentResolved) {
    return mcpErrorResult("Parent object not found.");
  }

  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(
    ctx.supabase,
    ctx.orgId,
  );
  const visible = filterVisibleSchemas(schemas ?? [], ctx.capabilities);
  const relations = getReverseLookupRelations(parentResolved.schema, visible);

  const targetRelations = input.childObjectApiName
    ? relations.filter(
        (r) =>
          r.childSchemaName.toLowerCase() === input.childObjectApiName!.toLowerCase() ||
          visible.find((s) => s.id === r.childSchemaId)?.apiName.toLowerCase() ===
            input.childObjectApiName!.toLowerCase(),
      )
    : relations;

  const allRecords: Array<ReturnType<typeof serializeApiRecord> & { relation: string }> = [];

  for (const relation of targetRelations) {
    const childSchema = visible.find((s) => s.id === relation.childSchemaId);
    if (!childSchema) continue;

    const related = await listRelatedRecords(ctx.supabase, {
      organizationId: ctx.orgId,
      parentRecordId: input.recordId,
      childSchema,
      fieldApiName: relation.fieldApiName,
      limit: input.limit ?? 30,
    });

    if (!related.ok) continue;

    for (const record of related.records) {
      allRecords.push({
        relation: relation.childSchemaName,
        ...serializeApiRecord(record, childSchema, ctx.capabilities),
      });
    }
  }

  return mcpTextResult({ records: allRecords });
}
