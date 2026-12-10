"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";

import { sendPlatformFeedbackSubmittedEmail } from "@/lib/notifications/platform-feedback-email";
import { generatePlatformFeedbackIssueCode } from "@/lib/platform-feedback/issue-code";
import { buildPlatformFeedbackImageStoragePath } from "@/lib/platform-feedback/storage";
import { cancelPlatformFeedbackTicketBySubmitter } from "@/lib/platform-feedback/platform-feedback-service";
import {
  isPlatformFeedbackPriority,
  isPlatformFeedbackType,
  PLATFORM_FEEDBACK_ATTACHMENTS_BUCKET,
  PLATFORM_FEEDBACK_IMAGE_MAX_BYTES,
  PLATFORM_FEEDBACK_USER_OPEN_STATUSES,
  type PlatformFeedbackPriority,
  type PlatformFeedbackStatus,
  type PlatformFeedbackType,
  type PlatformFeedbackUserTicketSummary,
  formatPlatformFeedbackDescriptionSnippet,
} from "@/lib/platform-feedback/types";
import { getAppLocale } from "@/lib/i18n/locale";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { readNamesFromUserMetadata } from "@/lib/workspace/organization-member-profile";

export type SubmitPlatformFeedbackResult =
  | { ok: true; ticketId: string }
  | { ok: false; error: string };

function trimField(value: FormDataEntryValue | null, maxLength: number): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text) return "";
  return text.slice(0, maxLength);
}

export async function submitPlatformFeedbackAction(
  formData: FormData,
): Promise<SubmitPlatformFeedbackResult> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.id !== membership.userId) {
    return { ok: false, error: "You must be signed in to submit feedback." };
  }

  const subject = trimField(formData.get("subject"), 200);
  const description = trimField(formData.get("description"), 10000);
  const typeRaw = trimField(formData.get("type"), 32);

  if (!subject) {
    return { ok: false, error: "Subject is required." };
  }
  if (!description) {
    return { ok: false, error: "Description is required." };
  }
  if (!isPlatformFeedbackType(typeRaw)) {
    return { ok: false, error: "Select a valid feedback type." };
  }

  const type: PlatformFeedbackType = typeRaw;
  let priority: PlatformFeedbackPriority | null = null;

  if (type === "bug_report") {
    const priorityRaw = trimField(formData.get("priority"), 16);
    if (!isPlatformFeedbackPriority(priorityRaw)) {
      return { ok: false, error: "Select a priority for bug reports." };
    }
    priority = priorityRaw;
  }

  const file = formData.get("image");
  if (file instanceof File && file.size > 0) {
    if (!file.type.startsWith("image/")) {
      return { ok: false, error: "Only image files are allowed." };
    }
    if (file.size > PLATFORM_FEEDBACK_IMAGE_MAX_BYTES) {
      return { ok: false, error: "Image exceeds 2MB max size." };
    }
  }

  const service = createServiceRoleClient();

  const [{ data: memberProfile }, { data: organization }] = await Promise.all([
    service
      .from("organization_members")
      .select("first_name, last_name, username")
      .eq("organization_id", membership.organizationId)
      .eq("user_id", membership.userId)
      .maybeSingle(),
    service
      .from("organizations")
      .select("name, workspace_slug")
      .eq("id", membership.organizationId)
      .maybeSingle(),
  ]);

  if (!organization) {
    return { ok: false, error: "Workspace not found." };
  }

  const metadataNames = readNamesFromUserMetadata(user);
  const firstName = memberProfile?.first_name?.trim() || metadataNames.firstName;
  const lastName = memberProfile?.last_name?.trim() || metadataNames.lastName;
  const userName = memberProfile?.username?.trim() || null;
  const email = user.email?.trim() || membership.email?.trim() || null;

  const ticketId = randomUUID();
  const issueCode = generatePlatformFeedbackIssueCode();
  let imageStoragePath: string | null = null;
  let imageMimeType: string | null = null;
  let imageFileName: string | null = null;

  if (file instanceof File && file.size > 0) {
    imageStoragePath = buildPlatformFeedbackImageStoragePath({
      organizationId: membership.organizationId,
      ticketId,
      fileName: file.name,
    });
    imageMimeType = file.type || "application/octet-stream";
    imageFileName = file.name;
    const bytes = Buffer.from(await file.arrayBuffer());
    const uploaded = await service.storage
      .from(PLATFORM_FEEDBACK_ATTACHMENTS_BUCKET)
      .upload(imageStoragePath, bytes, { upsert: false, contentType: imageMimeType });

    if (uploaded.error) {
      console.error("[platform-feedback] image upload", uploaded.error);
      return { ok: false, error: "Could not upload image. Try again." };
    }
  }

  const { error: insertError } = await service.from("platform_feedback_tickets").insert({
    id: ticketId,
    issue_code: issueCode,
    organization_id: membership.organizationId,
    organization_name: organization.name,
    workspace_slug: organization.workspace_slug,
    submitted_by_user_id: membership.userId,
    submitted_by_user_name: userName,
    submitted_by_first_name: firstName,
    submitted_by_last_name: lastName,
    submitted_by_email: email,
    type,
    priority,
    subject,
    description,
    image_storage_path: imageStoragePath,
    image_mime_type: imageMimeType,
    image_file_name: imageFileName,
    status: "new",
  });

  if (insertError) {
    console.error("[platform-feedback] insert", insertError);
    if (imageStoragePath) {
      await service.storage.from(PLATFORM_FEEDBACK_ATTACHMENTS_BUCKET).remove([imageStoragePath]);
    }
    return { ok: false, error: "Could not save your feedback. Try again." };
  }

  const locale = await getAppLocale();

  if (email) {
    await sendPlatformFeedbackSubmittedEmail({
      email,
      firstName,
      lastName,
      subject,
      type,
      priority,
      organizationName: organization.name,
      ticketId,
      issueCode,
      locale,
    });
  }

  revalidatePath("/admin", "layout");

  return {
    ok: true,
    ticketId,
  };
}

export type ListMyOpenPlatformFeedbackTicketsResult =
  | { ok: true; tickets: PlatformFeedbackUserTicketSummary[] }
  | { ok: false; error: string };

export async function listMyOpenPlatformFeedbackTicketsAction(): Promise<ListMyOpenPlatformFeedbackTicketsResult> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.id !== membership.userId) {
    return { ok: false, error: "You must be signed in to view your requests." };
  }

  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("platform_feedback_tickets")
    .select("id, issue_code, subject, description, type, priority, status, created_at")
    .eq("organization_id", membership.organizationId)
    .eq("submitted_by_user_id", membership.userId)
    .in("status", [...PLATFORM_FEEDBACK_USER_OPEN_STATUSES])
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[platform-feedback] list mine", error);
    return { ok: false, error: "Could not load your requests." };
  }

  const tickets = (data ?? []).map((row) => {
    const type = isPlatformFeedbackType(row.type as string)
      ? (row.type as PlatformFeedbackType)
      : "other";
    return {
      id: row.id as string,
      issueCode: row.issue_code as string,
      subject: row.subject as string,
      descriptionSnippet: formatPlatformFeedbackDescriptionSnippet(row.description as string),
      type,
      priority: (row.priority as PlatformFeedbackPriority | null) ?? null,
      status: row.status as PlatformFeedbackStatus,
      createdAt: row.created_at as string,
    };
  });

  return { ok: true, tickets };
}

export type CancelMyPlatformFeedbackTicketResult = { ok: true } | { ok: false; error: string };

export async function cancelMyPlatformFeedbackTicketAction(
  ticketId: string,
): Promise<CancelMyPlatformFeedbackTicketResult> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user || user.id !== membership.userId) {
    return { ok: false, error: "You must be signed in to cancel a request." };
  }
  if (!ticketId.trim()) {
    return { ok: false, error: "Request not found." };
  }

  const service = createServiceRoleClient();
  return cancelPlatformFeedbackTicketBySubmitter(
    service,
    ticketId,
    membership.organizationId,
    membership.userId,
  );
}
