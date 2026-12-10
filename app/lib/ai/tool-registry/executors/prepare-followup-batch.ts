import { randomUUID } from "node:crypto";
import { z } from "zod";

import { insertFollowupDrafts } from "@/lib/ai/followup-drafts";
import type { ToolExecuteResult, ToolRegistryContext } from "@/lib/ai/tool-registry/types";
import type { PilotFollowupBatchMeta } from "@/lib/operations/types";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const draftSchema = z.object({
  task_record_id: z.string().uuid().optional(),
  contact_record_id: z.string().uuid().optional(),
  contact_name: z.string().max(200).optional(),
  to_email: z.string().min(3).max(320),
  subject: z.string().max(500),
  body: z.string().max(50_000),
  gmail_thread_id: z.string().max(200).optional(),
  in_reply_to_message_id: z.string().max(500).optional(),
  last_exchange_excerpt: z.string().max(2000).optional(),
  days_overdue: z.number().int().min(0).max(3650).optional(),
  task_title: z.string().max(500).optional(),
  from_connection_id: z.string().max(200).optional(),
  cc: z.array(z.string().max(320)).max(20).optional(),
});

export const prepareFollowupBatchInputSchema = z.object({
  drafts: z
    .array(draftSchema)
    .min(1)
    .max(50)
    .describe("Personalized follow-up drafts to queue for user approval. Never claim these were sent."),
  thread_id: z
    .string()
    .uuid()
    .optional()
    .describe("Optional Pilot thread id to associate with the batch."),
});

export async function executePrepareFollowupBatch(
  ctx: ToolRegistryContext,
  args: unknown,
): Promise<ToolExecuteResult> {
  if (!ctx.organizationId || !ctx.userId) {
    return {
      ok: false,
      result: { error: "Follow-up context is unavailable for this turn." },
      error: "Follow-up context is unavailable for this turn.",
    };
  }

  const parsed = prepareFollowupBatchInputSchema.safeParse(args ?? {});
  if (!parsed.success) {
    return {
      ok: false,
      result: { error: "Invalid arguments", issues: parsed.error.issues },
      error: "Invalid arguments for prepare_followup_batch",
    };
  }

  const batchId = randomUUID();
  const threadId = parsed.data.thread_id?.trim() || ctx.sourceThreadId || null;
  const service = createServiceRoleClient();

  const inserted = await insertFollowupDrafts(
    service,
    parsed.data.drafts.map((draft) => ({
      orgId: ctx.organizationId,
      userId: ctx.userId,
      batchId,
      threadId,
      taskRecordId: draft.task_record_id ?? null,
      contactRecordId: draft.contact_record_id ?? null,
      taskTitle: draft.task_title ?? null,
      contactName: draft.contact_name ?? null,
      toEmail: draft.to_email,
      cc: draft.cc ?? [],
      fromConnectionId: draft.from_connection_id ?? null,
      subject: draft.subject,
      body: draft.body,
      gmailThreadId: draft.gmail_thread_id ?? null,
      inReplyToMessageId: draft.in_reply_to_message_id ?? null,
      lastExchangeExcerpt: draft.last_exchange_excerpt ?? null,
      daysOverdue: draft.days_overdue ?? null,
    })),
  );

  if (!inserted.ok) {
    return {
      ok: false,
      result: { error: inserted.error },
      error: inserted.error,
    };
  }

  const draftIds = inserted.rows.map((row) => row.id);
  const meta: PilotFollowupBatchMeta = {
    type: "followup_batch",
    batchId,
    draftIds,
    count: draftIds.length,
    status: "review",
  };

  const userMessage =
    ctx.locale === "fr"
      ? `${draftIds.length} brouillon(s) de relance prêts à revoir. Approuvez-les dans la carte, puis cliquez sur Envoyer les approuvés — rien n'a été envoyé.`
      : `${draftIds.length} follow-up draft(s) ready for review. Approve them in the card, then click Send approved — nothing was sent yet.`;

  if (ctx.runState) {
    ctx.runState.meta = meta;
    ctx.runState.writeSucceeded = true;
    ctx.runState.writeResultMessage = userMessage;
  }

  return {
    ok: true,
    result: {
      batch_id: batchId,
      count: draftIds.length,
      draft_ids: draftIds,
      status: "review",
      hint: "Stop and tell the user to review/approve in the Follow-up review card. Never claim email was sent.",
    },
    meta,
    userMessage,
  };
}
