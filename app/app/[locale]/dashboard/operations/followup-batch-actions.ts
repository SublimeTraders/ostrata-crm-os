"use server";

import { unstable_noStore } from "next/cache";

import {
  claimApprovedFollowupDraft,
  getFollowupDraft,
  listFollowupDraftsByBatch,
  updateFollowupDraft,
  type PilotFollowupDraftRow,
  type PilotFollowupDraftStatus,
} from "@/lib/ai/followup-drafts";
import { sendUserGmailMessage } from "@/lib/integrations/google/google-gmail-client";
import { addDaysToIsoDate } from "@/lib/dates/timezone";
import { formatIsoDateLocal } from "@/lib/dates/format-iso-date";
import { createRecordNote } from "@/lib/operations/record-notes";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { CONTACTS_OBJECT_NAME } from "@/lib/workspace/contacts-schema";
import { emitRecordCrudLog } from "@/lib/workspace/emit-workspace-activity";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { updatePilotRecord } from "@/lib/workspace/pilot-records";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { loadPilotAccessContext } from "@/lib/operations/pilot-access-context";

function findTasksSchema(schemas: CustomObjectSchemaListItem[]) {
  return (
    schemas.find((s) => s.name === "Tasks") ??
    schemas.find((s) => s.apiName === "tasks") ??
    null
  );
}

function findContactsSchema(schemas: CustomObjectSchemaListItem[]) {
  return schemas.find((s) => s.name === CONTACTS_OBJECT_NAME) ?? null;
}

function serializeDraft(row: PilotFollowupDraftRow) {
  return {
    id: row.id,
    batchId: row.batch_id,
    taskRecordId: row.task_record_id,
    contactRecordId: row.contact_record_id,
    taskTitle: row.task_title,
    contactName: row.contact_name,
    toEmail: row.to_email,
    cc: row.cc,
    fromConnectionId: row.from_connection_id,
    subject: row.subject,
    body: row.body,
    gmailThreadId: row.gmail_thread_id,
    inReplyToMessageId: row.in_reply_to_message_id,
    lastExchangeExcerpt: row.last_exchange_excerpt,
    daysOverdue: row.days_overdue,
    status: row.status,
    sentMessageId: row.sent_message_id,
    error: row.error,
    crmUpdate: row.crm_update,
  };
}

export type FollowupDraftDto = ReturnType<typeof serializeDraft>;

async function requireFollowupActor() {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false as const, error: "Not signed in." };
  }
  return {
    ok: true as const,
    membership,
    supabase,
    userId: user.id,
  };
}

export async function listFollowUpDraftsAction(input: {
  batchId: string;
}): Promise<
  | { ok: true; drafts: FollowupDraftDto[] }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const actor = await requireFollowupActor();
  if (!actor.ok) return actor;

  const listed = await listFollowupDraftsByBatch(actor.supabase, {
    orgId: actor.membership.organizationId,
    userId: actor.userId,
    batchId: input.batchId,
  });
  if (!listed.ok) return listed;
  return { ok: true, drafts: listed.rows.map(serializeDraft) };
}

export async function updateFollowUpDraftAction(input: {
  draftId: string;
  subject?: string;
  body?: string;
  toEmail?: string;
}): Promise<
  | { ok: true; draft: FollowupDraftDto }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const actor = await requireFollowupActor();
  if (!actor.ok) return actor;

  const existing = await getFollowupDraft(actor.supabase, {
    orgId: actor.membership.organizationId,
    userId: actor.userId,
    draftId: input.draftId,
  });
  if (!existing.ok) return existing;
  if (existing.row.status === "sending" || existing.row.status === "sent") {
    return { ok: false, error: "Sent drafts cannot be edited." };
  }

  const updated = await updateFollowupDraft(actor.supabase, {
    orgId: actor.membership.organizationId,
    userId: actor.userId,
    draftId: input.draftId,
    patch: {
      ...(input.subject !== undefined ? { subject: input.subject } : {}),
      ...(input.body !== undefined ? { body: input.body } : {}),
      ...(input.toEmail !== undefined ? { toEmail: input.toEmail.trim() } : {}),
      // Editing returns the draft to editable draft state.
      status: "draft",
      approvedBy: null,
      approvedAt: null,
      error: null,
    },
  });
  if (!updated.ok) return updated;
  return { ok: true, draft: serializeDraft(updated.row) };
}

export async function setFollowUpDraftStatusAction(input: {
  draftId: string;
  status: "approved" | "skipped" | "draft";
}): Promise<
  | { ok: true; draft: FollowupDraftDto }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const actor = await requireFollowupActor();
  if (!actor.ok) return actor;

  const existing = await getFollowupDraft(actor.supabase, {
    orgId: actor.membership.organizationId,
    userId: actor.userId,
    draftId: input.draftId,
  });
  if (!existing.ok) return existing;
  if (existing.row.status === "sending" || existing.row.status === "sent") {
    return { ok: false, error: "Sent drafts cannot change status." };
  }

  const nextStatus: PilotFollowupDraftStatus = input.status;
  const updated = await updateFollowupDraft(actor.supabase, {
    orgId: actor.membership.organizationId,
    userId: actor.userId,
    draftId: input.draftId,
    patch: {
      status: nextStatus,
      approvedBy: nextStatus === "approved" ? actor.userId : null,
      approvedAt: nextStatus === "approved" ? new Date().toISOString() : null,
      error: null,
    },
  });
  if (!updated.ok) return updated;
  return { ok: true, draft: serializeDraft(updated.row) };
}

async function applyTaskCrmUpdate(input: {
  organizationId: string;
  userId: string;
  tasksSchema: CustomObjectSchemaListItem;
  taskRecordId: string;
  taskUpdate: "mark_done" | "reschedule_days";
  rescheduleDays: number;
}): Promise<{ ok: true; crmUpdate: Record<string, unknown> } | { ok: false; error: string }> {
  const service = createServiceRoleClient();
  const values: Record<string, string> =
    input.taskUpdate === "mark_done"
      ? { status: "done" }
      : {
          due_date: addDaysToIsoDate(
            formatIsoDateLocal(new Date()),
            Math.max(1, input.rescheduleDays),
          ),
        };

  const updated = await updatePilotRecord(service, {
    organizationId: input.organizationId,
    userId: input.userId,
    schema: input.tasksSchema,
    recordId: input.taskRecordId,
    values,
  });
  if (!updated.ok) {
    return { ok: false, error: updated.error };
  }

  emitRecordCrudLog({
    organizationId: input.organizationId,
    userId: input.userId,
    schema: input.tasksSchema,
    recordId: input.taskRecordId,
    operation: "update",
    recordName: updated.record?.name,
    changedFields: Object.keys(values),
  });

  return {
    ok: true,
    crmUpdate: {
      taskRecordId: input.taskRecordId,
      taskAction: input.taskUpdate,
      values,
    },
  };
}

async function createFollowupNote(input: {
  organizationId: string;
  userId: string;
  contactsSchema: CustomObjectSchemaListItem;
  contactRecordId: string;
  draft: PilotFollowupDraftRow;
}): Promise<{ noteId?: string }> {
  const service = createServiceRoleClient();
  const body = [
    `Follow-up email sent to ${input.draft.to_email}.`,
    `Subject: ${input.draft.subject}`,
    "",
    input.draft.body.slice(0, 1500),
  ].join("\n");

  const created = await createRecordNote(service, {
    organizationId: input.organizationId,
    schemaId: input.contactsSchema.id,
    recordId: input.contactRecordId,
    body,
    createdBy: input.userId,
    source: "system",
  });
  if (!created.ok) {
    console.error("[followup-batch] note", created.error);
    return {};
  }
  return { noteId: created.note.id };
}

export async function sendApprovedFollowUpsAction(input: {
  batchId: string;
  taskUpdate?: "mark_done" | "reschedule_days";
  rescheduleDays?: number;
}): Promise<
  | {
      ok: true;
      sent: number;
      failed: number;
      skipped: number;
      drafts: FollowupDraftDto[];
      batchStatus: "review" | "sending" | "done";
    }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const actor = await requireFollowupActor();
  if (!actor.ok) return actor;

  const access = await loadPilotAccessContext();
  if (!access.ok) {
    return { ok: false, error: access.error };
  }

  const listed = await listFollowupDraftsByBatch(actor.supabase, {
    orgId: actor.membership.organizationId,
    userId: actor.userId,
    batchId: input.batchId,
  });
  if (!listed.ok) return listed;

  const approved = listed.rows.filter((row) => row.status === "approved");
  if (approved.length === 0) {
    return {
      ok: true,
      sent: 0,
      failed: 0,
      skipped: listed.rows.filter((row) => row.status === "skipped").length,
      drafts: listed.rows.map(serializeDraft),
      batchStatus: listed.rows.every((row) =>
        row.status === "sent" || row.status === "skipped" || row.status === "failed",
      )
        ? "done"
        : "review",
    };
  }

  const tasksSchema = findTasksSchema(access.context.allSchemas);
  const contactsSchema = findContactsSchema(access.context.allSchemas);
  const taskUpdate = input.taskUpdate ?? "mark_done";
  const rescheduleDays = input.rescheduleDays ?? 7;

  let sent = 0;
  let failed = 0;
  const skipped = listed.rows.filter((row) => row.status === "skipped").length;

  for (const draft of approved) {
    const claimed = await claimApprovedFollowupDraft(actor.supabase, {
      orgId: actor.membership.organizationId,
      userId: actor.userId,
      draftId: draft.id,
    });
    if (!claimed.ok) {
      failed += 1;
      continue;
    }
    if (!claimed.row) {
      // Already claimed/sent by a concurrent request.
      continue;
    }

    const sendResult = await sendUserGmailMessage({
      organizationId: actor.membership.organizationId,
      userId: actor.userId,
      to: claimed.row.to_email,
      cc: claimed.row.cc,
      subject: claimed.row.subject,
      body: claimed.row.body,
      threadId: claimed.row.gmail_thread_id ?? undefined,
      inReplyToMessageId: claimed.row.in_reply_to_message_id ?? undefined,
      connectionId: claimed.row.from_connection_id ?? undefined,
    });

    if (!sendResult.ok) {
      failed += 1;
      await updateFollowupDraft(actor.supabase, {
        orgId: actor.membership.organizationId,
        userId: actor.userId,
        draftId: draft.id,
        patch: {
          status: "failed",
          error: sendResult.error,
        },
      });
      continue;
    }

    const crmUpdate: Record<string, unknown> = {
      sentMessageId: sendResult.messageId,
      gmailThreadId: sendResult.threadId,
    };

    if (claimed.row.contact_record_id && contactsSchema) {
      const note = await createFollowupNote({
        organizationId: actor.membership.organizationId,
        userId: actor.userId,
        contactsSchema,
        contactRecordId: claimed.row.contact_record_id,
        draft: claimed.row,
      });
      if (note.noteId) crmUpdate.noteId = note.noteId;
    }

    if (claimed.row.task_record_id && tasksSchema) {
      const taskResult = await applyTaskCrmUpdate({
        organizationId: actor.membership.organizationId,
        userId: actor.userId,
        tasksSchema,
        taskRecordId: claimed.row.task_record_id,
        taskUpdate,
        rescheduleDays,
      });
      if (taskResult.ok) {
        Object.assign(crmUpdate, taskResult.crmUpdate);
      } else {
        crmUpdate.taskError = taskResult.error;
      }
    }

    await updateFollowupDraft(actor.supabase, {
      orgId: actor.membership.organizationId,
      userId: actor.userId,
      draftId: draft.id,
      patch: {
        status: "sent",
        sentMessageId: sendResult.messageId,
        error: null,
        crmUpdate,
      },
    });
    sent += 1;
  }

  const refreshed = await listFollowupDraftsByBatch(actor.supabase, {
    orgId: actor.membership.organizationId,
    userId: actor.userId,
    batchId: input.batchId,
  });
  if (!refreshed.ok) {
    return {
      ok: true,
      sent,
      failed,
      skipped,
      drafts: [],
      batchStatus: failed > 0 ? "review" : "done",
    };
  }

  const remainingReview = refreshed.rows.some(
    (row) =>
      row.status === "draft" ||
      row.status === "approved" ||
      row.status === "failed" ||
      row.status === "sending",
  );

  return {
    ok: true,
    sent,
    failed,
    skipped,
    drafts: refreshed.rows.map(serializeDraft),
    batchStatus: remainingReview ? "review" : "done",
  };
}

/** Re-approve a failed draft so Send approved can retry it. */
export async function retryFailedFollowUpDraftAction(input: {
  draftId: string;
}): Promise<
  | { ok: true; draft: FollowupDraftDto }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const actor = await requireFollowupActor();
  if (!actor.ok) return actor;

  const existing = await getFollowupDraft(actor.supabase, {
    orgId: actor.membership.organizationId,
    userId: actor.userId,
    draftId: input.draftId,
  });
  if (!existing.ok) return existing;
  if (existing.row.status !== "failed") {
    return { ok: false, error: "Only failed drafts can be retried." };
  }

  const updated = await updateFollowupDraft(actor.supabase, {
    orgId: actor.membership.organizationId,
    userId: actor.userId,
    draftId: input.draftId,
    patch: {
      status: "approved",
      approvedBy: actor.userId,
      approvedAt: new Date().toISOString(),
      error: null,
    },
  });
  if (!updated.ok) return updated;
  return { ok: true, draft: serializeDraft(updated.row) };
}
