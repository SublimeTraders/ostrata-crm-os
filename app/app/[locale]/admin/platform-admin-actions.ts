"use server";

import { revalidatePath } from "next/cache";

import { buildPlatformAdminInviteUrl } from "@/lib/admin/build-platform-admin-invite-url";
import {
  createPlatformAdminInvite,
  deletePlatformAdminInvite,
  resendPlatformAdminInvite,
  revokePlatformAdminInvite,
} from "@/lib/admin/platform-admin-invites";
import {
  hasAnyPlatformAdminPermission,
  parsePlatformAdminPermissions,
  sanitizeGrantedPlatformAdminPermissions,
  type PlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";
import { wouldViolateLastFullAdminGuard } from "@/lib/admin/platform-admin-safeguard";
import { assertPlatformAdminAction } from "@/lib/admin/require-platform-admin";
import { getMfaAssuranceLevel, isAal2 } from "@/lib/auth/mfa";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { sendPlatformAdminInviteEmail } from "@/lib/notifications/platform-admin-invite-email";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

async function resolveInviteOrigin(): Promise<string> {
  return (
    (await getAuthRedirectOrigin()) ??
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") ??
    "http://localhost:3000"
  );
}

async function loadActorPermissions(): Promise<PlatformAdminPermissions> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    throw new Error("Unauthorized");
  }

  const { data: row } = await supabase
    .from("platform_admins")
    .select("permissions")
    .eq("user_id", user.id)
    .maybeSingle();

  return parsePlatformAdminPermissions(row?.permissions);
}

export type SendPlatformAdminInviteResult =
  | { ok: true; inviteId: string }
  | {
      ok: false;
      error:
        | "invalid_email"
        | "invalid_name"
        | "invalid_permissions"
        | "duplicate"
        | "already_admin"
        | "unknown";
    };

export async function sendPlatformAdminInviteAction(input: {
  email: string;
  recipientName: string;
  permissions: PlatformAdminPermissions;
  locale: "en" | "fr";
}): Promise<SendPlatformAdminInviteResult> {
  await assertPlatformAdminAction("admins");

  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) {
    return { ok: false, error: "unknown" };
  }

  const grantorPermissions = await loadActorPermissions();
  const service = createServiceRoleClient();
  const locale = input.locale === "fr" ? "fr" : "en";
  const result = await createPlatformAdminInvite(service, {
    email: input.email,
    recipientName: input.recipientName,
    permissions: input.permissions,
    grantorPermissions,
    invitedByUserId: user.id,
    locale,
  });

  if (!result.ok) {
    if (result.error === "invalid_locale") {
      return { ok: false, error: "unknown" };
    }
    return { ok: false, error: result.error };
  }

  const origin = await resolveInviteOrigin();
  const inviteUrl = buildPlatformAdminInviteUrl(origin, result.invite.token, result.invite.locale);

  await sendPlatformAdminInviteEmail({
    email: result.invite.email,
    recipientName: result.invite.recipientName,
    permissions: result.invite.permissions,
    inviteUrl,
    expiresAt: result.invite.expiresAt,
    locale: result.invite.locale,
    requestOrigin: origin,
  });

  revalidatePath("/admin/admins");
  return { ok: true, inviteId: result.invite.id };
}

export type RevokePlatformAdminInviteResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "not_pending" | "unknown" };

export async function revokePlatformAdminInviteAction(
  inviteId: string,
): Promise<RevokePlatformAdminInviteResult> {
  await assertPlatformAdminAction("admins");
  const service = createServiceRoleClient();
  const result = await revokePlatformAdminInvite(service, inviteId);
  if (result.ok) {
    revalidatePath("/admin/admins");
  }
  return result;
}

export type DeletePlatformAdminInviteResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "not_removable" | "unknown" };

export async function deletePlatformAdminInviteAction(
  inviteId: string,
): Promise<DeletePlatformAdminInviteResult> {
  await assertPlatformAdminAction("admins");
  const service = createServiceRoleClient();
  const result = await deletePlatformAdminInvite(service, inviteId);
  if (result.ok) {
    revalidatePath("/admin/admins");
  }
  return result;
}

export type ResendPlatformAdminInviteResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "not_pending" | "unknown" };

export async function resendPlatformAdminInviteAction(
  inviteId: string,
): Promise<ResendPlatformAdminInviteResult> {
  await assertPlatformAdminAction("admins");
  const service = createServiceRoleClient();
  const result = await resendPlatformAdminInvite(service, inviteId);
  if (!result.ok) {
    return result;
  }

  const origin = await resolveInviteOrigin();
  const inviteUrl = buildPlatformAdminInviteUrl(origin, result.invite.token, result.invite.locale);

  await sendPlatformAdminInviteEmail({
    email: result.invite.email,
    recipientName: result.invite.recipientName,
    permissions: result.invite.permissions,
    inviteUrl,
    expiresAt: result.invite.expiresAt,
    locale: result.invite.locale,
    requestOrigin: origin,
  });

  revalidatePath("/admin/admins");
  return { ok: true };
}

export type UpdatePlatformAdminPermissionsResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "not_found"
        | "invalid_permissions"
        | "last_full_admin"
        | "forbidden_grant"
        | "unknown";
    };

export async function updatePlatformAdminPermissionsAction(input: {
  userId: string;
  permissions: PlatformAdminPermissions;
}): Promise<UpdatePlatformAdminPermissionsResult> {
  await assertPlatformAdminAction("admins");

  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) {
    return { ok: false, error: "unknown" };
  }

  const grantorPermissions = await loadActorPermissions();
  const sanitized = sanitizeGrantedPlatformAdminPermissions(
    input.permissions,
    grantorPermissions,
  );

  if (!hasAnyPlatformAdminPermission(sanitized)) {
    return { ok: false, error: "invalid_permissions" };
  }

  const service = createServiceRoleClient();
  const { data: existing } = await service
    .from("platform_admins")
    .select("user_id, permissions")
    .eq("user_id", input.userId)
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: "not_found" };
  }

  const blocked = await wouldViolateLastFullAdminGuard(service, {
    excludeUserId: input.userId,
    proposedPermissions: sanitized,
  });
  if (blocked) {
    return { ok: false, error: "last_full_admin" };
  }

  const { error } = await service
    .from("platform_admins")
    .update({
      permissions: sanitized,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", input.userId);

  if (error) {
    console.error("[platform-admin-actions] update permissions", error);
    return { ok: false, error: "unknown" };
  }

  revalidatePath("/admin/admins");
  revalidatePath("/admin", "layout");
  return { ok: true };
}

export type UpdatePlatformAdminMfaRequiredResult =
  | { ok: true; mfaRequired: boolean; requiresMfaStep: boolean }
  | { ok: false; error: "not_found" | "unknown" };

/**
 * Per-admin MFA toggle. When enabled, that admin must enroll/verify before
 * using platform admin. Enabling for yourself at AAL1 returns `requiresMfaStep`
 * so the UI can send you to `/account/mfa` immediately.
 */
export async function updatePlatformAdminMfaRequiredAction(input: {
  userId: string;
  mfaRequired: boolean;
}): Promise<UpdatePlatformAdminMfaRequiredResult> {
  await assertPlatformAdminAction("admins");

  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) {
    return { ok: false, error: "unknown" };
  }

  const service = createServiceRoleClient();
  const { data: existing } = await service
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", input.userId)
    .maybeSingle();

  if (!existing) {
    return { ok: false, error: "not_found" };
  }

  const { error } = await service
    .from("platform_admins")
    .update({
      mfa_required: input.mfaRequired === true,
      updated_at: new Date().toISOString(),
    })
    .eq("user_id", input.userId);

  if (error) {
    console.error("[platform-admin-actions] update mfa_required", error);
    return { ok: false, error: "unknown" };
  }

  let requiresMfaStep = false;
  if (input.mfaRequired === true && input.userId === user.id) {
    const aal = await getMfaAssuranceLevel(session);
    requiresMfaStep = !isAal2(aal?.currentLevel);
  }

  revalidatePath("/admin/admins");
  revalidatePath("/admin", "layout");
  return {
    ok: true,
    mfaRequired: input.mfaRequired === true,
    requiresMfaStep,
  };
}
