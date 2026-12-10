"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  sendJoinRequestApprovedEmail,
  sendJoinRequestRejectedEmail,
} from "@/lib/notifications/join-request-email";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  approveWorkspaceJoinRequest,
  rejectWorkspaceJoinRequest,
} from "@/lib/workspace/join-requests";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

const APPROVALS_PATH = "/dashboard/approvals";

export async function approveJoinRequestAction(formData: FormData): Promise<void> {
  const requestId = String(formData.get("requestId") ?? "").trim();
  const permissionProfileId = String(formData.get("permissionProfileId") ?? "").trim();
  const assignSeat = formData.get("assignSeat") === "true";

  if (!requestId || !permissionProfileId) {
    redirect(`${APPROVALS_PATH}?error=profile_required`);
  }

  const membership = await requireWorkspaceAdmin();
  const service = createServiceRoleClient();

  const { data: org } = await service
    .from("organizations")
    .select("name")
    .eq("id", membership.organizationId)
    .maybeSingle();

  const result = await approveWorkspaceJoinRequest(service, {
    requestId,
    organizationId: membership.organizationId,
    reviewedByUserId: membership.userId,
    permissionProfileId,
    assignSeat,
  });

  if (!result.ok) {
    redirect(`${APPROVALS_PATH}?error=${result.error}`);
  }

  if (result.email) {
    await sendJoinRequestApprovedEmail({
      email: result.email,
      workspaceName: org?.name ?? membership.organizationName,
      locale: result.locale,
    });
  }

  revalidatePath(APPROVALS_PATH);
  redirect(`${APPROVALS_PATH}?notice=approved`);
}

export async function rejectJoinRequestAction(formData: FormData): Promise<void> {
  const requestId = String(formData.get("requestId") ?? "").trim();

  if (!requestId) {
    redirect(`${APPROVALS_PATH}?error=unknown`);
  }

  const membership = await requireWorkspaceAdmin();
  const service = createServiceRoleClient();

  const { data: org } = await service
    .from("organizations")
    .select("name")
    .eq("id", membership.organizationId)
    .maybeSingle();

  const result = await rejectWorkspaceJoinRequest(service, {
    requestId,
    organizationId: membership.organizationId,
    reviewedByUserId: membership.userId,
  });

  if (!result.ok) {
    redirect(`${APPROVALS_PATH}?error=${result.error}`);
  }

  if (result.email) {
    await sendJoinRequestRejectedEmail({
      email: result.email,
      workspaceName: org?.name ?? membership.organizationName,
      locale: result.locale,
    });
  }

  revalidatePath(APPROVALS_PATH);
  redirect(`${APPROVALS_PATH}?notice=rejected`);
}
