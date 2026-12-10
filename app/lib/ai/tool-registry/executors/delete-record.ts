import { z } from "zod";

import { executeDeleteRecordTool } from "@/lib/ai/execute-pilot-tools";
import { pilotPermissionDeniedDelete } from "@/lib/ai/pilot-ui-messages";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";

export const deleteRecordInputSchema = z.object({
  object_name: z.string().describe("Object type to delete from"),
  record_name: z.string().optional().describe("Exact record name to delete"),
  record_id: z.string().optional().describe("Record id when available"),
});

/**
 * Registry-backed delete — wraps executeDeleteRecordTool with permission
 * gating + run-state mirroring identical to createPilotAiTools().deleteRecord.
 */
export async function executeDeleteRecord(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = deleteRecordInputSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for delete",
    };
  }

  if (!ctx.canDelete) {
    const error = pilotPermissionDeniedDelete(ctx.locale);
    if (ctx.runState) ctx.runState.writeSucceeded = false;
    return { ok: false, result: { error }, error };
  }

  ctx.runState?.toolCalls.push({ name: "resolve_schema", status: "done" });
  ctx.runState?.toolCalls.push({ name: "delete_record", status: "done" });

  const result = await executeDeleteRecordTool({
    object_name: parsed.data.object_name,
    record_name: parsed.data.record_name,
    record_id: parsed.data.record_id,
  });

  if (!result.ok) {
    if (ctx.runState) ctx.runState.writeSucceeded = false;
    return { ok: false, result: { error: result.error }, error: result.error };
  }

  const message = `Deleted **${result.record_name ?? "record"}** from **${result.schema_name ?? parsed.data.object_name}**.${result.warning ? ` ⚠ ${result.warning}` : ""}`;

  if (ctx.runState) {
    ctx.runState.writeSucceeded = true;
    ctx.runState.writeResultMessage = message;
  }

  return {
    ok: true,
    result: {
      schema_name: result.schema_name,
      record_id: result.record_id,
      record_name: result.record_name,
      message,
    },
    userMessage: message,
  };
}
