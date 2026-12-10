import { buildRecordAiContext } from "@/lib/ai/build-record-ai-context";
import { formatRecordAiContextForBriefing } from "@/lib/ai/format-record-briefing";
import {
  formatAiInsightsMarkdown,
  serializeRecordForModel,
} from "@/lib/ai/serialize-record-for-model";
import {
  executeGetRecord,
  getRecordInputSchema,
  resolvePilotRecordTarget,
} from "@/lib/ai/tool-registry/executors/get-record";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";
import { buildRecordListMeta } from "@/lib/operations/record-display";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const getRecordBriefingInputSchema = getRecordInputSchema;

/**
 * One-shot named-record dossier: CRM fields, stored AI insights, notes,
 * attachments, Drive, Gmail. Prefer this over chaining query_notes + Gmail + Drive.
 */
export async function executeGetRecordBriefing(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  const parsed = getRecordBriefingInputSchema.safeParse(args ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for get_record_briefing",
    };
  }

  const resolved = await resolvePilotRecordTarget(ctx, parsed.data);
  if (!resolved.ok) {
    return { ok: false, result: { error: resolved.error }, error: resolved.error };
  }

  const { schema, record } = resolved.value;
  const supabase = createServiceRoleClient();
  const packed = await buildRecordAiContext({
    supabase,
    organizationId: ctx.organizationId,
    actorUserId: ctx.userId,
    schema,
    recordId: record.id,
    schemas: ctx.allSchemas ?? ctx.schemas,
    locale: ctx.locale,
    includeActorGmail: true,
    includeWebsite: false,
    includeRegistry: false,
  });

  if (!packed.ok) {
    const fallback = await executeGetRecord(ctx, parsed.data);
    if (!fallback.ok) {
      return fallback;
    }
    return {
      ...fallback,
      result: {
        ...(typeof fallback.result === "object" && fallback.result
          ? fallback.result
          : {}),
        warning: packed.error,
      },
    };
  }

  const payload = serializeRecordForModel(schema, record, { includeAi: true });
  const briefingLocale =
    ctx.replyLanguage?.trim().toLowerCase() === "fr" || ctx.locale === "fr"
      ? "fr"
      : "en";
  const briefing = [
    formatRecordAiContextForBriefing(packed.context, briefingLocale),
    formatAiInsightsMarkdown(payload, briefingLocale),
  ]
    .filter((part) => part.trim())
    .join("\n\n");

  return {
    ok: true,
    result: {
      record: payload,
      briefing,
      related_record_count: packed.context.relatedRecordCount,
      note_count: packed.context.noteCount,
      attachment_count: packed.context.attachmentCount,
    },
    // Single card for the briefed record — replaces any broad search cards.
    meta: buildRecordListMeta(schema, [record]),
  };
}
