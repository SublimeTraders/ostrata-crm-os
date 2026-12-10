import type { SupabaseClient } from "@supabase/supabase-js";

import {
  findExistingRecordMatch,
  loadMatchIndex,
  resolveDuplicateAction,
} from "@/lib/import/match-records";
import { normalizeNameForMatch } from "@/lib/import/normalize-match";
import type {
  ImportDuplicateMode,
  ImportEmbeddedObjectConfig,
  ImportJobConfig,
  ImportResultSummary,
  ParsedImportFile,
} from "@/lib/import/types";
import {
  buildEmbeddedRows,
  mapRowValues,
} from "@/lib/import/validate-import";
import { applyEventCalendarSyncAfterCreate } from "@/lib/integrations/google/event-calendar-sync";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { createPilotRecord, updatePilotRecord } from "@/lib/workspace/pilot-records";

const EVENTS_OBJECT_NAME = "Events";

function valuesForWrite(
  mapped: Record<string, string>,
  action: "create" | "update",
): Record<string, string> {
  if (action === "create") {
    return mapped;
  }
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(mapped)) {
    if (value.trim()) {
      next[key] = value.trim();
    }
  }
  return next;
}

async function upsertEmbeddedRecords(input: {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  schema: CustomObjectSchemaListItem;
  embedded: ImportEmbeddedObjectConfig;
  parsed: ParsedImportFile;
  duplicateMode: ImportDuplicateMode;
}): Promise<{
  map: Map<string, string>;
  summary: Pick<
    ImportResultSummary,
    "embeddedCreated" | "embeddedUpdated" | "embeddedSkipped"
  >;
  error: string | null;
}> {
  const map = new Map<string, string>();
  const summary = {
    embeddedCreated: 0,
    embeddedUpdated: 0,
    embeddedSkipped: 0,
  };

  const embeddedRows = buildEmbeddedRows({
    parsed: input.parsed,
    embedded: input.embedded,
  });
  const index = await loadMatchIndex(input.supabase, input.organizationId, input.schema);

  for (const [normalizedKey, values] of embeddedRows.entries()) {
    const recordValues = {
      ...values,
      name: values.name?.trim() || normalizedKey,
    };
    const existing = await findExistingRecordMatch(input.supabase, {
      organizationId: input.organizationId,
      schema: input.schema,
      values: recordValues,
      index,
    });
    const action = resolveDuplicateAction(input.duplicateMode, existing);

    if (action === "skip" && existing) {
      map.set(normalizedKey, existing.id);
      summary.embeddedSkipped += 1;
      continue;
    }

    if (action === "update" && existing) {
      const updated = await updatePilotRecord(input.supabase, {
        organizationId: input.organizationId,
        userId: input.userId,
        schema: input.schema,
        recordId: existing.id,
        values: valuesForWrite(recordValues, "update"),
        webhookContext: { source: "import", actorUserId: input.userId },
      });
      if (!updated.ok) {
        return { map, summary, error: updated.error };
      }
      map.set(normalizedKey, existing.id);
      summary.embeddedUpdated += 1;
      continue;
    }

    const created = await createPilotRecord(input.supabase, {
      organizationId: input.organizationId,
      userId: input.userId,
      schema: input.schema,
      values: recordValues,
      webhookContext: { source: "import", actorUserId: input.userId },
    });
    if (!created.ok) {
      return { map, summary, error: created.error };
    }
    map.set(normalizedKey, created.recordId);
    summary.embeddedCreated += 1;
    index.byName.set(normalizedKey, { id: created.recordId, name: recordValues.name });
  }

  return { map, summary, error: null };
}

async function writePrimaryRecord(input: {
  supabase: SupabaseClient;
  organizationId: string;
  userId: string;
  schema: CustomObjectSchemaListItem;
  values: Record<string, string>;
  duplicateMode: ImportDuplicateMode;
  index: Awaited<ReturnType<typeof loadMatchIndex>>;
}): Promise<
  | { ok: true; action: "create" | "update" | "skip" }
  | { ok: false; error: string }
> {
  const existing = await findExistingRecordMatch(input.supabase, {
    organizationId: input.organizationId,
    schema: input.schema,
    values: input.values,
    index: input.index,
  });
  const action = resolveDuplicateAction(input.duplicateMode, existing);

  if (action === "skip") {
    return { ok: true, action: "skip" };
  }

  if (action === "update" && existing) {
    const writeValues = valuesForWrite(input.values, "update");
    if (input.schema.name === EVENTS_OBJECT_NAME) {
      const { updatePilotRecordWithEventCalendarSync } = await import(
        "@/lib/integrations/google/event-calendar-sync"
      );
      const updated = await updatePilotRecordWithEventCalendarSync(input.supabase, {
        organizationId: input.organizationId,
        userId: input.userId,
        schema: input.schema,
        recordId: existing.id,
        values: writeValues,
        webhookContext: { source: "import", actorUserId: input.userId },
      });
      if (!updated.ok) {
        return { ok: false, error: updated.error };
      }
    } else {
      const updated = await updatePilotRecord(input.supabase, {
        organizationId: input.organizationId,
        userId: input.userId,
        schema: input.schema,
        recordId: existing.id,
        values: writeValues,
        webhookContext: { source: "import", actorUserId: input.userId },
      });
      if (!updated.ok) {
        return { ok: false, error: updated.error };
      }
    }

    return { ok: true, action: "update" };
  }

  const created = await createPilotRecord(input.supabase, {
    organizationId: input.organizationId,
    userId: input.userId,
    schema: input.schema,
    values: input.values,
    webhookContext: { source: "import", actorUserId: input.userId },
  });
  if (!created.ok) {
    return { ok: false, error: created.error };
  }

  if (input.schema.name === EVENTS_OBJECT_NAME) {
    const synced = await applyEventCalendarSyncAfterCreate(input.supabase, {
      organizationId: input.organizationId,
      userId: input.userId,
      schema: input.schema,
      recordId: created.recordId,
      recordName: created.recordName,
    }, created);
    if (!synced.ok) {
      return { ok: false, error: synced.error };
    }
  }

  return { ok: true, action: "create" };
}

export async function processImportJob(
  supabase: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    primarySchemaId: string;
    duplicateMode: ImportDuplicateMode;
    parsed: ParsedImportFile;
    config: ImportJobConfig;
  },
): Promise<{ ok: true; summary: ImportResultSummary } | { ok: false; error: string }> {
  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    input.organizationId,
  );
  const primarySchema = schemas.find((schema) => schema.id === input.primarySchemaId);
  if (!primarySchema) {
    return { ok: false, error: "Primary object no longer exists." };
  }

  const embeddedSchema =
    input.config.embedded?.enabled && input.config.embedded.schemaId
      ? schemas.find((schema) => schema.id === input.config.embedded?.schemaId) ?? null
      : null;

  const summary: ImportResultSummary = {
    primaryCreated: 0,
    primaryUpdated: 0,
    primarySkipped: 0,
    embeddedCreated: 0,
    embeddedUpdated: 0,
    embeddedSkipped: 0,
  };

  let embeddedMap = new Map<string, string>();
  if (embeddedSchema && input.config.embedded?.enabled) {
    const embeddedResult = await upsertEmbeddedRecords({
      supabase,
      organizationId: input.organizationId,
      userId: input.userId,
      schema: embeddedSchema,
      embedded: input.config.embedded,
      parsed: input.parsed,
      duplicateMode: input.duplicateMode,
    });
    if (embeddedResult.error) {
      return { ok: false, error: embeddedResult.error };
    }
    embeddedMap = embeddedResult.map;
    summary.embeddedCreated = embeddedResult.summary.embeddedCreated;
    summary.embeddedUpdated = embeddedResult.summary.embeddedUpdated;
    summary.embeddedSkipped = embeddedResult.summary.embeddedSkipped;
  }

  const primaryIndex = await loadMatchIndex(supabase, input.organizationId, primarySchema);
  const linkFieldApiName = input.config.embedded?.linkFieldApiName;
  const matchKeyColumn = input.config.embedded?.matchKeyColumn;

  for (const row of input.parsed.rows) {
    const values = mapRowValues(row, input.config.primaryMappings);

    if (linkFieldApiName && matchKeyColumn) {
      const key = row[matchKeyColumn]?.trim();
      if (key) {
        const targetId = embeddedMap.get(normalizeNameForMatch(key));
        if (targetId) {
          values[linkFieldApiName] = targetId;
        }
      }
    }

    const result = await writePrimaryRecord({
      supabase,
      organizationId: input.organizationId,
      userId: input.userId,
      schema: primarySchema,
      values,
      duplicateMode: input.duplicateMode,
      index: primaryIndex,
    });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    if (result.action === "create") {
      summary.primaryCreated += 1;
    } else if (result.action === "update") {
      summary.primaryUpdated += 1;
    } else {
      summary.primarySkipped += 1;
    }
  }

  return { ok: true, summary };
}
