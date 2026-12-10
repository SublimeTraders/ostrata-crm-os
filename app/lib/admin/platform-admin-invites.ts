import { findAuthUserByEmail } from "@/lib/admin/auth-users";
import { buildPlatformAdminInviteUrl } from "@/lib/admin/build-platform-admin-invite-url";
import {
  parsePlatformAdminInviteRow,
  PLATFORM_ADMIN_INVITE_ROW_SELECT,
  getPlatformAdminInviteByToken,
  type PlatformAdminInviteRow,
  type PlatformAdminInviteStatus,
} from "@/lib/admin/platform-admin-invite-row";
import {
  generatePlatformAdminInviteToken,
  platformAdminInviteExpiresAt,
} from "@/lib/admin/platform-admin-invite-token";
import {
  hasAnyPlatformAdminPermission,
  sanitizeGrantedPlatformAdminPermissions,
  type PlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";
import { splitRecipientName } from "@/lib/admin/split-recipient-name";
import {
  emailsMatchForInvite,
  resolveAuthUserEmail,
} from "@/lib/auth/resolve-auth-user-email";
import {
  normalizePlatformAdminInviteLocale,
  type PlatformAdminInviteLocale,
} from "@/lib/notifications/platform-admin-invite-email";
import type { createServiceRoleClient } from "@/lib/supabase/service-role";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

export { splitRecipientName };

async function isExistingPlatformAdmin(
  service: ServiceClient,
  email: string,
): Promise<boolean> {
  const authUser = await findAuthUserByEmail(service, email.trim().toLowerCase());
  if (!authUser) {
    return false;
  }

  const { data } = await service
    .from("platform_admins")
    .select("user_id")
    .eq("user_id", authUser.id)
    .maybeSingle();

  return Boolean(data);
}

export async function createPlatformAdminInvite(
  service: ServiceClient,
  input: {
    email: string;
    recipientName: string;
    permissions: PlatformAdminPermissions;
    grantorPermissions: PlatformAdminPermissions;
    invitedByUserId: string;
    locale?: PlatformAdminInviteLocale | string | null;
  },
): Promise<
  | { ok: true; invite: PlatformAdminInviteRow }
  | {
      ok: false;
      error:
        | "invalid_email"
        | "invalid_name"
        | "invalid_permissions"
        | "invalid_locale"
        | "duplicate"
        | "already_admin"
        | "unknown";
    }
> {
  const normalized = input.email.trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { ok: false, error: "invalid_email" };
  }

  const recipientName = input.recipientName.trim().replace(/\s+/g, " ");
  if (!recipientName) {
    return { ok: false, error: "invalid_name" };
  }

  const permissions = sanitizeGrantedPlatformAdminPermissions(
    input.permissions,
    input.grantorPermissions,
  );
  if (!hasAnyPlatformAdminPermission(permissions)) {
    return { ok: false, error: "invalid_permissions" };
  }

  const localeInput = input.locale ?? "en";
  if (localeInput !== "en" && localeInput !== "fr") {
    return { ok: false, error: "invalid_locale" };
  }
  const locale = normalizePlatformAdminInviteLocale(localeInput);

  if (await isExistingPlatformAdmin(service, normalized)) {
    return { ok: false, error: "already_admin" };
  }

  const { data: existingPending } = await service
    .from("platform_admin_invites")
    .select("id")
    .eq("email", normalized)
    .eq("status", "pending")
    .maybeSingle();

  if (existingPending) {
    return { ok: false, error: "duplicate" };
  }

  const token = generatePlatformAdminInviteToken();
  const now = new Date().toISOString();
  const { data, error } = await service
    .from("platform_admin_invites")
    .insert({
      email: normalized,
      recipient_name: recipientName,
      permissions,
      locale,
      token,
      status: "pending",
      expires_at: platformAdminInviteExpiresAt(),
      invited_by: input.invitedByUserId,
      created_at: now,
      updated_at: now,
    })
    .select(PLATFORM_ADMIN_INVITE_ROW_SELECT)
    .single();

  if (error || !data) {
    console.error("[platform-admin-invites] create", error);
    return { ok: false, error: "unknown" };
  }

  return { ok: true, invite: parsePlatformAdminInviteRow(data) };
}

export { getPlatformAdminInviteByToken };

export async function revokePlatformAdminInvite(
  service: ServiceClient,
  inviteId: string,
): Promise<{ ok: true } | { ok: false; error: "not_found" | "not_pending" | "unknown" }> {
  const { data, error } = await service
    .from("platform_admin_invites")
    .select("id, status")
    .eq("id", inviteId)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: "not_found" };
  }

  if (data.status !== "pending") {
    return { ok: false, error: "not_pending" };
  }

  const { error: updateError } = await service
    .from("platform_admin_invites")
    .update({ status: "revoked", updated_at: new Date().toISOString() })
    .eq("id", inviteId)
    .eq("status", "pending");

  if (updateError) {
    console.error("[platform-admin-invites] revoke", updateError);
    return { ok: false, error: "unknown" };
  }

  return { ok: true };
}

export async function deletePlatformAdminInvite(
  service: ServiceClient,
  inviteId: string,
): Promise<{ ok: true } | { ok: false; error: "not_found" | "not_removable" | "unknown" }> {
  const { data, error } = await service
    .from("platform_admin_invites")
    .select(PLATFORM_ADMIN_INVITE_ROW_SELECT)
    .eq("id", inviteId)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: "not_found" };
  }

  const invite = parsePlatformAdminInviteRow(data);
  const removable =
    invite.status === "revoked" ||
    invite.status === "expired" ||
    invite.effectiveStatus === "expired";

  if (!removable) {
    return { ok: false, error: "not_removable" };
  }

  const { error: deleteError } = await service
    .from("platform_admin_invites")
    .delete()
    .eq("id", inviteId);

  if (deleteError) {
    console.error("[platform-admin-invites] delete", deleteError);
    return { ok: false, error: "unknown" };
  }

  return { ok: true };
}

export async function resendPlatformAdminInvite(
  service: ServiceClient,
  inviteId: string,
): Promise<
  | { ok: true; invite: PlatformAdminInviteRow }
  | { ok: false; error: "not_found" | "not_pending" | "unknown" }
> {
  const { data, error } = await service
    .from("platform_admin_invites")
    .select(PLATFORM_ADMIN_INVITE_ROW_SELECT)
    .eq("id", inviteId)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: "not_found" };
  }

  const invite = parsePlatformAdminInviteRow(data);
  if (invite.status !== "pending") {
    return { ok: false, error: "not_pending" };
  }

  const newToken = generatePlatformAdminInviteToken();
  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await service
    .from("platform_admin_invites")
    .update({
      token: newToken,
      expires_at: platformAdminInviteExpiresAt(),
      updated_at: now,
    })
    .eq("id", inviteId)
    .eq("status", "pending")
    .select(PLATFORM_ADMIN_INVITE_ROW_SELECT)
    .single();

  if (updateError || !updated) {
    console.error("[platform-admin-invites] resend", updateError);
    return { ok: false, error: "unknown" };
  }

  return { ok: true, invite: parsePlatformAdminInviteRow(updated) };
}

export function buildPlatformAdminInviteUrlForRow(
  origin: string,
  token: string,
  locale?: string | null,
): string {
  return buildPlatformAdminInviteUrl(origin, token, locale);
}

export type PlatformAdminInviteAcceptError =
  | "invalid_invite"
  | "expired"
  | "revoked"
  | "wrong_password"
  | "email_mismatch"
  | "already_admin"
  | "unknown";

type ValidatedAdminInvite = {
  invite: PlatformAdminInviteRow;
};

async function validatePendingAdminInvite(
  service: ServiceClient,
  token: string,
): Promise<
  | { ok: true; validated: ValidatedAdminInvite }
  | { ok: false; error: PlatformAdminInviteAcceptError }
> {
  const invite = await getPlatformAdminInviteByToken(service, token);
  if (!invite) {
    return { ok: false, error: "invalid_invite" };
  }

  if (invite.effectiveStatus === "expired") {
    await service
      .from("platform_admin_invites")
      .update({ status: "expired", updated_at: new Date().toISOString() })
      .eq("id", invite.id)
      .eq("status", "pending");
    return { ok: false, error: "expired" };
  }

  if (invite.status === "revoked") {
    return { ok: false, error: "revoked" };
  }

  if (invite.status !== "pending") {
    return { ok: false, error: "invalid_invite" };
  }

  if (await isExistingPlatformAdmin(service, invite.email)) {
    return { ok: false, error: "already_admin" };
  }

  return { ok: true, validated: { invite } };
}

async function grantPlatformAdminAccess(
  service: ServiceClient,
  input: {
    invite: PlatformAdminInviteRow;
    userId: string;
    firstName: string;
    lastName: string;
  },
): Promise<{ ok: true } | { ok: false; error: PlatformAdminInviteAcceptError }> {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!firstName || !lastName) {
    return { ok: false, error: "unknown" };
  }

  const now = new Date().toISOString();
  const { error: adminError } = await service.from("platform_admins").upsert(
    {
      user_id: input.userId,
      permissions: input.invite.permissions,
      invited_by: input.invite.invitedByUserId,
      updated_at: now,
    },
    { onConflict: "user_id" },
  );

  if (adminError) {
    console.error("[platform-admin-invites] grant admin", adminError);
    return { ok: false, error: "unknown" };
  }

  const { data: existingAuth } = await service.auth.admin.getUserById(input.userId);
  const existingMetadata = (existingAuth.user?.user_metadata ?? {}) as Record<string, unknown>;

  await Promise.all([
    service.from("profiles").upsert(
      { user_id: input.userId, status: "active", updated_at: now },
      { onConflict: "user_id" },
    ),
    service.auth.admin.updateUserById(input.userId, {
      user_metadata: {
        ...existingMetadata,
        first_name: firstName,
        last_name: lastName,
      },
    }),
    service.from("platform_admin_invites").update({
      status: "accepted",
      accepted_at: now,
      auth_user_id: input.userId,
      updated_at: now,
    }).eq("id", input.invite.id),
  ]);

  return { ok: true };
}

export async function acceptPlatformAdminInviteWithOAuthUser(
  service: ServiceClient,
  input: {
    token: string;
    userId: string;
    email: string;
    firstName: string;
    lastName: string;
  },
): Promise<{ ok: true; userId: string } | { ok: false; error: PlatformAdminInviteAcceptError }> {
  const validation = await validatePendingAdminInvite(service, input.token);
  if (!validation.ok) {
    return validation;
  }

  const { invite } = validation.validated;
  const resolvedEmail = await resolveAuthUserEmail(service, input.userId);
  if (!resolvedEmail || !emailsMatchForInvite(invite.email, resolvedEmail)) {
    return { ok: false, error: "email_mismatch" };
  }

  const grant = await grantPlatformAdminAccess(service, {
    invite,
    userId: input.userId,
    firstName: input.firstName,
    lastName: input.lastName,
  });

  if (!grant.ok) {
    return grant;
  }

  return { ok: true, userId: input.userId };
}

export async function acceptPlatformAdminInvite(
  service: ServiceClient,
  input: {
    token: string;
    firstName: string;
    lastName: string;
    password: string;
  },
): Promise<{ ok: true; userId: string } | { ok: false; error: PlatformAdminInviteAcceptError }> {
  const validation = await validatePendingAdminInvite(service, input.token);
  if (!validation.ok) {
    return validation;
  }

  const { invite } = validation.validated;
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!firstName || !lastName) {
    return { ok: false, error: "unknown" };
  }

  let userId: string;
  const existingAuth = await findAuthUserByEmail(service, invite.email);

  if (existingAuth) {
    const { error: signInError } = await service.auth.signInWithPassword({
      email: invite.email,
      password: input.password,
    });
    if (signInError) {
      return { ok: false, error: "wrong_password" };
    }
    userId = existingAuth.id;

    await service.auth.admin.updateUserById(userId, {
      user_metadata: {
        ...(existingAuth.user_metadata ?? {}),
        first_name: firstName,
        last_name: lastName,
      },
    });
  } else {
    const { isSignupAutoconfirmEnabled, signUpWithAutoconfirm } = await import(
      "@/lib/auth/sign-up-server"
    );
    if (isSignupAutoconfirmEnabled()) {
      const result = await signUpWithAutoconfirm(invite.email, input.password);
      if (!result.ok) {
        return { ok: false, error: "unknown" };
      }
      userId = result.userId;
      await service.auth.admin.updateUserById(userId, {
        user_metadata: { first_name: firstName, last_name: lastName },
      });
    } else {
      const { data: signUpData, error: signUpError } = await service.auth.admin.createUser({
        email: invite.email,
        password: input.password,
        email_confirm: true,
        user_metadata: { first_name: firstName, last_name: lastName },
      });
      if (signUpError || !signUpData.user) {
        console.error("[platform-admin-invites] createUser", signUpError);
        return { ok: false, error: "unknown" };
      }
      userId = signUpData.user.id;
    }
  }

  const grant = await grantPlatformAdminAccess(service, {
    invite,
    userId,
    firstName,
    lastName,
  });

  if (!grant.ok) {
    return grant;
  }

  return { ok: true, userId };
}

export type { PlatformAdminInviteRow, PlatformAdminInviteStatus };
export { listPlatformAdminInvites } from "@/lib/admin/platform-admin-invite-row";
