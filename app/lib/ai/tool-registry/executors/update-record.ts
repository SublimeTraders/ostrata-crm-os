import { z } from "zod";

import { executeUpdateRecordTool } from "@/lib/ai/execute-pilot-tools";
import { pilotGlobalUpdateDenied } from "@/lib/ai/pilot-ui-messages";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";

export const updateRecordInputSchema = z.object({
  object_name: z.string().describe("Object type (Contacts, Deals, Companies)"),
  record_name: z
    .string()
    .optional()
    .describe("Display name of the record to update (e.g. Marcus Bell)"),
  record_id: z.string().optional().describe("Record id when known from prior results"),
  fields: z
    .record(z.string())
    .describe(
      "Fields to change keyed by api name or label (e.g. company: Kellogs). Lookup values use related record display names.",
    ),
});

/**
 * Registry-backed update — wraps executeUpdateRecordTool with permission
 * gating + run-state mirroring identical to createPilotAiTools().updateRecord.
 */
export async function executeUpdateRecord(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = updateRecordInputSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for update",
    };
  }

  if (!ctx.canUpdate) {
    const error = pilotGlobalUpdateDenied(ctx.locale);
    if (ctx.runState) ctx.runState.writeSucceeded = false;
    return { ok: false, result: { error }, error };
  }

  ctx.runState?.toolCalls.push({ name: "resolve_schema", status: "done" });
  ctx.runState?.toolCalls.push({ name: "query_records", status: "done" });

  const result = await executeUpdateRecordTool({
    object_name: parsed.data.object_name,
    record_name: parsed.data.record_name,
    record_id: parsed.data.record_id,
    fields: parsed.data.fields,
    user_message: ctx.userMessage,
    thread: ctx.thread,
  });

  ctx.runState?.toolCalls.push({
    name: result.ok && result.diverted_to_note ? "create_note" : "upsert_record",
    status: "done",
  });

  if (!result.ok) {
    if (ctx.runState) ctx.runState.writeSucceeded = false;
    return { ok: false, result: { error: result.error }, error: result.error };
  }

  if (ctx.runState) {
    ctx.runState.writeSucceeded = true;
    ctx.runState.writeResultMessage = result.message;
  }

  return {
    ok: true,
    result: {
      schema_name: result.schema_name,
      record_id: result.record_id,
      record_name: result.record_name,
      changed_fields: result.changed_fields,
      message: result.message,
    },
    userMessage: result.message,
  };
}
