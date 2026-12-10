"use server";

import { revalidatePath } from "next/cache";

import { assertPlatformAdminAction } from "@/lib/admin/require-platform-admin";
import { deletePlatformFeedbackTicket } from "@/lib/platform-feedback/platform-feedback-service";
import {
  isPlatformFeedbackStatus,
  isTerminalPlatformFeedbackStatus,
  PLATFORM_FEEDBACK_ATTACHMENTS_BUCKET,
  type PlatformFeedbackStatus,
} from "@/lib/platform-feedback/types";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export type UpdatePlatformFeedbackTicketStatusResult =
  | { ok: true }
  | { ok: false; error: string };

const CLOSED_STATUS: PlatformFeedbackStatus = "closed";

export async function updatePlatformFeedbackTicketStatusAction(
  ticketId: string,
  nextStatus: string,
): Promise<UpdatePlatformFeedbackTicketStatusResult> {
  await assertPlatformAdminAction("feedback");

  if (!ticketId.trim()) {
    return { ok: false, error: "Ticket not found." };
  }
  if (!isPlatformFeedbackStatus(nextStatus)) {
    return { ok: false, error: "Invalid status." };
  }

  const service = createServiceRoleClient();
  const { data: existing, error: lookupError } = await service
    .from("platform_feedback_tickets")
    .select("id, status")
    .eq("id", ticketId)
    .maybeSingle();

  if (lookupError) {
    console.error("[admin/feedback] lookup", lookupError);
    return { ok: false, error: "Could not load ticket." };
  }
  if (!existing) {
    return { ok: false, error: "Ticket not found." };
  }

  if (
    isTerminalPlatformFeedbackStatus(existing.status as PlatformFeedbackStatus) &&
    !isTerminalPlatformFeedbackStatus(nextStatus)
  ) {
    return { ok: false, error: "This ticket cannot be reopened." };
  }

  const patch: {
    status: PlatformFeedbackStatus;
    closed_at: string | null;
    updated_at: string;
  } = {
    status: nextStatus,
    closed_at: nextStatus === CLOSED_STATUS ? new Date().toISOString() : null,
    updated_at: new Date().toISOString(),
  };

  const { error: updateError } = await service
    .from("platform_feedback_tickets")
    .update(patch)
    .eq("id", ticketId);

  if (updateError) {
    console.error("[admin/feedback] update", updateError);
    return { ok: false, error: "Could not update ticket." };
  }

  revalidatePath("/admin/feedback");
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export type DeletePlatformFeedbackTicketResult =
  | { ok: true }
  | { ok: false; error: string };

export async function deletePlatformFeedbackTicketAction(
  ticketId: string,
): Promise<DeletePlatformFeedbackTicketResult> {
  await assertPlatformAdminAction("feedback");

  if (!ticketId.trim()) {
    return { ok: false, error: "Ticket not found." };
  }

  const service = createServiceRoleClient();
  const result = await deletePlatformFeedbackTicket(
    service,
    ticketId,
    PLATFORM_FEEDBACK_ATTACHMENTS_BUCKET,
  );

  if (!result.ok) {
    return result;
  }

  revalidatePath("/admin/feedback");
  revalidatePath("/admin", "layout");
  return { ok: true };
}
