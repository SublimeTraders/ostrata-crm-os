import type {
  PilotMessageMeta,
  PilotRecordCreatedMeta,
  PilotRecordListMeta,
} from "@/lib/operations/types";

/**
 * Merge several record_created metas (cascade create / sequential creates in
 * one turn) into one renderable meta. A single create keeps the interactive
 * record_created card; multiple creates become a (possibly multi-schema)
 * record_list flagged `createdAccumulated` so later creates keep appending
 * instead of last-write-wins.
 */
export function mergeCreatedMetas(
  metas: PilotRecordCreatedMeta[],
): PilotMessageMeta | undefined {
  if (metas.length === 0) return undefined;
  if (metas.length === 1) return metas[0];

  const fieldsBySchemaId: Record<string, PilotRecordCreatedMeta["fields"]> = {};
  const records: PilotRecordListMeta["records"] = [];
  for (const meta of metas) {
    fieldsBySchemaId[meta.schemaId] ??= meta.fields;
    for (const card of meta.records) {
      records.push({ ...card, schemaId: meta.schemaId, schemaName: meta.schemaName });
    }
  }

  const schemaIds = new Set(metas.map((m) => m.schemaId));
  const multiSchema = schemaIds.size > 1;
  const first = metas[0]!;

  return {
    type: "record_list",
    schemaId: multiSchema ? "" : first.schemaId,
    schemaName: multiSchema ? "" : first.schemaName,
    multiSchema,
    totalCount: records.length,
    hasMore: false,
    fields: first.fields,
    fieldsBySchemaId,
    records,
    createdAccumulated: true,
  };
}

/**
 * Accumulate a new record_created meta onto the existing turn meta:
 * - existing record_created (different record) → merged created list
 * - existing created-accumulated list → append
 * - anything else → the new meta wins (previous behavior)
 */
export function accumulateCreatedMeta(
  existing: PilotMessageMeta | undefined,
  incoming: PilotRecordCreatedMeta,
): PilotMessageMeta {
  if (
    existing?.type === "record_created" &&
    existing.recordId !== incoming.recordId
  ) {
    return mergeCreatedMetas([existing, incoming]) ?? incoming;
  }

  if (existing?.type === "record_list" && existing.createdAccumulated) {
    const fieldsBySchemaId = {
      ...(existing.fieldsBySchemaId ?? {}),
    };
    fieldsBySchemaId[incoming.schemaId] ??= incoming.fields;
    const appended = incoming.records.map((card) => ({
      ...card,
      schemaId: incoming.schemaId,
      schemaName: incoming.schemaName,
    }));
    const records = [...existing.records, ...appended];
    const multiSchema =
      existing.multiSchema || (existing.records[0]?.schemaId ?? incoming.schemaId) !== incoming.schemaId;
    return {
      ...existing,
      multiSchema,
      schemaId: multiSchema ? "" : existing.schemaId,
      schemaName: multiSchema ? "" : existing.schemaName,
      totalCount: records.length,
      fieldsBySchemaId,
      records,
    };
  }

  return incoming;
}
