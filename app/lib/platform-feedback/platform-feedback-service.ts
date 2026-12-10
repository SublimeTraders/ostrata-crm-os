import type { SupabaseClient } from "@supabase/supabase-js";

import {
  RECORD_ATTACHMENTS_BUCKET,
} from "@/lib/operations/record-attachments";
import {
  isTerminalPlatformFeedbackStatus,
  type PlatformFeedbackPriority,
  type PlatformFeedbackStatus,
  type PlatformFeedbackTicketRow,
  type PlatformFeedbackType,
} from "@/lib/platform-feedback/types";

type TicketDbRow = {
  id: string;
  issue_code: string;
  organization_id: string;
  organization_name: string;
  workspace_slug: string;
  submitted_by_user_id: string;
  submitted_by_user_name: string | null;
  submitted_by_first_name: string | null;
  submitted_by_last_name: string | null;
  submitted_by_email: string | null;
  type: PlatformFeedbackType;
  priority: PlatformFeedbackPriority | null;
  subject: string;
  description: string;
  image_storage_path: string | null;
  image_mime_type: string | null;
  image_file_name: string | null;
  status: PlatformFeedbackStatus;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
};

function mapTicketRow(row: TicketDbRow, imageViewUrl: string | null): PlatformFeedbackTicketRow {
  return {
    id: row.id,
    issueCode: row.issue_code,
    organizationId: row.organization_id,
    organizationName: row.organization_name,
    workspaceSlug: row.workspace_slug,
    submittedByUserId: row.submitted_by_user_id,
    submittedByUserName: row.submitted_by_user_name,
    submittedByFirstName: row.submitted_by_first_name,
    submittedByLastName: row.submitted_by_last_name,
    submittedByEmail: row.submitted_by_email,
    type: row.type,
    priority: row.priority,
    subject: row.subject,
    description: row.description,
    imageStoragePath: row.image_storage_path,
    imageMimeType: row.image_mime_type,
    imageFileName: row.image_file_name,
    imageViewUrl,
    status: row.status,
    closedAt: row.closed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function signedImageUrls(
  service: SupabaseClient,
  storagePaths: string[],
): Promise<Map<string, string>> {
  const uniquePaths = [...new Set(storagePaths)];
  if (uniquePaths.length === 0) {
    return new Map();
  }

  const signed = await service.storage
    .from(RECORD_ATTACHMENTS_BUCKET)
    .createSignedUrls(uniquePaths, 60 * 30);

  const urls = new Map<string, string>();
  if (signed.error || !signed.data) {
    return urls;
  }

  for (const item of signed.data) {
    if (item.path && item.signedUrl && !item.error) {
      urls.set(item.path, item.signedUrl);
    }
  }

  return urls;
}

export async function listPlatformFeedbackTickets(
  service: SupabaseClient,
  options?: { limit?: number },
): Promise<PlatformFeedbackTicketRow[]> {
  const limit = options?.limit ?? 500;
  const { data, error } = await service
    .from("platform_feedback_tickets")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    throw error;
  }

  const rows = (data ?? []) as TicketDbRow[];
  const imagePaths = rows
    .map((row) => row.image_storage_path)
    .filter((path): path is string => Boolean(path));
  const signedUrls = await signedImageUrls(service, imagePaths);

  return rows.map((row) => {
    const imageViewUrl = row.image_storage_path
      ? signedUrls.get(row.image_storage_path) ?? null
      : null;
    return mapTicketRow(row, imageViewUrl);
  });
}

export async function countNewPlatformFeedbackTickets(service: SupabaseClient): Promise<number> {
  const { count, error } = await service
    .from("platform_feedback_tickets")
    .select("id", { count: "exact", head: true })
    .eq("status", "new");

  if (error) {
    console.error("[platform-feedback] count new", error);
    return 0;
  }

  return count ?? 0;
}

export async function deletePlatformFeedbackTicket(
  service: SupabaseClient,
  ticketId: string,
  bucket: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: ticket, error: lookupError } = await service
    .from("platform_feedback_tickets")
    .select("id, status, image_storage_path")
    .eq("id", ticketId)
    .maybeSingle();

  if (lookupError) {
    console.error("[platform-feedback] delete lookup", lookupError);
    return { ok: false, error: "Could not load ticket." };
  }
  if (!ticket) {
    return { ok: false, error: "Ticket not found." };
  }
  if (!isTerminalPlatformFeedbackStatus(ticket.status as PlatformFeedbackStatus)) {
    return { ok: false, error: "Only closed or cancelled tickets can be deleted." };
  }

  if (ticket.image_storage_path) {
    const removed = await service.storage.from(bucket).remove([ticket.image_storage_path]);
    if (removed.error) {
      console.error("[platform-feedback] delete attachment", removed.error);
      return { ok: false, error: "Could not delete ticket attachment." };
    }
  }

  const { error: deleteError } = await service
    .from("platform_feedback_tickets")
    .delete()
    .eq("id", ticketId);

  if (deleteError) {
    console.error("[platform-feedback] delete ticket", deleteError);
    return { ok: false, error: "Could not delete ticket." };
  }

  return { ok: true };
}

const CANCELLABLE_STATUSES: PlatformFeedbackStatus[] = [
  "new",
  "taken_into_account",
  "working",
];

export async function cancelPlatformFeedbackTicketBySubmitter(
  service: SupabaseClient,
  ticketId: string,
  organizationId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data: ticket, error: lookupError } = await service
    .from("platform_feedback_tickets")
    .select("id, status, organization_id, submitted_by_user_id")
    .eq("id", ticketId)
    .maybeSingle();

  if (lookupError) {
    console.error("[platform-feedback] cancel lookup", lookupError);
    return { ok: false, error: "Could not load request." };
  }
  if (!ticket) {
    return { ok: false, error: "Request not found." };
  }
  if (ticket.organization_id !== organizationId || ticket.submitted_by_user_id !== userId) {
    return { ok: false, error: "Request not found." };
  }
  if (!CANCELLABLE_STATUSES.includes(ticket.status as PlatformFeedbackStatus)) {
    return { ok: false, error: "This request can no longer be cancelled." };
  }

  const { error: updateError } = await service
    .from("platform_feedback_tickets")
    .update({
      status: "cancelled",
      updated_at: new Date().toISOString(),
    })
    .eq("id", ticketId);

  if (updateError) {
    console.error("[platform-feedback] cancel ticket", updateError);
    return { ok: false, error: "Could not cancel request." };
  }

  return { ok: true };
}
