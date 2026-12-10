import { z } from "zod";

import { executeCreateRecordTool } from "@/lib/ai/execute-pilot-tools";
import { formatCreateSuccessMessage, pilotGlobalCreateDenied } from "@/lib/ai/pilot-ui-messages";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";

export const createRecordInputSchema = z.object({
  object_name: z.string().describe("Object type to create on"),
  fields: z
    .record(z.string())
    .describe(
      "Field values keyed by api name (or label). For Contacts: first_name and last_name are person names only — never include the next sentence (Elle/Il travaille…, works for…). Put employer in company as the org display name. Omit empty fields.",
    ),
});

/**
 * Registry-backed create — wraps executeCreateRecordTool (own session/membership
 * lookup) with permission gating + run-state mirroring identical to
 * createPilotAiTools().createRecord in lib/ai/pilot-tools.ts.
 */
export async function executeCreateRecord(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = createRecordInputSchema.safeParse(args);
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for create",
    };
  }

  if (!ctx.canCreate) {
    const error = pilotGlobalCreateDenied(ctx.locale);
    if (ctx.runState) ctx.runState.writeSucceeded = false;
    return { ok: false, result: { error }, error };
  }

  ctx.runState?.toolCalls.push({ name: "resolve_schema", status: "done" });

  const result = await executeCreateRecordTool(
    {
      object_name: parsed.data.object_name,
      fields: parsed.data.fields,
      user_message: ctx.userMessage,
    },
    ctx.locale,
  );

  if (!result.ok) {
    if (ctx.runState) {
      ctx.runState.writeSucceeded = false;
      ctx.runState.writeResultMessage = result.error;
    }
    return {
      ok: false,
      result: {
        error: result.error,
        dropped_fields: result.dropped_fields,
        missing_required: result.missing_required,
      },
      error: result.error,
    };
  }

  // Emit upsert_record "done" only after a real insert succeeded.
  ctx.runState?.toolCalls.push({ name: "upsert_record", status: "done" });

  let message = formatCreateSuccessMessage(
    ctx.locale,
    result.schema_name ?? "record",
    result.record_name ?? "Record",
  );
  if (result.calendar_note) {
    message = `${message} ${result.calendar_note}`;
  }

  if (ctx.runState) {
    ctx.runState.writeSucceeded = true;
    if (result.meta) ctx.runState.meta = result.meta;
    ctx.runState.writeResultMessage = message;
  }

  return {
    ok: true,
    result: {
      schema_name: result.schema_name,
      record_id: result.record_id,
      record_name: result.record_name,
      message,
      calendar_note: result.calendar_note,
      dropped_fields: result.dropped_fields,
    },
    meta: result.meta ?? null,
    userMessage: message,
  };
}
