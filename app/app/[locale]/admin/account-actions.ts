"use server";

import { revalidatePath } from "next/cache";

import {
  deleteAuthUserAndRows,
  deleteOrganizationCascade,
  getWorkspaceAdminMemberships,
} from "@/lib/admin/delete-user";
import { wouldViolateLastFullAdminGuard } from "@/lib/admin/platform-admin-safeguard";
import { deleteAllTotpFactorsForUser } from "@/lib/admin/user-mfa-admin";
import { assertPlatformAdminAction } from "@/lib/admin/require-platform-admin";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export async function setPlatformSignupEnabled(enabled: boolean) {
  await assertPlatformAdminAction("accounts");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { error } = await supabase
    .from("platform_settings")
    .update({
      signup_enabled: enabled,
      updated_at: new Date().toISOString(),
      updated_by: user?.id ?? null,
    })
    .eq("id", 1);

  if (error) {
    throw error;
  }

  revalidatePath("/admin", "layout");
  revalidatePath("/");
  revalidatePath("/register");
  revalidatePath("/login");
}

export async function setUserAccountStatus(
  userId: string,
  status: "active" | "inactive",
) {
  await assertPlatformAdminAction("accounts");
  const service = createServiceRoleClient();

  if (status === "inactive") {
    const { data: platformAdminRow } = await service
      .from("platform_admins")
      .select("user_id")
      .eq("user_id", userId)
      .maybeSingle();

    if (platformAdminRow) {
      const blocked = await wouldViolateLastFullAdminGuard(service, {
        excludeUserId: userId,
        proposedStatus: "inactive",
      });
      if (blocked) {
        throw new Error("Cannot deactivate the last active platform admin with full permissions.");
      }
    }
  }
  const now = new Date().toISOString();
  const { error } = await service.from("profiles").upsert(
    {
      user_id: userId,
      status,
      updated_at: now,
    },
    { onConflict: "user_id" },
  );
  if (error) {
    throw error;
  }
  revalidatePath("/admin", "layout");
}

export type ResetPlatformUserMfaResult =
  | { ok: true; deletedCount: number }
  | { ok: false; error: "not_found" | "no_factors" | "unknown" };

/** Removes all TOTP factors; user must re-enroll before admin routes grant AAL2 again. */
export async function resetPlatformUserMfa(
  targetUserId: string,
): Promise<ResetPlatformUserMfaResult> {
  await assertPlatformAdminAction("accounts");

  const service = createServiceRoleClient();
  const { data: authUser, error: authLookupError } =
    await service.auth.admin.getUserById(targetUserId);

  if (authLookupError || !authUser.user) {
    return { ok: false, error: "not_found" };
  }

  try {
    const deletedCount = await deleteAllTotpFactorsForUser(service, targetUserId);
    if (deletedCount === 0) {
      return { ok: false, error: "no_factors" };
    }

    revalidatePath("/admin/accounts");
    revalidatePath("/admin", "layout");

    return { ok: true, deletedCount };
  } catch (err) {
    console.error("[admin] reset user MFA", err);
    return { ok: false, error: "unknown" };
  }
}

export type DeletePlatformUserResult =
  | { ok: true }
  | { ok: false; error: "self" | "platform_admin" | "not_found" | "unknown" };

/** Permanently deletes an auth user; optionally deletes workspaces where they are owner/admin. */
export async function deletePlatformUser(
  targetUserId: string,
  deleteOrganizations: boolean,
): Promise<DeletePlatformUserResult> {
  await assertPlatformAdminAction("accounts");

  const session = await createClient();
  const {
    data: { user: actor },
  } = await session.auth.getUser();

  if (!actor) {
    return { ok: false, error: "unknown" };
  }

  if (actor.id === targetUserId) {
    return { ok: false, error: "self" };
  }

  const service = createServiceRoleClient();

  const { data: platformAdminRow } = await service
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", targetUserId)
    .maybeSingle();

  if (platformAdminRow) {
    return { ok: false, error: "platform_admin" };
  }

  const { data: authUser, error: authLookupError } =
    await service.auth.admin.getUserById(targetUserId);

  if (authLookupError || !authUser.user) {
    return { ok: false, error: "not_found" };
  }

  try {
    const adminMemberships = await getWorkspaceAdminMemberships(service, targetUserId);

    if (deleteOrganizations && adminMemberships.length > 0) {
      for (const membership of adminMemberships) {
        await deleteOrganizationCascade(service, membership.organizationId);
      }
    }

    await deleteAuthUserAndRows(service, targetUserId);
  } catch (err) {
    console.error("[admin] delete user", err);
    return { ok: false, error: "unknown" };
  }

  revalidatePath("/admin", "layout");

  return { ok: true };
}
