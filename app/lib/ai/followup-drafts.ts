import type { SupabaseClient } from "@supabase/supabase-js";

export type PilotFollowupDraftStatus =
  | "draft"
  | "approved"
  | "skipped"
  | "sending"
  | "sent"
  | "failed";

export type PilotFollowupDraftRow = {
  id: string;
  org_id: string;
  user_id: string;
  thread_id: string | null;
  batch_id: string;
  task_record_id: string | null;
  contact_record_id: string | null;
  task_title: string | null;
  contact_name: string | null;
  to_email: string;
  cc: string[];
  from_connection_id: string | null;
  subject: string;
  body: string;
  gmail_thread_id: string | null;
  in_reply_to_message_id: string | null;
  last_exchange_excerpt: string | null;
  days_overdue: number | null;
  status: PilotFollowupDraftStatus;
  approved_by: string | null;
  approved_at: string | null;
  sent_message_id: string | null;
  error: string | null;
  crm_update: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type InsertFollowupDraftInput = {
  orgId: string;
  userId: string;
  batchId: string;
  threadId?: string | null;
  taskRecordId?: string | null;
  contactRecordId?: string | null;
  taskTitle?: string | null;
  contactName?: string | null;
  toEmail: string;
  cc?: string[];
  fromConnectionId?: string | null;
  subject?: string;
  body?: string;
  gmailThreadId?: string | null;
  inReplyToMessageId?: string | null;
  lastExchangeExcerpt?: string | null;
  daysOverdue?: number | null;
};

type DbRow = Omit<PilotFollowupDraftRow, "cc" | "crm_update" | "status"> & {
  cc: unknown;
  crm_update: unknown;
  status: string;
};

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === "string" ? item.trim() : ""))
    .filter(Boolean);
}

function asObject(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return value as Record<string, unknown>;
}

function mapRow(row: DbRow): PilotFollowupDraftRow {
  return {
    ...row,
    cc: asStringArray(row.cc),
    crm_update: asObject(row.crm_update),
    status: row.status as PilotFollowupDraftStatus,
  };
}

const SELECT_COLS =
  "id,org_id,user_id,thread_id,batch_id,task_record_id,contact_record_id,task_title,contact_name,to_email,cc,from_connection_id,subject,body,gmail_thread_id,in_reply_to_message_id,last_exchange_excerpt,days_overdue,status,approved_by,approved_at,sent_message_id,error,crm_update,created_at,updated_at";

export async function insertFollowupDrafts(
  supabase: SupabaseClient,
  drafts: InsertFollowupDraftInput[],
): Promise<
  | { ok: true; rows: PilotFollowupDraftRow[] }
  | { ok: false; error: string }
> {
  if (drafts.length === 0) {
    return { ok: false, error: "At least one draft is required." };
  }

  const payload = drafts.map((draft) => ({
    org_id: draft.orgId,
    user_id: draft.userId,
    batch_id: draft.batchId,
    thread_id: draft.threadId ?? null,
    task_record_id: draft.taskRecordId ?? null,
    contact_record_id: draft.contactRecordId ?? null,
    task_title: draft.taskTitle?.trim() || null,
    contact_name: draft.contactName?.trim() || null,
    to_email: draft.toEmail.trim(),
    cc: draft.cc ?? [],
    from_connection_id: draft.fromConnectionId?.trim() || null,
    subject: draft.subject?.trim() ?? "",
    body: draft.body?.trim() ?? "",
    gmail_thread_id: draft.gmailThreadId?.trim() || null,
    in_reply_to_message_id: draft.inReplyToMessageId?.trim() || null,
    last_exchange_excerpt: draft.lastExchangeExcerpt?.trim() || null,
    days_overdue: draft.daysOverdue ?? null,
    status: "draft" as const,
  }));

  const { data, error } = await supabase
    .from("pilot_followup_drafts")
    .insert(payload)
    .select(SELECT_COLS);

  if (error || !data) {
    console.error("[followup-drafts] insert", error);
    return { ok: false, error: "Could not save follow-up drafts." };
  }

  return { ok: true, rows: (data as DbRow[]).map(mapRow) };
}

export async function listFollowupDraftsByBatch(
  supabase: SupabaseClient,
  input: { orgId: string; userId: string; batchId: string },
): Promise<
  | { ok: true; rows: PilotFollowupDraftRow[] }
  | { ok: false; error: string }
> {
  const { data, error } = await supabase
    .from("pilot_followup_drafts")
    .select(SELECT_COLS)
    .eq("org_id", input.orgId)
    .eq("user_id", input.userId)
    .eq("batch_id", input.batchId)
    .order("created_at", { ascending: true });

  if (error) {
    console.error("[followup-drafts] list", error);
    return { ok: false, error: "Could not load follow-up drafts." };
  }

  return { ok: true, rows: ((data ?? []) as DbRow[]).map(mapRow) };
}

export async function getFollowupDraft(
  supabase: SupabaseClient,
  input: { orgId: string; userId: string; draftId: string },
): Promise<
  | { ok: true; row: PilotFollowupDraftRow }
  | { ok: false; error: string }
> {
  const { data, error } = await supabase
    .from("pilot_followup_drafts")
    .select(SELECT_COLS)
    .eq("id", input.draftId)
    .eq("org_id", input.orgId)
    .eq("user_id", input.userId)
    .maybeSingle();

  if (error) {
    console.error("[followup-drafts] get", error);
    return { ok: false, error: "Could not load follow-up draft." };
  }
  if (!data) {
    return { ok: false, error: "Draft not found." };
  }
  return { ok: true, row: mapRow(data as DbRow) };
}

export async function updateFollowupDraft(
  supabase: SupabaseClient,
  input: {
    orgId: string;
    userId: string;
    draftId: string;
    patch: Partial<{
      subject: string;
      body: string;
      toEmail: string;
      status: PilotFollowupDraftStatus;
      approvedBy: string | null;
      approvedAt: string | null;
      sentMessageId: string | null;
      error: string | null;
      crmUpdate: Record<string, unknown>;
    }>;
  },
): Promise<
  | { ok: true; row: PilotFollowupDraftRow }
  | { ok: false; error: string }
> {
  const patch: Record<string, unknown> = {};
  if (input.patch.subject !== undefined) patch.subject = input.patch.subject;
  if (input.patch.body !== undefined) patch.body = input.patch.body;
  if (input.patch.toEmail !== undefined) patch.to_email = input.patch.toEmail;
  if (input.patch.status !== undefined) patch.status = input.patch.status;
  if (input.patch.approvedBy !== undefined) patch.approved_by = input.patch.approvedBy;
  if (input.patch.approvedAt !== undefined) patch.approved_at = input.patch.approvedAt;
  if (input.patch.sentMessageId !== undefined) {
    patch.sent_message_id = input.patch.sentMessageId;
  }
  if (input.patch.error !== undefined) patch.error = input.patch.error;
  if (input.patch.crmUpdate !== undefined) patch.crm_update = input.patch.crmUpdate;

  const { data, error } = await supabase
    .from("pilot_followup_drafts")
    .update(patch)
    .eq("id", input.draftId)
    .eq("org_id", input.orgId)
    .eq("user_id", input.userId)
    .select(SELECT_COLS)
    .maybeSingle();

  if (error) {
    console.error("[followup-drafts] update", error);
    return { ok: false, error: "Could not update follow-up draft." };
  }
  if (!data) {
    return { ok: false, error: "Draft not found." };
  }
  return { ok: true, row: mapRow(data as DbRow) };
}

/** Atomically claim an approved draft for sending. Returns null if already claimed. */
export async function claimApprovedFollowupDraft(
  supabase: SupabaseClient,
  input: { orgId: string; userId: string; draftId: string },
): Promise<
  | { ok: true; row: PilotFollowupDraftRow | null }
  | { ok: false; error: string }
> {
  const { data, error } = await supabase
    .from("pilot_followup_drafts")
    .update({ status: "sending", error: null })
    .eq("id", input.draftId)
    .eq("org_id", input.orgId)
    .eq("user_id", input.userId)
    .eq("status", "approved")
    .select(SELECT_COLS)
    .maybeSingle();

  if (error) {
    console.error("[followup-drafts] claim", error);
    return { ok: false, error: "Could not claim follow-up draft." };
  }

  return { ok: true, row: data ? mapRow(data as DbRow) : null };
}
