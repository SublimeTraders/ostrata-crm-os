import { findAuthUserByEmail, listAllAuthUsers } from "@/lib/admin/auth-users";
import {
  emailsMatchForInvite,
  resolveAuthUserEmail,
} from "@/lib/auth/resolve-auth-user-email";
import { buildMemberInviteUrl } from "@/lib/workspace/build-invite-url";
import type { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  generateMemberInviteToken,
  isMemberInviteExpired,
  memberInviteExpiresAt,
} from "@/lib/workspace/member-invite-token";
import type { PermissionProfileRow } from "@/lib/workspace/permission-profiles";
import { resolveMembershipSeatOnJoin } from "@/lib/workspace/seats";
import {
  allocateUniqueUsername,
  listAssignablePermissionProfiles,
} from "@/lib/workspace/workspace-users";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

export type MemberInviteStatus = "pending" | "accepted" | "revoked" | "expired";

export type WorkspaceMemberInviteRow = {
  id: string;
  organizationId: string;
  email: string;
  permissionProfileId: string;
  permissionProfileName: string;
  invitedByUserId: string;
  invitedByLabel: string;
  token: string;
  status: MemberInviteStatus;
  effectiveStatus: MemberInviteStatus;
  expiresAt: string;
  createdAt: string;
  assignSeat: boolean;
};

export type WorkspaceMemberInviteDetail = WorkspaceMemberInviteRow & {
  organizationName: string;
  availableProfiles: PermissionProfileRow[];
};

function effectiveInviteStatus(
  status: MemberInviteStatus,
  expiresAt: string,
): MemberInviteStatus {
  if (status === "pending" && isMemberInviteExpired(expiresAt)) {
    return "expired";
  }
  return status;
}

async function resolveInviterLabel(
  service: ServiceClient,
  userId: string,
): Promise<string> {
  const { data: member } = await service
    .from("organization_members")
    .select("first_name, last_name")
    .eq("user_id", userId)
    .limit(1)
    .maybeSingle();

  const full = [member?.first_name, member?.last_name].filter(Boolean).join(" ").trim();
  if (full) {
    return full;
  }

  const authUser = (await listAllAuthUsers(service)).find((u) => u.id === userId);
  return authUser?.email ?? "A workspace admin";
}

function parseInviteRow(
  row: {
    id: string;
    organization_id: string;
    email: string;
    permission_profile_id: string;
    invited_by: string;
    token: string;
    status: MemberInviteStatus;
    expires_at: string;
    created_at: string;
    assign_seat?: boolean | null;
    permission_profiles?: { name: string } | { name: string }[] | null;
  },
  invitedByLabel: string,
): WorkspaceMemberInviteRow {
  const profileJoin = row.permission_profiles;
  const profileName = Array.isArray(profileJoin)
    ? (profileJoin[0]?.name ?? "—")
    : (profileJoin?.name ?? "—");

  const status = row.status as MemberInviteStatus;
  return {
    id: row.id,
    organizationId: row.organization_id,
    email: row.email,
    permissionProfileId: row.permission_profile_id,
    permissionProfileName: profileName,
    invitedByUserId: row.invited_by,
    invitedByLabel,
    token: row.token,
    status,
    effectiveStatus: effectiveInviteStatus(status, row.expires_at),
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    assignSeat: Boolean(row.assign_seat),
  };
}

/** Rejects if email already belongs to another workspace (member or pending elsewhere). */
export async function assertEmailCanJoinWorkspace(
  service: ServiceClient,
  email: string,
  organizationId: string,
): Promise<{ ok: true } | { ok: false; reason: "other_workspace" | "already_member" }> {
  const normalized = email.trim().toLowerCase();
  const authUser = await findAuthUserByEmail(service, normalized);
  if (authUser) {
    const { data: membership } = await service
      .from("organization_members")
      .select("organization_id")
      .eq("user_id", authUser.id)
      .maybeSingle();

    if (membership?.organization_id === organizationId) {
      return { ok: false, reason: "already_member" };
    }
    if (membership) {
      return { ok: false, reason: "other_workspace" };
    }
  }

  const { data: pendingElsewhere } = await service
    .from("workspace_member_invites")
    .select("organization_id")
    .eq("email", normalized)
    .eq("status", "pending")
    .neq("organization_id", organizationId)
    .maybeSingle();

  if (pendingElsewhere) {
    return { ok: false, reason: "other_workspace" };
  }

  return { ok: true };
}

export async function createWorkspaceMemberInvite(
  service: ServiceClient,
  input: {
    organizationId: string;
    organizationName: string;
    email: string;
    permissionProfileId: string;
    invitedByUserId: string;
    assignSeat?: boolean;
  },
): Promise<
  | { ok: true; invite: WorkspaceMemberInviteRow }
  | {
      ok: false;
      error: "invalid_email" | "invalid_profile" | "duplicate" | "other_workspace" | "unknown";
    }
> {
  const normalized = input.email.trim().toLowerCase();
  if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
    return { ok: false, error: "invalid_email" };
  }

  const profiles = await listAssignablePermissionProfiles(service, input.organizationId);
  if (!profiles.some((p) => p.id === input.permissionProfileId)) {
    return { ok: false, error: "invalid_profile" };
  }

  const emailCheck = await assertEmailCanJoinWorkspace(service, normalized, input.organizationId);
  if (!emailCheck.ok) {
    if (emailCheck.reason === "already_member") {
      return { ok: false, error: "duplicate" };
    }
    return { ok: false, error: "other_workspace" };
  }

  const { data: existingPending } = await service
    .from("workspace_member_invites")
    .select("id")
    .eq("organization_id", input.organizationId)
    .eq("email", normalized)
    .eq("status", "pending")
    .maybeSingle();

  if (existingPending) {
    return { ok: false, error: "duplicate" };
  }

  const token = generateMemberInviteToken();
  const now = new Date().toISOString();
  const { data, error } = await service
    .from("workspace_member_invites")
    .insert({
      organization_id: input.organizationId,
      email: normalized,
      permission_profile_id: input.permissionProfileId,
      invited_by: input.invitedByUserId,
      token,
      status: "pending",
      expires_at: memberInviteExpiresAt(),
      updated_at: now,
      assign_seat: Boolean(input.assignSeat),
    })
    .select(
      "id, organization_id, email, permission_profile_id, invited_by, token, status, expires_at, created_at, assign_seat, permission_profiles ( name )",
    )
    .single();

  if (error || !data) {
    console.error("[member-invites] create", error);
    return { ok: false, error: "unknown" };
  }

  const invitedByLabel = await resolveInviterLabel(service, input.invitedByUserId);
  return { ok: true, invite: parseInviteRow(data, invitedByLabel) };
}

export async function getWorkspaceMemberInviteById(
  service: ServiceClient,
  organizationId: string,
  inviteId: string,
): Promise<WorkspaceMemberInviteDetail | null> {
  const { data, error } = await service
    .from("workspace_member_invites")
    .select(
      "id, organization_id, email, permission_profile_id, invited_by, token, status, expires_at, created_at, assign_seat, permission_profiles ( name ), organizations ( name )",
    )
    .eq("id", inviteId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const org = data.organizations as { name: string } | { name: string }[] | null;
  const organizationName = Array.isArray(org) ? (org[0]?.name ?? "Workspace") : (org?.name ?? "Workspace");
  const invitedByLabel = await resolveInviterLabel(service, data.invited_by);
  const availableProfiles = await listAssignablePermissionProfiles(service, organizationId);

  return {
    ...parseInviteRow(data, invitedByLabel),
    organizationName,
    availableProfiles,
  };
}

export async function getWorkspaceMemberInviteByToken(
  service: ServiceClient,
  token: string,
): Promise<
  | (WorkspaceMemberInviteRow & { organizationName: string; permissionProfileApiName: string })
  | null
> {
  const { data, error } = await service
    .from("workspace_member_invites")
    .select(
      "id, organization_id, email, permission_profile_id, invited_by, token, status, expires_at, created_at, assign_seat, permission_profiles ( name, api_name ), organizations ( name )",
    )
    .eq("token", token)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const org = data.organizations as { name: string } | { name: string }[] | null;
  const organizationName = Array.isArray(org) ? (org[0]?.name ?? "Workspace") : (org?.name ?? "Workspace");
  const profileJoin = data.permission_profiles as
    | { name: string; api_name: string }
    | { name: string; api_name: string }[]
    | null;
  const profileMeta = Array.isArray(profileJoin) ? profileJoin[0] : profileJoin;
  const invitedByLabel = await resolveInviterLabel(service, data.invited_by);

  return {
    ...parseInviteRow(data, invitedByLabel),
    organizationName,
    permissionProfileApiName: profileMeta?.api_name ?? "",
  };
}

export async function listPendingInvitesForOrg(
  service: ServiceClient,
  organizationId: string,
): Promise<WorkspaceMemberInviteRow[]> {
  const { data, error } = await service
    .from("workspace_member_invites")
    .select(
      "id, organization_id, email, permission_profile_id, invited_by, token, status, expires_at, created_at, assign_seat, permission_profiles ( name )",
    )
    .eq("organization_id", organizationId)
    .in("status", ["pending", "expired"])
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  const rows = data ?? [];
  const inviterIds = [...new Set(rows.map((r) => r.invited_by))];
  const labelById = new Map<string, string>();
  await Promise.all(
    inviterIds.map(async (id) => {
      labelById.set(id, await resolveInviterLabel(service, id));
    }),
  );

  return rows.map((row) => parseInviteRow(row, labelById.get(row.invited_by) ?? "Admin"));
}

/** Removes a pending invite so it no longer appears in the members list. */
export async function deleteWorkspaceMemberInvite(
  service: ServiceClient,
  organizationId: string,
  inviteId: string,
): Promise<boolean> {
  const { error } = await service
    .from("workspace_member_invites")
    .delete()
    .eq("id", inviteId)
    .eq("organization_id", organizationId)
    .eq("status", "pending");

  return !error;
}

export async function regenerateWorkspaceMemberInvite(
  service: ServiceClient,
  organizationId: string,
  inviteId: string,
): Promise<WorkspaceMemberInviteRow | null> {
  const token = generateMemberInviteToken();
  const { data, error } = await service
    .from("workspace_member_invites")
    .update({
      token,
      status: "pending",
      expires_at: memberInviteExpiresAt(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", inviteId)
    .eq("organization_id", organizationId)
    .in("status", ["pending", "revoked", "expired"])
    .select(
      "id, organization_id, email, permission_profile_id, invited_by, token, status, expires_at, created_at, assign_seat, permission_profiles ( name )",
    )
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const invitedByLabel = await resolveInviterLabel(service, data.invited_by);
  return parseInviteRow(data, invitedByLabel);
}

export async function acceptWorkspaceMemberInvite(
  service: ServiceClient,
  input: {
    token: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    password: string;
    organizationName: string;
  },
): Promise<
  | { ok: true; userId: string }
  | {
      ok: false;
      error:
        | "invalid_invite"
        | "expired"
        | "revoked"
        | "wrong_password"
        | "other_workspace"
        | "username_taken"
        | "unknown";
    }
> {
  const invite = await getWorkspaceMemberInviteByToken(service, input.token);
  if (!invite) {
    return { ok: false, error: "invalid_invite" };
  }

  if (invite.effectiveStatus === "expired") {
    await service
      .from("workspace_member_invites")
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

  const emailCheck = await assertEmailCanJoinWorkspace(
    service,
    invite.email,
    invite.organizationId,
  );
  if (!emailCheck.ok && emailCheck.reason === "other_workspace") {
    return { ok: false, error: "other_workspace" };
  }

  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!firstName || !lastName) {
    return { ok: false, error: "unknown" };
  }

  const username = await allocateUniqueUsername(
    service,
    firstName,
    lastName,
    input.organizationName,
  );
  if (!username) {
    return { ok: false, error: "username_taken" };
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
    } else {
      const { data: signUpData, error: signUpError } = await service.auth.admin.createUser({
        email: invite.email,
        password: input.password,
        email_confirm: true,
      });
      if (signUpError || !signUpData.user) {
        console.error("[member-invites] createUser", signUpError);
        return { ok: false, error: "unknown" };
      }
      userId = signUpData.user.id;
    }
  }

  const seatResolution = await resolveMembershipSeatOnJoin(service, {
    organizationId: invite.organizationId,
    userId,
    assignSeat: invite.assignSeat,
    permissionProfileId: invite.permissionProfileId,
    permissionProfileApiName: invite.permissionProfileApiName,
  });

  const { error: memberError } = await service.from("organization_members").insert({
    user_id: userId,
    organization_id: invite.organizationId,
    role: seatResolution.role,
    first_name: firstName,
    last_name: lastName,
    phone: input.phone,
    username,
    permission_profile_id: seatResolution.permissionProfileId,
  });

  if (memberError) {
    console.error("[member-invites] insert member", memberError);
    return { ok: false, error: "unknown" };
  }

  const now = new Date().toISOString();
  await Promise.all([
    service.from("profiles").upsert(
      { user_id: userId, status: "active", updated_at: now },
      { onConflict: "user_id" },
    ),
    service.from("workspace_member_invites").update({
      status: "accepted",
      accepted_at: now,
      auth_user_id: userId,
      updated_at: now,
    }).eq("id", invite.id),
  ]);

  return { ok: true, userId };
}

export type WorkspaceMemberInviteOAuthAcceptError =
  | "invalid_invite"
  | "expired"
  | "revoked"
  | "email_mismatch"
  | "other_workspace"
  | "username_taken"
  | "unknown";

export async function acceptWorkspaceMemberInviteWithOAuthUser(
  service: ServiceClient,
  input: {
    token: string;
    userId: string;
    firstName: string;
    lastName: string;
  },
): Promise<
  | { ok: true; userId: string; organizationId: string }
  | { ok: false; error: WorkspaceMemberInviteOAuthAcceptError }
> {
  const invite = await getWorkspaceMemberInviteByToken(service, input.token);
  if (!invite) {
    return { ok: false, error: "invalid_invite" };
  }

  if (invite.effectiveStatus === "expired") {
    await service
      .from("workspace_member_invites")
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

  const resolvedEmail = await resolveAuthUserEmail(service, input.userId);
  if (!resolvedEmail || !emailsMatchForInvite(invite.email, resolvedEmail)) {
    return { ok: false, error: "email_mismatch" };
  }

  const emailCheck = await assertEmailCanJoinWorkspace(
    service,
    invite.email,
    invite.organizationId,
  );
  if (!emailCheck.ok && emailCheck.reason === "other_workspace") {
    return { ok: false, error: "other_workspace" };
  }

  const { data: existingMembership } = await service
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", input.userId)
    .maybeSingle();
  if (existingMembership) {
    return { ok: false, error: "other_workspace" };
  }

  const firstName = input.firstName.trim();
  const lastName = input.lastName.trim();
  if (!firstName || !lastName) {
    return { ok: false, error: "unknown" };
  }

  const username = await allocateUniqueUsername(
    service,
    firstName,
    lastName,
    invite.organizationName,
  );
  if (!username) {
    return { ok: false, error: "username_taken" };
  }

  const seatResolution = await resolveMembershipSeatOnJoin(service, {
    organizationId: invite.organizationId,
    userId: input.userId,
    assignSeat: invite.assignSeat,
    permissionProfileId: invite.permissionProfileId,
    permissionProfileApiName: invite.permissionProfileApiName,
  });

  const { error: memberError } = await service.from("organization_members").insert({
    user_id: input.userId,
    organization_id: invite.organizationId,
    role: seatResolution.role,
    first_name: firstName,
    last_name: lastName,
    phone: null,
    username,
    permission_profile_id: seatResolution.permissionProfileId,
  });

  if (memberError) {
    console.error("[member-invites] insert member (oauth)", memberError);
    return { ok: false, error: "unknown" };
  }

  const now = new Date().toISOString();
  await Promise.all([
    service.from("profiles").upsert(
      { user_id: input.userId, status: "active", updated_at: now },
      { onConflict: "user_id" },
    ),
    service.from("workspace_member_invites").update({
      status: "accepted",
      accepted_at: now,
      auth_user_id: input.userId,
      updated_at: now,
    }).eq("id", invite.id),
  ]);

  return { ok: true, userId: input.userId, organizationId: invite.organizationId };
}

export type PlatformPendingInviteSummary = {
  inviteId: string;
  organizationName: string;
  inviteUrl: string;
  effectiveStatus: MemberInviteStatus;
};

/** Batch-load pending workspace invites for platform admin account list. */
export async function listPendingInvitesForEmails(
  service: ServiceClient,
  emails: string[],
  origin: string,
): Promise<Map<string, PlatformPendingInviteSummary[]>> {
  const normalized = [...new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean))];
  const byEmail = new Map<string, PlatformPendingInviteSummary[]>();
  if (!normalized.length) {
    return byEmail;
  }

  const { data, error } = await service
    .from("workspace_member_invites")
    .select("id, email, token, status, expires_at, organizations ( name )")
    .in("email", normalized)
    .eq("status", "pending");

  if (error) {
    throw error;
  }

  for (const row of data ?? []) {
    const email = row.email.toLowerCase();
    const org = row.organizations as { name: string } | { name: string }[] | null;
    const organizationName = Array.isArray(org)
      ? (org[0]?.name ?? "Workspace")
      : (org?.name ?? "Workspace");
    const effectiveStatus = effectiveInviteStatus(
      row.status as MemberInviteStatus,
      row.expires_at,
    );
    const inviteUrl =
      effectiveStatus === "pending"
        ? buildMemberInviteUrl(origin, row.token)
        : "";
    const entry: PlatformPendingInviteSummary = {
      inviteId: row.id,
      organizationName,
      inviteUrl,
      effectiveStatus,
    };
    const existing = byEmail.get(email) ?? [];
    existing.push(entry);
    byEmail.set(email, existing);
  }

  return byEmail;
}

