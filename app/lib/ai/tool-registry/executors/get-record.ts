import { z } from "zod";

import { serializeRecordForModel } from "@/lib/ai/serialize-record-for-model";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  getPilotRecord,
  listPilotRecords,
  type PilotRecordListItem,
} from "@/lib/workspace/pilot-records";

export const getRecordInputSchema = z.object({
  object_name: z
    .string()
    .optional()
    .describe("Object type (Companies, Contacts) or apiName. Omit with record_id to scan visible objects."),
  record_id: z.string().uuid().optional().describe("Record UUID from search_records."),
  record_name: z
    .string()
    .optional()
    .describe("Display name (e.g. CULTIVEAU). Used when record_id is unknown."),
});

export type ResolvedPilotRecord = {
  schema: CustomObjectSchemaListItem;
  record: PilotRecordListItem;
};

export async function resolvePilotRecordTarget(
  ctx: ToolRegistryContext,
  input: { object_name?: string; record_id?: string; record_name?: string },
): Promise<{ ok: true; value: ResolvedPilotRecord } | { ok: false; error: string }> {
  const recordId = input.record_id?.trim();
  const recordName = input.record_name?.trim();
  const objectHint = input.object_name?.trim();

  if (!recordId && !recordName) {
    return {
      ok: false,
      error: "Pass record_id from search_records or record_name of the person/company.",
    };
  }

  const supabase = createServiceRoleClient();
  let schemas = ctx.schemas;
  if (objectHint) {
    const resolved = resolveObjectSchema(ctx.schemas, objectHint, ctx.locale);
    if ("error" in resolved) {
      return { ok: false, error: resolved.error };
    }
    schemas = [resolved.schema];
  }

  if (recordId) {
    for (const schema of schemas) {
      const loaded = await getPilotRecord(supabase, {
        organizationId: ctx.organizationId,
        schema,
        recordId,
      });
      if (loaded.ok) {
        return { ok: true, value: { schema, record: loaded.record } };
      }
    }
    return { ok: false, error: "Record not found." };
  }

  const needle = recordName!.toLowerCase();
  const matches: ResolvedPilotRecord[] = [];
  for (const schema of schemas) {
    const listed = await listPilotRecords(supabase, {
      organizationId: ctx.organizationId,
      schema,
      limit: 25,
      filters: {
        textSearch: {
          label: `named "${recordName}"`,
          phrases: [recordName!],
          matchScope: "record_name",
        },
      },
    });
    if (!listed.ok) continue;
    const exact = listed.records.filter((row) => row.name.toLowerCase() === needle);
    const pool = exact.length > 0 ? exact : listed.records.filter((row) =>
      row.name.toLowerCase().includes(needle),
    );
    for (const record of pool) {
      matches.push({ schema, record });
    }
  }

  if (matches.length === 0) {
    return { ok: false, error: `No record named "${recordName}".` };
  }
  if (matches.length > 1) {
    const names = matches
      .slice(0, 5)
      .map((item) => `${item.record.name} (${item.schema.name})`)
      .join(", ");
    return {
      ok: false,
      error: `Several matches for "${recordName}": ${names}. Pass record_id or object_name.`,
    };
  }

  return { ok: true, value: matches[0]! };
}

export async function executeGetRecord(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = getRecordInputSchema.safeParse(args ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for get_record",
    };
  }

  const resolved = await resolvePilotRecordTarget(ctx, parsed.data);
  if (!resolved.ok) {
    return { ok: false, result: { error: resolved.error }, error: resolved.error };
  }

  const record = serializeRecordForModel(resolved.value.schema, resolved.value.record, {
    includeAi: true,
  });

  return {
    ok: true,
    result: { record },
  };
}
