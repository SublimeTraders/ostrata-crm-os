import { findAuthUserByEmail } from "@/lib/admin/auth-users";
import { buildOwnerInviteUrl } from "@/lib/admin/build-owner-invite-url";
import {
  parsePlatformOwnerInviteRow,
  PLATFORM_OWNER_INVITE_ROW_SELECT,
  type PlatformOwnerInviteRow,
  type PlatformOwnerInviteStatus,
} from "@/lib/admin/platform-owner-invite-row";
import type { createServiceRoleClient } from "@/lib/supabase/service-role";
import { ensureDefaultObjectSchemasForOrg } from "@/lib/workspace/ensure-default-object-schemas";
import { SYSTEM_PERMISSION_PROFILE_IDS } from "@/lib/workspace/permission-profiles";
import {
  allocateUniqueUsername,
} from "@/lib/workspace/workspace-users";
import {
  allocateUniqueWorkspaceSlug,
  isWorkspaceSlugUniqueViolation,
} from "@/lib/workspace/workspace-slug";
import {
  emailsMatchForInvite,
  resolveAuthUserEmail,
} from "@/lib/auth/resolve-auth-user-email";
import {
  normalizePlatformOwnerInviteLocale,
  type PlatformOwnerInviteLocale,
} from "@/lib/notifications/platform-owner-invite-email";
import {
  generatePlatformOwnerInviteToken,
  platformOwnerInviteExpiresAt,
} from "@/lib/admin/platform-owner-invite-token";
import { normalizeInviteSeatAllocation } from "@/lib/admin/platform-owner-invite-seats";
import { splitRecipientName } from "@/lib/admin/split-recipient-name";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

const MAX_COMPANY_NAME_LENGTH = 120;

export { splitRecipientName };

async function assertEmailCanAcceptOwnerInvite(
  service: ServiceClient,
  email: string,
): Promise<{ ok: true } | { ok: false; reason: "other_workspace" }> {
  const normalized = email.trim().toLowerCase();
  const authUser = await findAuthUserByEmail(service, normalized);
  if (authUser) {
    const { data: membership } = await service
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", authUser.id)
      .maybeSingle();

    if (membership) {
      return { ok: false, reason: "other_workspace" };
    }
  }

  return { ok: true };
}

export async function createPlatformOwnerInvite(
  service: ServiceClient,
  input: {
    email: string;
    recipientName: string;
    companyName: string;
    invitedByUserId: string;
    locale?: PlatformOwnerInviteLocale | string | null;
    seatCount?: number | null;
    seatExpiryMode?: string | null;
    seatExpiresAt?: string | null;
  },
): Promise<
  | { ok: true; invite: PlatformOwnerInviteRow }
  | {
      ok: false;
      error:
        | "invalid_email"
        | "invalid_name"
        | "invalid_company"
        | "invalid_locale"
        | "invalid_seat_count"
        | "invalid_seat_expiry"
        | "invalid_seat_date"
        | "duplicate"
        | "other_workspace"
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

  const companyName = input.companyName.trim();
  if (!companyName) {
    return { ok: false, error: "invalid_company" };
  }
  if (companyName.length > MAX_COMPANY_NAME_LENGTH) {
    return { ok: false, error: "invalid_company" };
  }

  const localeInput = input.locale ?? "en";
  if (localeInput !== "en" && localeInput !== "fr") {
    return { ok: false, error: "invalid_locale" };
  }
  const locale = normalizePlatformOwnerInviteLocale(localeInput);

  const seats = normalizeInviteSeatAllocation({
    seatCount: input.seatCount,
    seatExpiryMode: input.seatExpiryMode,
    seatExpiresAt: input.seatExpiresAt,
  });
  if (!seats.ok) {
    return { ok: false, error: seats.error };
  }

  const emailCheck = await assertEmailCanAcceptOwnerInvite(service, normalized);
  if (!emailCheck.ok) {
    return { ok: false, error: "other_workspace" };
  }

  const { data: existingPending } = await service
    .from("platform_owner_invites")
    .select("id")
    .eq("email", normalized)
    .eq("status", "pending")
    .maybeSingle();

  if (existingPending) {
    return { ok: false, error: "duplicate" };
  }

  const token = generatePlatformOwnerInviteToken();
  const now = new Date().toISOString();
  const { data, error } = await service
    .from("platform_owner_invites")
    .insert({
      email: normalized,
      recipient_name: recipientName,
      company_name: companyName,
      locale,
      token,
      status: "pending",
      expires_at: platformOwnerInviteExpiresAt(),
      invited_by: input.invitedByUserId,
      seat_count: seats.value.seatCount,
      seat_expiry_mode: seats.value.seatExpiryMode,
      seat_expires_at: seats.value.seatExpiresAt,
      created_at: now,
      updated_at: now,
    })
    .select(PLATFORM_OWNER_INVITE_ROW_SELECT)
    .single();

  if (error || !data) {
    console.error("[platform-owner-invites] create", error);
    return { ok: false, error: "unknown" };
  }

  return { ok: true, invite: parsePlatformOwnerInviteRow(data) };
}

export async function getPlatformOwnerInviteByToken(
  service: ServiceClient,
  token: string,
): Promise<(PlatformOwnerInviteRow & { inviteUrl?: string }) | null> {
  const { data, error } = await service
    .from("platform_owner_invites")
    .select(PLATFORM_OWNER_INVITE_ROW_SELECT)
    .eq("token", token)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return parsePlatformOwnerInviteRow(data);
}

export async function revokePlatformOwnerInvite(
  service: ServiceClient,
  inviteId: string,
): Promise<{ ok: true } | { ok: false; error: "not_found" | "not_pending" | "unknown" }> {
  const { data, error } = await service
    .from("platform_owner_invites")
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
    .from("platform_owner_invites")
    .update({ status: "revoked", updated_at: new Date().toISOString() })
    .eq("id", inviteId)
    .eq("status", "pending");

  if (updateError) {
    console.error("[platform-owner-invites] revoke", updateError);
    return { ok: false, error: "unknown" };
  }

  return { ok: true };
}

export async function deletePlatformOwnerInvite(
  service: ServiceClient,
  inviteId: string,
): Promise<{ ok: true } | { ok: false; error: "not_found" | "not_removable" | "unknown" }> {
  const { data, error } = await service
    .from("platform_owner_invites")
    .select(PLATFORM_OWNER_INVITE_ROW_SELECT)
    .eq("id", inviteId)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: "not_found" };
  }

  const invite = parsePlatformOwnerInviteRow(data);
  const removable =
    invite.status === "revoked" ||
    invite.status === "expired" ||
    invite.effectiveStatus === "expired";

  if (!removable) {
    return { ok: false, error: "not_removable" };
  }

  const { error: deleteError } = await service
    .from("platform_owner_invites")
    .delete()
    .eq("id", inviteId);

  if (deleteError) {
    console.error("[platform-owner-invites] delete", deleteError);
    return { ok: false, error: "unknown" };
  }

  return { ok: true };
}

export async function resendPlatformOwnerInvite(
  service: ServiceClient,
  inviteId: string,
): Promise<
  | { ok: true; invite: PlatformOwnerInviteRow }
  | { ok: false; error: "not_found" | "not_pending" | "unknown" }
> {
  const { data, error } = await service
    .from("platform_owner_invites")
    .select(PLATFORM_OWNER_INVITE_ROW_SELECT)
    .eq("id", inviteId)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: "not_found" };
  }

  const invite = parsePlatformOwnerInviteRow(data);
  if (invite.status !== "pending") {
    return { ok: false, error: "not_pending" };
  }

  const newToken = generatePlatformOwnerInviteToken();
  const now = new Date().toISOString();
  const { data: updated, error: updateError } = await service
    .from("platform_owner_invites")
    .update({
      token: newToken,
      expires_at: platformOwnerInviteExpiresAt(),
      updated_at: now,
    })
    .eq("id", inviteId)
    .eq("status", "pending")
    .select(PLATFORM_OWNER_INVITE_ROW_SELECT)
    .single();

  if (updateError || !updated) {
    console.error("[platform-owner-invites] resend", updateError);
    return { ok: false, error: "unknown" };
  }

  return { ok: true, invite: parsePlatformOwnerInviteRow(updated) };
}

export function buildPlatformOwnerInviteUrlForRow(
  origin: string,
  token: string,
  locale?: string | null,
): string {
  return buildOwnerInviteUrl(origin, token, locale);
}

export type PlatformOwnerInviteAcceptError =
  | "invalid_invite"
  | "expired"
  | "revoked"
  | "wrong_password"
  | "email_mismatch"
  | "other_workspace"
  | "username_taken"
  | "unknown";

type ValidatedOwnerInvite = {
  invite: PlatformOwnerInviteRow;
};

async function validatePendingOwnerInvite(
  service: ServiceClient,
  token: string,
): Promise<
  | { ok: true; validated: ValidatedOwnerInvite }
  | { ok: false; error: PlatformOwnerInviteAcceptError }
> {
  const invite = await getPlatformOwnerInviteByToken(service, token);
  if (!invite) {
    return { ok: false, error: "invalid_invite" };
  }

  if (invite.effectiveStatus === "expired") {
    await service
      .from("platform_owner_invites")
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

  const emailCheck = await assertEmailCanAcceptOwnerInvite(service, invite.email);
  if (!emailCheck.ok) {
    return { ok: false, error: "other_workspace" };
  }

  return { ok: true, validated: { invite } };
}

async function provisionOwnerInviteWorkspace(
  service: ServiceClient,
  input: {
    invite: PlatformOwnerInviteRow;
    userId: string;
    firstName: string;
    lastName: string;
  },
): Promise<
  | { ok: true; organizationId: string }
  | { ok: false; error: "username_taken" | "unknown" }
> {
  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!firstName || !lastName) {
    return { ok: false, error: "unknown" };
  }

  const username = await allocateUniqueUsername(
    service,
    firstName,
    lastName,
    input.invite.companyName,
    input.userId,
  );
  if (!username) {
    return { ok: false, error: "username_taken" };
  }

  let orgRow: { id: string } | null = null;

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const workspaceSlug = await allocateUniqueWorkspaceSlug(service, input.invite.companyName);
    const { data, error: orgError } = await service
      .from("organizations")
      .insert({
        name: input.invite.companyName,
        workspace_slug: workspaceSlug,
        // Preset-only: new orgs inherit the platform AI quality preset.
        is_active: true,
        created_by: input.userId,
      })
      .select("id")
      .single();

    if (!orgError && data) {
      orgRow = data;
      break;
    }

    if (orgError && isWorkspaceSlugUniqueViolation(orgError)) {
      continue;
    }

    console.error("[platform-owner-invites] create organization", orgError);
    return { ok: false, error: "unknown" };
  }

  if (!orgRow) {
    return { ok: false, error: "unknown" };
  }

  const { error: memberError } = await service.from("organization_members").insert({
    user_id: input.userId,
    organization_id: orgRow.id,
    role: "owner",
    first_name: firstName,
    last_name: lastName,
    username,
    permission_profile_id: SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN,
  });

  if (memberError) {
    console.error("[platform-owner-invites] insert member", memberError);
    await service.from("organizations").delete().eq("id", orgRow.id);
    return { ok: false, error: "unknown" };
  }

  await ensureDefaultObjectSchemasForOrg(orgRow.id, service);

  const { addSeats } = await import("@/lib/workspace/seats");
  const { resolveInviteSeatExpiresAtAtAccept } = await import(
    "@/lib/admin/platform-owner-invite-seats"
  );
  const seatExpiresAt = resolveInviteSeatExpiresAtAtAccept(
    input.invite.seatExpiryMode,
    input.invite.seatExpiresAt,
  );
  const seatsResult = await addSeats(service, {
    organizationId: orgRow.id,
    count: input.invite.seatCount,
    expiresAt: seatExpiresAt,
    createdBy: input.invite.invitedByUserId,
    source: "platform",
  });
  if (!seatsResult.ok) {
    console.error("[platform-owner-invites] addSeats", seatsResult.error);
    await service.from("organization_members").delete().eq("organization_id", orgRow.id);
    await service.from("organizations").delete().eq("id", orgRow.id);
    return { ok: false, error: "unknown" };
  }

  const { data: freeSeat, error: freeSeatError } = await service
    .from("organization_seats")
    .select("id")
    .eq("organization_id", orgRow.id)
    .is("assigned_user_id", null)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (freeSeatError || !freeSeat) {
    console.error("[platform-owner-invites] free seat", freeSeatError);
    await service.from("organization_members").delete().eq("organization_id", orgRow.id);
    await service.from("organizations").delete().eq("id", orgRow.id);
    return { ok: false, error: "unknown" };
  }

  const assignNow = new Date().toISOString();
  const { error: assignError } = await service
    .from("organization_seats")
    .update({ assigned_user_id: input.userId, updated_at: assignNow })
    .eq("id", freeSeat.id)
    .is("assigned_user_id", null);

  if (assignError) {
    console.error("[platform-owner-invites] assign owner seat", assignError);
    await service.from("organization_members").delete().eq("organization_id", orgRow.id);
    await service.from("organizations").delete().eq("id", orgRow.id);
    return { ok: false, error: "unknown" };
  }

  const now = new Date().toISOString();
  await Promise.all([
    service.from("profiles").upsert(
      { user_id: input.userId, status: "active", updated_at: now },
      { onConflict: "user_id" },
    ),
    service.from("platform_owner_invites").update({
      status: "accepted",
      accepted_at: now,
      auth_user_id: input.userId,
      organization_id: orgRow.id,
      updated_at: now,
    }).eq("id", input.invite.id),
  ]);

  return { ok: true, organizationId: orgRow.id };
}

export async function acceptPlatformOwnerInviteWithOAuthUser(
  service: ServiceClient,
  input: {
    token: string;
    userId: string;
    email: string;
    firstName: string;
    lastName: string;
  },
): Promise<
  | { ok: true; userId: string; organizationId: string }
  | { ok: false; error: PlatformOwnerInviteAcceptError }
> {
  const validation = await validatePendingOwnerInvite(service, input.token);
  if (!validation.ok) {
    return validation;
  }

  const { invite } = validation.validated;
  const resolvedEmail = await resolveAuthUserEmail(service, input.userId);
  if (!resolvedEmail || !emailsMatchForInvite(invite.email, resolvedEmail)) {
    return { ok: false, error: "email_mismatch" };
  }

  if (input.userId) {
    const { data: membership } = await service
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", input.userId)
      .maybeSingle();
    if (membership) {
      return { ok: false, error: "other_workspace" };
    }
  }

  const provision = await provisionOwnerInviteWorkspace(service, {
    invite,
    userId: input.userId,
    firstName: input.firstName,
    lastName: input.lastName,
  });

  if (!provision.ok) {
    return provision;
  }

  return { ok: true, userId: input.userId, organizationId: provision.organizationId };
}

export async function acceptPlatformOwnerInvite(
  service: ServiceClient,
  input: {
    token: string;
    firstName: string;
    lastName: string;
    password: string;
  },
): Promise<
  | { ok: true; userId: string; organizationId: string }
  | { ok: false; error: PlatformOwnerInviteAcceptError }
> {
  const validation = await validatePendingOwnerInvite(service, input.token);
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
        console.error("[platform-owner-invites] createUser", signUpError);
        return { ok: false, error: "unknown" };
      }
      userId = signUpData.user.id;
    }
  }

  const provision = await provisionOwnerInviteWorkspace(service, {
    invite,
    userId,
    firstName,
    lastName,
  });

  if (!provision.ok) {
    return provision;
  }

  return { ok: true, userId, organizationId: provision.organizationId };
}

export type { PlatformOwnerInviteRow, PlatformOwnerInviteStatus };
export { listPlatformOwnerInvites } from "@/lib/admin/platform-owner-invite-row";
