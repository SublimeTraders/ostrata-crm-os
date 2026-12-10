"use server";

import { revalidatePath } from "next/cache";

import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import {
  SYSTEM_PERMISSION_PROFILE_API_NAMES,
  SYSTEM_PERMISSION_PROFILE_IDS,
} from "@/lib/workspace/permission-profiles";

/**
 * Workspace admin without a seat claims one free seat for themselves.
 */
export async function claimOwnSeatAction(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  const membership = await requireWorkspaceAdmin();
  const serviceResult = tryCreateServiceRoleClient();
  if (!serviceResult.ok) {
    return { ok: false, error: "service_role_unconfigured" };
  }

  const { assignSeat } = await import("@/lib/workspace/seats");
  const result = await assignSeat(serviceResult.client, {
    organizationId: membership.organizationId,
    userId: membership.userId,
    permissionProfileId: SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN,
    permissionProfileApiName: SYSTEM_PERMISSION_PROFILE_API_NAMES.WORKSPACE_ADMIN,
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidatePath("/dashboard", "layout");
  revalidatePath("/dashboard/operations");
  revalidatePath("/dashboard/views", "layout");
  revalidatePath("/dashboard/billing");
  revalidatePath("/dashboard/members");
  return { ok: true };
}
