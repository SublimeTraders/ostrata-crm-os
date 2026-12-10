"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { getAppLocale } from "@/lib/i18n/locale";
import { sendWorkspaceMemberInviteEmail } from "@/lib/notifications/member-invite-email";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";
import { buildMemberInviteUrl } from "@/lib/workspace/build-invite-url";
import {
  createWorkspaceMemberInvite,
  regenerateWorkspaceMemberInvite,
  deleteWorkspaceMemberInvite,
} from "@/lib/workspace/member-invites";
import { roleForPermissionProfile } from "@/lib/workspace/permission-profiles";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import {
  allocateUniqueUsername,
  listAssignablePermissionProfiles,
} from "@/lib/workspace/workspace-users";
import {
  getAuthProvidersFromUser,
  userCanChangePassword,
} from "@/lib/admin/auth-user-providers";
import { isAppLocale } from "@/i18n/config";
import {
  buildMarketingLocaleCookieValue,
  buildUiLocaleCookieValue,
} from "@/lib/i18n/locale-cookie";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { isValidIanaTimezone } from "@/lib/workspace/member-timezone";

const MEMBERS_PATH = "/dashboard/members";

function revalidateMembers() {
  revalidatePath(MEMBERS_PATH);
  revalidatePath(`${MEMBERS_PATH}/new`);
}

export type CreateMemberInviteResult =
  | { ok: true; inviteId: string }
  | {
      ok: false;
      error:
        | "service_role_unconfigured"
        | "invalid_email"
        | "invalid_profile"
        | "duplicate"
        | "other_workspace"
        | "unknown";
    };

export async function createMemberInviteAction(input: {
  email: string;
  permissionProfileId: string;
  assignSeat?: boolean;
}): Promise<CreateMemberInviteResult> {
  const membership = await requireWorkspaceAdmin();
  const serviceResult = tryCreateServiceRoleClient();
  if (!serviceResult.ok) {
    return { ok: false, error: "service_role_unconfigured" };
  }

  const result = await createWorkspaceMemberInvite(serviceResult.client, {
    organizationId: membership.organizationId,
    organizationName: membership.organizationName,
    email: input.email,
    permissionProfileId: input.permissionProfileId,
    invitedByUserId: membership.userId,
    assignSeat: Boolean(input.assignSeat),
  });

  if (!result.ok) {
    return result;
  }

  const origin = await getAuthRedirectOrigin();
  const locale = await getAppLocale();
  const inviteUrl = buildMemberInviteUrl(
    origin ??
      process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") ??
      "http://localhost:3000",
    result.invite.token,
    locale,
  );

  await sendWorkspaceMemberInviteEmail({
    email: result.invite.email,
    workspaceName: membership.organizationName,
    invitedByLabel: result.invite.invitedByLabel,
    permissionProfileName: result.invite.permissionProfileName,
    inviteUrl,
    expiresAt: result.invite.expiresAt,
    locale,
    requestOrigin: origin,
  });

  revalidateMembers();
  return { ok: true, inviteId: result.invite.id };
}

export type UpdateWorkspaceMemberResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "not_found"
        | "invalid_name"
        | "invalid_email"
        | "email_taken"
        | "invalid_password"
        | "invalid_profile"
        | "username_taken"
        | "no_seat"
        | "unknown";
    };

function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function updateWorkspaceMemberAction(input: {
  userId: string;
  firstName: string;
  lastName: string;
  phone?: string;
  email?: string;
  password?: string;
  permissionProfileId: string;
}): Promise<UpdateWorkspaceMemberResult> {
  const membership = await requireWorkspaceAdmin();
  const service = createServiceRoleClient();

  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const phone = input.phone?.trim() || null;
  const email = input.email?.trim().toLowerCase();
  const password = input.password?.trim();

  if (!firstName || !lastName) {
    return { ok: false, error: "invalid_name" };
  }
  if (email && !isValidEmail(email)) {
    return { ok: false, error: "invalid_email" };
  }
  if (password && password.length < 8) {
    return { ok: false, error: "invalid_password" };
  }

  const { data: member, error: memberLookupError } = await service
    .from("organization_members")
    .select("user_id, role, username, organization_id")
    .eq("organization_id", membership.organizationId)
    .eq("user_id", input.userId)
    .maybeSingle();

  if (memberLookupError || !member) {
    return { ok: false, error: "not_found" };
  }

  const profiles = await listAssignablePermissionProfiles(service, membership.organizationId);
  const profile = profiles.find((p) => p.id === input.permissionProfileId);
  if (!profile) {
    return { ok: false, error: "invalid_profile" };
  }

  const { memberHasActiveSeat } = await import("@/lib/workspace/seats");
  const {
    SYSTEM_PERMISSION_PROFILE_IDS,
    SYSTEM_PERMISSION_PROFILE_API_NAMES,
  } = await import("@/lib/workspace/permission-profiles");
  const hasSeat = await memberHasActiveSeat(
    service,
    membership.organizationId,
    input.userId,
  );

  // Non-guest profiles require an active seat.
  if (
    !hasSeat &&
    profile.apiName !== SYSTEM_PERMISSION_PROFILE_API_NAMES.GUEST &&
    profile.id !== SYSTEM_PERMISSION_PROFILE_IDS.GUEST
  ) {
    return { ok: false, error: "no_seat" };
  }

  const role = hasSeat
    ? roleForPermissionProfile(
        profile.apiName,
        member.role as "owner" | "admin" | "member" | "guest",
      )
    : ("guest" as const);
  const permissionProfileId = hasSeat
    ? profile.id
    : SYSTEM_PERMISSION_PROFILE_IDS.GUEST;

  const username = await allocateUniqueUsername(
    service,
    firstName,
    lastName,
    membership.organizationName,
    input.userId,
  );
  if (!username) {
    return { ok: false, error: "username_taken" };
  }

  const { error: updateError } = await service
    .from("organization_members")
    .update({
      first_name: firstName,
      last_name: lastName,
      phone,
      username,
      permission_profile_id: permissionProfileId,
      role,
    })
    .eq("organization_id", membership.organizationId)
    .eq("user_id", input.userId);

  if (updateError) {
    console.error("[members] update organization_members", updateError);
    return { ok: false, error: "unknown" };
  }

  if (email || password) {
    const authPayload: { email?: string; password?: string } = {};
    if (email) authPayload.email = email;
    if (password) authPayload.password = password;
    const { error: authError } = await service.auth.admin.updateUserById(
      input.userId,
      authPayload,
    );
    if (authError) {
      if (authError.message.toLowerCase().includes("already")) {
        return { ok: false, error: "email_taken" };
      }
      if (authError.message.toLowerCase().includes("email")) {
        return { ok: false, error: "invalid_email" };
      }
      console.error("[members] update auth user", authError);
      return { ok: false, error: "unknown" };
    }
  }

  revalidateMembers();
  revalidatePath(`${MEMBERS_PATH}/user/${input.userId}`);
  return { ok: true };
}

export type UpdatePersonalSettingsResult =
  | { ok: true }
  | {
      ok: false;
      error:
        | "not_found"
        | "invalid_name"
        | "invalid_email"
        | "email_taken"
        | "invalid_password"
        | "invalid_current_password"
        | "missing_current_password"
        | "password_not_allowed"
        | "invalid_timezone"
        | "username_taken"
        | "unknown";
    };

export async function updatePersonalSettingsAction(input: {
  firstName: string;
  lastName: string;
  phone?: string;
  timezone?: string;
  email?: string;
  currentPassword?: string;
  password?: string;
  locale?: string;
}): Promise<UpdatePersonalSettingsResult> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const service = createServiceRoleClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "not_found" };
  }

  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  const phone = input.phone?.trim() || null;
  const email = input.email?.trim().toLowerCase();
  const password = input.password?.trim();
  const currentPassword = input.currentPassword?.trim();
  const authProviders = getAuthProvidersFromUser(user);
  const canChangePassword = userCanChangePassword(authProviders);

  if (!firstName || !lastName) {
    return { ok: false, error: "invalid_name" };
  }
  if (email && !isValidEmail(email)) {
    return { ok: false, error: "invalid_email" };
  }
  if (password) {
    if (!canChangePassword) {
      return { ok: false, error: "password_not_allowed" };
    }
    if (!currentPassword) {
      return { ok: false, error: "missing_current_password" };
    }
    if (password.length < 8) {
      return { ok: false, error: "invalid_password" };
    }
  }

  const timezoneInput = input.timezone?.trim();
  if (timezoneInput && !isValidIanaTimezone(timezoneInput)) {
    return { ok: false, error: "invalid_timezone" };
  }

  const { data: member, error: memberLookupError } = await service
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", membership.organizationId)
    .eq("user_id", membership.userId)
    .maybeSingle();

  if (memberLookupError || !member) {
    return { ok: false, error: "not_found" };
  }

  const username = await allocateUniqueUsername(
    service,
    firstName,
    lastName,
    membership.organizationName,
    membership.userId,
  );
  if (!username) {
    return { ok: false, error: "username_taken" };
  }

  const { error: updateError } = await service
    .from("organization_members")
    .update({
      first_name: firstName,
      last_name: lastName,
      phone,
      username,
      timezone: timezoneInput || null,
    })
    .eq("organization_id", membership.organizationId)
    .eq("user_id", membership.userId);

  if (updateError) {
    console.error("[personal-settings] update organization_members", updateError);
    return { ok: false, error: "unknown" };
  }

  const { error: metadataError } = await supabase.auth.updateUser({
    data: {
      first_name: firstName,
      last_name: lastName,
    },
  });
  if (metadataError) {
    console.error("[personal-settings] update auth metadata", metadataError);
    return { ok: false, error: "unknown" };
  }

  const currentEmail = user.email?.trim().toLowerCase();
  if (email && currentEmail && email !== currentEmail) {
    const { error: emailError } = await supabase.auth.updateUser({ email });
    if (emailError) {
      if (emailError.message.toLowerCase().includes("already")) {
        return { ok: false, error: "email_taken" };
      }
      if (emailError.message.toLowerCase().includes("email")) {
        return { ok: false, error: "invalid_email" };
      }
      console.error("[personal-settings] update auth email", emailError);
      return { ok: false, error: "unknown" };
    }
  }

  if (password) {
    const loginEmail = user.email?.trim();
    if (!loginEmail) {
      return { ok: false, error: "unknown" };
    }

    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: currentPassword!,
    });
    if (verifyError) {
      return { ok: false, error: "invalid_current_password" };
    }

    const { error: passwordError } = await supabase.auth.updateUser({ password });
    if (passwordError) {
      console.error("[personal-settings] update auth password", passwordError);
      return { ok: false, error: "unknown" };
    }
  }

  if (input.locale && isAppLocale(input.locale)) {
    const cookieStore = await cookies();
    cookieStore.set(buildUiLocaleCookieValue(input.locale));
    cookieStore.set(buildMarketingLocaleCookieValue(input.locale));
  }

  revalidatePath("/");
  revalidatePath("/dashboard/personal/settings");
  revalidatePath("/dashboard/operations");
  return { ok: true };
}

export async function setWorkspaceMemberStatusAction(
  userId: string,
  status: "active" | "inactive",
): Promise<{ ok: true } | { ok: false; error: "self" | "not_found" | "unknown" }> {
  const membership = await requireWorkspaceAdmin();

  if (userId === membership.userId && status === "inactive") {
    return { ok: false, error: "self" };
  }

  const supabase = await createClient();
  const { data: member } = await supabase
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", membership.organizationId)
    .eq("user_id", userId)
    .maybeSingle();

  if (!member) {
    return { ok: false, error: "not_found" };
  }

  const service = createServiceRoleClient();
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
    console.error("[members] set status", error);
    return { ok: false, error: "unknown" };
  }

  revalidateMembers();
  revalidatePath(`${MEMBERS_PATH}/user/${userId}`);
  return { ok: true };
}

export async function deleteMemberInviteAction(
  inviteId: string,
): Promise<{ ok: true } | { ok: false; error: "not_found" | "unknown" }> {
  const membership = await requireWorkspaceAdmin();
  const service = createServiceRoleClient();
  const ok = await deleteWorkspaceMemberInvite(
    service,
    membership.organizationId,
    inviteId,
  );
  if (!ok) {
    return { ok: false, error: "not_found" };
  }
  revalidateMembers();
  revalidatePath(`${MEMBERS_PATH}/invite/${inviteId}`);
  return { ok: true };
}

export async function revokeMemberInviteAction(
  inviteId: string,
): Promise<{ ok: true } | { ok: false; error: "not_found" | "unknown" }> {
  return deleteMemberInviteAction(inviteId);
}

export async function regenerateMemberInviteAction(
  inviteId: string,
): Promise<
  | { ok: true; inviteUrl: string }
  | { ok: false; error: "not_found" | "unknown" }
> {
  const membership = await requireWorkspaceAdmin();
  const service = createServiceRoleClient();
  const invite = await regenerateWorkspaceMemberInvite(
    service,
    membership.organizationId,
    inviteId,
  );
  if (!invite) {
    return { ok: false, error: "not_found" };
  }
  const origin = await getAuthRedirectOrigin();
  const locale = await getAppLocale();
  const inviteUrl = origin ? buildMemberInviteUrl(origin, invite.token, locale) : "";
  revalidateMembers();
  revalidatePath(`${MEMBERS_PATH}/invite/${inviteId}`);
  return { ok: true, inviteUrl };
}


export async function setMemberSeatAction(input: {
  userId: string;
  assign: boolean;
  permissionProfileId?: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const membership = await requireWorkspaceAdmin();
  const serviceResult = tryCreateServiceRoleClient();
  if (!serviceResult.ok) {
    return { ok: false, error: "service_role_unconfigured" };
  }

  const { assignSeat, revokeSeat } = await import("@/lib/workspace/seats");
  const {
    SYSTEM_PERMISSION_PROFILE_IDS,
    SYSTEM_PERMISSION_PROFILE_API_NAMES,
  } = await import("@/lib/workspace/permission-profiles");

  if (!input.assign) {
    const result = await revokeSeat(
      serviceResult.client,
      membership.organizationId,
      input.userId,
    );
    if (!result.ok) {
      return { ok: false, error: result.error };
    }
    revalidateMembers();
    return { ok: true };
  }

  const profileId =
    input.permissionProfileId ?? SYSTEM_PERMISSION_PROFILE_IDS.STANDARD_USER;
  let apiName: string = SYSTEM_PERMISSION_PROFILE_API_NAMES.STANDARD_USER;
  if (profileId === SYSTEM_PERMISSION_PROFILE_IDS.WORKSPACE_ADMIN) {
    apiName = SYSTEM_PERMISSION_PROFILE_API_NAMES.WORKSPACE_ADMIN;
  } else {
    const { data: profile } = await serviceResult.client
      .from("permission_profiles")
      .select("api_name")
      .eq("id", profileId)
      .maybeSingle();
    if (profile?.api_name) {
      apiName = profile.api_name;
    }
  }

  const result = await assignSeat(serviceResult.client, {
    organizationId: membership.organizationId,
    userId: input.userId,
    permissionProfileId: profileId,
    permissionProfileApiName: apiName,
  });
  if (!result.ok) {
    if (result.error === "no_seats_available") {
      const { orgUsesFreeSeatPool } = await import(
        "@/lib/billing/plan-entitlements"
      );
      if (
        await orgUsesFreeSeatPool(
          serviceResult.client,
          membership.organizationId,
        )
      ) {
        return { ok: false, error: "needs_pro" };
      }
    }
    return { ok: false, error: result.error };
  }
  revalidateMembers();
  return { ok: true };
}
