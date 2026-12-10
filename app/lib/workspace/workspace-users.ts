import type { User } from "@supabase/supabase-js";

import { listAllAuthUsers, resolveAuthUserEmails } from "@/lib/admin/auth-users";
import type { createServiceRoleClient } from "@/lib/supabase/service-role";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";
import {
  parsePermissionProfileRow,
  type PermissionProfileRow,
} from "@/lib/workspace/permission-profiles";
import type { WorkspaceRole } from "@/lib/workspace/membership";
import {
  buildUsername,
  isValidUsername,
  withUsernameSuffix,
} from "@/lib/workspace/username";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

export type WorkspaceUserRow = {
  userId: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  displayName: string;
  username: string | null;
  phone: string | null;
  role: WorkspaceRole;
  permissionProfileId: string;
  permissionProfileName: string;
  status: "active" | "inactive";
  createdAt: string | null;
  lastSignInAt: string | null;
};

export type WorkspaceMemberListRow =
  | {
      kind: "member";
      userId: string;
      email: string | null;
      displayName: string;
      username: string | null;
      permissionProfileName: string;
      accessStatus: "active" | "inactive";
      createdAt: string | null;
      lastSignInAt: string | null;
      role: WorkspaceRole;
      hasSeat: boolean;
    }
  | {
      kind: "invite";
      inviteId: string;
      email: string;
      displayName: string;
      permissionProfileName: string;
      inviteStatus: "pending" | "expired";
      createdAt: string;
      expiresAt: string;
      assignSeat: boolean;
    };

export type WorkspaceUserDetail = WorkspaceUserRow & {
  permissionProfileApiName: string;
  availableProfiles: PermissionProfileRow[];
};

function displayNameFromMember(
  firstName: string | null,
  lastName: string | null,
  username: string | null,
  email: string | null,
): string {
  const full = [firstName, lastName].filter(Boolean).join(" ").trim();
  if (full) {
    return full;
  }
  if (username) {
    return username;
  }
  return email ?? "User";
}

function authUserMap(users: User[]): Map<string, User> {
  return new Map(users.map((u) => [u.id, u]));
}

export async function listAssignablePermissionProfiles(
  service: ServiceClient,
  organizationId: string,
): Promise<PermissionProfileRow[]> {
  const { data, error } = await service
    .from("permission_profiles")
    .select("id, organization_id, api_name, name, description, is_system")
    .or(`organization_id.is.null,organization_id.eq.${organizationId}`)
    .order("is_system", { ascending: false })
    .order("name", { ascending: true });

  if (error) {
    throw error;
  }

  return (data ?? []).map(parsePermissionProfileRow);
}

export async function listWorkspaceUsersForOrg(
  organizationId: string,
): Promise<
  | { ok: true; rows: WorkspaceUserRow[] }
  | { ok: false; error: "service_role_unconfigured" | "load_failed"; message: string }
> {
  const serviceResult = tryCreateServiceRoleClient();
  if (!serviceResult.ok) {
    return { ok: false, error: "service_role_unconfigured", message: serviceResult.message };
  }

  const service = serviceResult.client;

  try {
    const membersResult = await service
      .from("organization_members")
      .select(
        "user_id, role, first_name, last_name, phone, username, permission_profile_id, created_at, permission_profiles ( name )",
      )
      .eq("organization_id", organizationId)
      .order("created_at", { ascending: true })
      .limit(5000);

    if (membersResult.error) {
      return {
        ok: false,
        error: "load_failed",
        message: membersResult.error.message,
      };
    }

    const memberRows = membersResult.data ?? [];
    const memberIds = memberRows.map((row) => row.user_id);

    const [profilesResult, emailByUserId, authUsers] = await Promise.all([
      memberIds.length
        ? service.from("profiles").select("user_id, status").in("user_id", memberIds)
        : Promise.resolve({ data: [] as { user_id: string; status: string }[], error: null }),
      resolveAuthUserEmails(service, memberIds).catch((err) => {
        console.warn(
          "[workspace-users] resolveAuthUserEmails failed",
          err instanceof Error ? err.message : err,
        );
        return new Map<string, string>();
      }),
      listAllAuthUsers(service).catch((err) => {
        console.warn(
          "[workspace-users] listAllAuthUsers failed",
          err instanceof Error ? err.message : err,
        );
        return [] as User[];
      }),
    ]);

    if (profilesResult.error) {
      return {
        ok: false,
        error: "load_failed",
        message: profilesResult.error.message,
      };
    }

    const statusByUser = new Map(
      (profilesResult.data ?? []).map((p) => [p.user_id, p.status as "active" | "inactive"]),
    );
    const authById = authUserMap(authUsers);

    const rows: WorkspaceUserRow[] = memberRows.map((row) => {
      const authUser = authById.get(row.user_id);
      const email = emailByUserId.get(row.user_id) ?? authUser?.email ?? null;
      const profileJoin = row.permission_profiles as { name: string } | { name: string }[] | null;
      const profileName = Array.isArray(profileJoin)
        ? (profileJoin[0]?.name ?? "—")
        : (profileJoin?.name ?? "—");

      return {
        userId: row.user_id,
        email,
        firstName: row.first_name,
        lastName: row.last_name,
        displayName: displayNameFromMember(
          row.first_name,
          row.last_name,
          row.username,
          email,
        ),
        username: row.username,
        phone: row.phone,
        role: row.role as WorkspaceRole,
        permissionProfileId: row.permission_profile_id,
        permissionProfileName: profileName,
        status: statusByUser.get(row.user_id) ?? "active",
        createdAt: row.created_at,
        lastSignInAt: authUser?.last_sign_in_at ?? null,
      };
    });

    return { ok: true, rows };
  } catch (err) {
    return {
      ok: false,
      error: "load_failed",
      message: err instanceof Error ? err.message : "Could not load users.",
    };
  }
}

export async function listWorkspaceMembersForOrg(
  organizationId: string,
): Promise<
  | { ok: true; rows: WorkspaceMemberListRow[] }
  | { ok: false; error: "service_role_unconfigured" | "load_failed"; message: string }
> {
  const usersResult = await listWorkspaceUsersForOrg(organizationId);
  if (!usersResult.ok) {
    return usersResult;
  }

  const serviceResult = tryCreateServiceRoleClient();
  if (!serviceResult.ok) {
    return { ok: false, error: "service_role_unconfigured", message: serviceResult.message };
  }

  try {
    const { listPendingInvitesForOrg } = await import("@/lib/workspace/member-invites");
    const { getWorkspaceSeatSummary } = await import("@/lib/workspace/seats");
    const invites = await listPendingInvitesForOrg(serviceResult.client, organizationId);
    const seatSummary = await getWorkspaceSeatSummary(
      serviceResult.client,
      organizationId,
    );
    const seatedUserIds = new Set(
      seatSummary.seats
        .filter((s) => {
          if (!s.assignedUserId) return false;
          if (s.expiresAt == null) return true;
          return new Date(s.expiresAt).getTime() > Date.now();
        })
        .map((s) => s.assignedUserId as string),
    );

    const memberRows: WorkspaceMemberListRow[] = usersResult.rows.map((u) => ({
      kind: "member",
      userId: u.userId,
      email: u.email,
      displayName: u.displayName,
      username: u.username,
      permissionProfileName: u.permissionProfileName,
      accessStatus: u.status,
      createdAt: u.createdAt,
      lastSignInAt: u.lastSignInAt,
      role: u.role,
      hasSeat: seatedUserIds.has(u.userId),
    }));

    const inviteRows: WorkspaceMemberListRow[] = invites
      .filter((i) => i.effectiveStatus !== "accepted")
      .map((i) => ({
        kind: "invite" as const,
        inviteId: i.id,
        email: i.email,
        displayName: i.email,
        permissionProfileName: i.permissionProfileName,
        inviteStatus: i.effectiveStatus === "pending" ? "pending" : "expired",
        createdAt: i.createdAt,
        expiresAt: i.expiresAt,
        assignSeat: i.assignSeat,
      }));

    const rows = [...memberRows, ...inviteRows].sort((a, b) => {
      const aTime = a.kind === "member" ? (a.createdAt ?? "") : a.createdAt;
      const bTime = b.kind === "member" ? (b.createdAt ?? "") : b.createdAt;
      return aTime.localeCompare(bTime);
    });

    return { ok: true, rows };
  } catch (err) {
    return {
      ok: false,
      error: "load_failed",
      message: err instanceof Error ? err.message : "Could not load members.",
    };
  }
}

export async function getWorkspaceUserDetail(
  organizationId: string,
  userId: string,
): Promise<
  | { ok: true; user: WorkspaceUserDetail }
  | {
      ok: false;
      error: "service_role_unconfigured" | "not_found" | "load_failed";
      message?: string;
    }
> {
  const serviceResult = tryCreateServiceRoleClient();
  if (!serviceResult.ok) {
    return { ok: false, error: "service_role_unconfigured" };
  }

  const service = serviceResult.client;

  try {
    const [memberResult, availableProfiles, authUsers] = await Promise.all([
      service
        .from("organization_members")
        .select(
          "user_id, role, first_name, last_name, phone, username, permission_profile_id, created_at, permission_profiles ( api_name, name )",
        )
        .eq("organization_id", organizationId)
        .eq("user_id", userId)
        .maybeSingle(),
      listAssignablePermissionProfiles(service, organizationId),
      listAllAuthUsers(service),
    ]);

    if (memberResult.error) {
      return { ok: false, error: "load_failed", message: memberResult.error.message };
    }

    if (!memberResult.data) {
      return { ok: false, error: "not_found" };
    }

    const row = memberResult.data;
    const authUser = authUsers.find((u) => u.id === userId);
    const profileJoin = row.permission_profiles as
      | { api_name: string; name: string }
      | { api_name: string; name: string }[]
      | null;
    const profileMeta = Array.isArray(profileJoin) ? profileJoin[0] : profileJoin;

    const { data: accountProfile } = await service
      .from("profiles")
      .select("status")
      .eq("user_id", userId)
      .maybeSingle();

    const base: WorkspaceUserRow = {
      userId: row.user_id,
      email: authUser?.email ?? null,
      firstName: row.first_name,
      lastName: row.last_name,
      displayName: displayNameFromMember(
        row.first_name,
        row.last_name,
        row.username,
        authUser?.email ?? null,
      ),
      username: row.username,
      phone: row.phone,
      role: row.role as WorkspaceRole,
      permissionProfileId: row.permission_profile_id,
      permissionProfileName: profileMeta?.name ?? "—",
      status: (accountProfile?.status as "active" | "inactive") ?? "active",
      createdAt: row.created_at,
      lastSignInAt: authUser?.last_sign_in_at ?? null,
    };

    return {
      ok: true,
      user: {
        ...base,
        permissionProfileApiName: profileMeta?.api_name ?? "",
        availableProfiles,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: "load_failed",
      message: err instanceof Error ? err.message : "Could not load user.",
    };
  }
}

/** Reserves a unique username for the workspace (service role). */
export async function allocateUniqueUsername(
  service: ServiceClient,
  firstName: string,
  lastName: string,
  workspaceName: string,
  excludeUserId?: string,
): Promise<string | null> {
  const base = buildUsername(firstName, lastName, workspaceName);
  if (!base || !isValidUsername(base)) {
    return null;
  }

  let candidate = base;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const { data, error } = await service
      .from("organization_members")
      .select("user_id")
      .eq("username", candidate)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data || (excludeUserId && data.user_id === excludeUserId)) {
      return candidate;
    }

    candidate = withUsernameSuffix(base, attempt + 2);
  }

  return null;
}
