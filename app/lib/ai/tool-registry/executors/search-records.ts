import { z } from "zod";

import { executeSearchRecordsTool } from "@/lib/ai/execute-pilot-tools";
import { compactSearchHitsForModel } from "@/lib/ai/serialize-record-for-model";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";

const fieldFilterSchema = z.object({
  field: z.string(),
  operator: z
    .enum(["eq", "gt", "gte", "lt", "lte", "is_empty", "is_not_empty"])
    .optional(),
  value: z.string().optional(),
  values: z.array(z.string()).optional(),
});

export const searchRecordsInputSchema = z.object({
  object_name: z
    .string()
    .optional()
    .describe("Single object type (Deals, Contacts). Omit for workspace-wide."),
  object_names: z
    .array(z.string())
    .optional()
    .describe('Multiple types — e.g. ["Deals", "Companies"].'),
  limit: z.number().int().min(1).max(50).optional(),
  offset: z
    .number()
    .int()
    .min(0)
    .max(10_000)
    .optional()
    .describe("Skip this many matching records (pagination)."),
  order_by: z
    .enum(["updated_at", "created_at", "name"])
    .optional()
    .describe("Sort column. Prefer created_at/updated_at; due_date uses updated_at until SQL JSON sort exists."),
  order_ascending: z.boolean().optional(),
  filters: z
    .object({
      created_date_range: z
        .enum(["today", "yesterday", "this_week", "last_week", "this_month", "last_month"])
        .optional(),
      updated_date_range: z
        .enum(["today", "yesterday", "this_week", "last_week", "this_month", "last_month"])
        .optional(),
      text_search: z.string().max(80).optional(),
      field_filters: z.array(fieldFilterSchema).optional(),
      has_related: z
        .object({
          child_object: z.string(),
          exists: z.boolean().optional(),
        })
        .optional(),
      has_attachments: z.boolean().optional(),
    })
    .optional(),
});

/**
 * Shared search executor for Pilot AgentRunner + MCP-aligned registry.
 * Uses the same path as createPilotAiTools search_records.
 */
export async function executeSearchRecords(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = searchRecordsInputSchema.safeParse(args ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for search",
    };
  }

  const result = await executeSearchRecordsTool(ctx.schemas, parsed.data, {
    userMessage: ctx.userMessage,
    thread: ctx.thread,
    allSchemas: ctx.allSchemas,
  });

  if (!result.ok) {
    return {
      ok: false,
      result: { error: result.error },
      error: result.error,
    };
  }

  const count = result.count ?? 0;
  if (ctx.runState) {
    // Last search wins: the agent refines queries, so the most recent search
    // reflects the answer. (The old "highest count wins" heuristic surfaced
    // broad, unrelated record cards under focused answers.)
    ctx.runState.bestSearchCount = count;
    if (result.meta) ctx.runState.meta = result.meta;
    if (result.message) ctx.runState.searchResultMessage = result.message;
  }

  const listed =
    result.meta?.type === "record_list" ? result.meta.records : [];
  const compact =
    listed.length > 0 && listed.length <= 5
      ? compactSearchHitsForModel(listed, ctx.schemas)
      : [];

  const hasMore =
    result.meta?.type === "record_list" ? Boolean(result.meta.hasMore) : false;
  const truncated =
    result.meta?.type === "record_list"
      ? Boolean(
          (result.meta as { truncated?: boolean }).truncated,
        )
      : false;

  return {
    ok: true,
    result: {
      schema_name: result.schema_name,
      count,
      has_more: hasMore,
      ...(truncated ? { truncated: true } : {}),
      filter_summary: result.filter_summary,
      message: result.message,
      ...(compact.length > 0 ? { records: compact } : {}),
      ...(compact.length === 1
        ? {
            hint: "Call get_record_briefing with record_id (this hit's `id`) for the full dossier (fields, AI insights, notes, Drive, Gmail).",
          }
        : {}),
      ...(hasMore
        ? {
            hint_pagination:
              "More matching records exist. Call search_records again with a higher offset to page.",
          }
        : {}),
    },
    meta: result.meta ?? null,
    userMessage: result.message,
  };
}
