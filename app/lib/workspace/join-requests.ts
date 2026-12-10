import { findAuthUserByEmail } from "@/lib/admin/auth-users";
import type { createServiceRoleClient } from "@/lib/supabase/service-role";
import {
  findOrganizationByWorkspaceSlug,
  isValidWorkspaceSlug,
  normalizeWorkspaceSlugInput,
} from "@/lib/workspace/workspace-slug";
import { resolveMembershipSeatOnJoin } from "@/lib/workspace/seats";
import {
  allocateUniqueUsername,
  listAssignablePermissionProfiles,
} from "@/lib/workspace/workspace-users";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

export type JoinRequestStatus = "pending" | "approved" | "rejected";

export type UserJoinRequestView = {
  id: string;
  status: JoinRequestStatus;
  message: string | null;
  createdAt: string;
  organizationId: string;
  organizationName: string;
  workspaceSlug: string;
};

export type PendingJoinRequestRow = {
  id: string;
  userId: string;
  email: string | null;
  displayName: string;
  message: string | null;
  createdAt: string;
};

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const MAX_MESSAGE_LENGTH = 500;

function displayNameFromAuthMetadata(
  metadata: Record<string, unknown> | undefined,
  email: string | null,
): string {
  const first = typeof metadata?.first_name === "string" ? metadata.first_name.trim() : "";
  const last = typeof metadata?.last_name === "string" ? metadata.last_name.trim() : "";
  const full = [first, last].filter(Boolean).join(" ").trim();
  if (full) {
    return full;
  }
  return email ?? "User";
}

export async function getUserJoinRequestView(
  service: ServiceClient,
  userId: string,
): Promise<UserJoinRequestView | null> {
  const { data, error } = await service
    .from("workspace_join_requests")
    .select(
      `
      id,
      status,
      message,
      created_at,
      organization_id,
      organizations ( name, workspace_slug )
    `,
    )
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const org = data.organizations;
  const orgRow = Array.isArray(org) ? org[0] : org;
  if (!orgRow || typeof orgRow !== "object") {
    return null;
  }

  const name = "name" in orgRow && typeof orgRow.name === "string" ? orgRow.name : "Workspace";
  const slug =
    "workspace_slug" in orgRow && typeof orgRow.workspace_slug === "string"
      ? orgRow.workspace_slug
      : "";

  return {
    id: data.id,
    status: data.status as JoinRequestStatus,
    message: data.message,
    createdAt: data.created_at,
    organizationId: data.organization_id,
    organizationName: name,
    workspaceSlug: slug,
  };
}

export async function countUserJoinRequestsInLastDay(
  service: ServiceClient,
  userId: string,
): Promise<number> {
  const since = new Date(Date.now() - ONE_DAY_MS).toISOString();
  const { count, error } = await service
    .from("workspace_join_requests")
    .select("id", { count: "exact", head: true })
    .eq("user_id", userId)
    .gte("created_at", since);

  if (error) {
    console.error("[join-requests] daily count", error);
    return 0;
  }

  return count ?? 0;
}

export async function createWorkspaceJoinRequest(
  service: ServiceClient,
  input: {
    userId: string;
    userEmail: string | null;
    workspaceSlug: string;
    message?: string | null;
    locale?: string | null;
  },
): Promise<
  | { ok: true; requestId: string; organizationId: string; organizationName: string }
  | {
      ok: false;
      error:
        | "invalid_slug"
        | "org_not_found"
        | "already_member"
        | "pending_exists"
        | "daily_limit"
        | "message_too_long";
    }
> {
  const slug = normalizeWorkspaceSlugInput(input.workspaceSlug);
  if (!isValidWorkspaceSlug(slug)) {
    return { ok: false, error: "invalid_slug" };
  }

  const message = input.message?.trim() ?? "";
  if (message.length > MAX_MESSAGE_LENGTH) {
    return { ok: false, error: "message_too_long" };
  }

  const org = await findOrganizationByWorkspaceSlug(service, slug);
  if (!org) {
    return { ok: false, error: "org_not_found" };
  }

  const { data: membership } = await service
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", input.userId)
    .maybeSingle();

  if (membership) {
    return { ok: false, error: "already_member" };
  }

  const { data: pending } = await service
    .from("workspace_join_requests")
    .select("id")
    .eq("user_id", input.userId)
    .eq("status", "pending")
    .maybeSingle();

  if (pending) {
    return { ok: false, error: "pending_exists" };
  }

  const dailyCount = await countUserJoinRequestsInLastDay(service, input.userId);
  if (dailyCount >= 1) {
    return { ok: false, error: "daily_limit" };
  }

  const now = new Date().toISOString();
  const { data: row, error } = await service
    .from("workspace_join_requests")
    .insert({
      organization_id: org.id,
      user_id: input.userId,
      message: message || null,
      status: "pending",
      locale: input.locale === "fr" ? "fr" : "en",
      created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error || !row) {
    console.error("[join-requests] insert", error);
    return { ok: false, error: "org_not_found" };
  }

  return {
    ok: true,
    requestId: row.id,
    organizationId: org.id,
    organizationName: org.name,
  };
}

export async function listPendingJoinRequestsForOrg(
  service: ServiceClient,
  organizationId: string,
): Promise<PendingJoinRequestRow[]> {
  const { data, error } = await service
    .from("workspace_join_requests")
    .select("id, user_id, message, created_at")
    .eq("organization_id", organizationId)
    .eq("status", "pending")
    .order("created_at", { ascending: true });

  if (error || !data?.length) {
    return [];
  }

  const rows: PendingJoinRequestRow[] = [];
  for (const item of data) {
    const authUser = await service.auth.admin.getUserById(item.user_id);
    const user = authUser.data.user;
    const email = user?.email ?? null;
    rows.push({
      id: item.id,
      userId: item.user_id,
      email,
      displayName: displayNameFromAuthMetadata(user?.user_metadata, email),
      message: item.message,
      createdAt: item.created_at,
    });
  }

  return rows;
}

export async function countPendingJoinRequestsForOrg(
  service: ServiceClient,
  organizationId: string,
): Promise<number> {
  const { count, error } = await service
    .from("workspace_join_requests")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("status", "pending");

  if (error) {
    return 0;
  }

  return count ?? 0;
}

export async function listWorkspaceAdminEmails(
  service: ServiceClient,
  organizationId: string,
): Promise<string[]> {
  const { data: admins } = await service
    .from("organization_members")
    .select("user_id")
    .eq("organization_id", organizationId)
    .in("role", ["owner", "admin"]);

  if (!admins?.length) {
    return [];
  }

  const emails: string[] = [];
  for (const row of admins) {
    const { data } = await service.auth.admin.getUserById(row.user_id);
    const email = data.user?.email?.trim().toLowerCase();
    if (email) {
      emails.push(email);
    }
  }

  return [...new Set(emails)];
}

export async function approveWorkspaceJoinRequest(
  service: ServiceClient,
  input: {
    requestId: string;
    organizationId: string;
    reviewedByUserId: string;
    permissionProfileId: string;
    assignSeat?: boolean;
  },
): Promise<
  | { ok: true; userId: string; email: string | null; locale: "en" | "fr" }
  | {
      ok: false;
      error:
        | "not_found"
        | "not_pending"
        | "invalid_profile"
        | "already_member"
        | "username_taken"
        | "unknown";
    }
> {
  const { data: request, error } = await service
    .from("workspace_join_requests")
    .select("id, user_id, status, organization_id, locale")
    .eq("id", input.requestId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();

  if (error || !request) {
    return { ok: false, error: "not_found" };
  }

  if (request.status !== "pending") {
    return { ok: false, error: "not_pending" };
  }

  const profiles = await listAssignablePermissionProfiles(service, input.organizationId);
  const profile = profiles.find((p) => p.id === input.permissionProfileId);
  if (!profile) {
    return { ok: false, error: "invalid_profile" };
  }

  const assignSeat = Boolean(input.assignSeat);

  const { data: memberships } = await service
    .from("organization_members")
    .select("organization_id, role")
    .eq("user_id", request.user_id);

  const sameOrgMember = (memberships ?? []).find(
    (row) => row.organization_id === input.organizationId,
  );

  if (!sameOrgMember && (memberships?.length ?? 0) > 0) {
    return { ok: false, error: "already_member" };
  }

  if (sameOrgMember) {
    const seatResolution = await resolveMembershipSeatOnJoin(service, {
      organizationId: input.organizationId,
      userId: request.user_id,
      assignSeat,
      permissionProfileId: input.permissionProfileId,
      permissionProfileApiName: profile.apiName,
    });
    // If already has a seat and assignSeat false, still demote? Spec: approval with assign_seat flag.
    // Resume: apply seat resolution roles.
    const { error: memberSyncError } = await service
      .from("organization_members")
      .update({
        role: seatResolution.role,
        permission_profile_id: seatResolution.permissionProfileId,
      })
      .eq("user_id", request.user_id)
      .eq("organization_id", input.organizationId);
    if (memberSyncError) {
      console.error("[join-requests] resume member sync", memberSyncError);
      return { ok: false, error: "unknown" };
    }

    const authUserExisting = await service.auth.admin.getUserById(request.user_id);
    const finalized = await finalizeApprovedJoinRequest(service, {
      requestId: request.id,
      userId: request.user_id,
      permissionProfileId: seatResolution.permissionProfileId,
      reviewedByUserId: input.reviewedByUserId,
      assignSeat,
    });
    if (!finalized.ok) {
      return { ok: false, error: "unknown" };
    }
    return {
      ok: true,
      userId: request.user_id,
      email: authUserExisting.data.user?.email ?? null,
      locale: request.locale === "fr" ? "fr" : "en",
    };
  }

  const authUser = await service.auth.admin.getUserById(request.user_id);
  const user = authUser.data.user;
  if (!user) {
    return { ok: false, error: "unknown" };
  }

  const { data: org } = await service
    .from("organizations")
    .select("name")
    .eq("id", input.organizationId)
    .maybeSingle();

  const organizationName = org?.name ?? "Workspace";
  const metadata = user.user_metadata ?? {};
  const firstName =
    typeof metadata.first_name === "string" ? metadata.first_name.trim() : "";
  const lastName = typeof metadata.last_name === "string" ? metadata.last_name.trim() : "";

  const username = await allocateUniqueUsername(
    service,
    firstName || "User",
    lastName || "Member",
    organizationName,
  );
  if (!username) {
    return { ok: false, error: "username_taken" };
  }

  const seatResolution = await resolveMembershipSeatOnJoin(service, {
    organizationId: input.organizationId,
    userId: request.user_id,
    assignSeat,
    permissionProfileId: input.permissionProfileId,
    permissionProfileApiName: profile.apiName,
  });

  const { error: memberError } = await service.from("organization_members").insert({
    user_id: request.user_id,
    organization_id: input.organizationId,
    role: seatResolution.role,
    first_name: firstName || null,
    last_name: lastName || null,
    username,
    permission_profile_id: seatResolution.permissionProfileId,
  });

  if (memberError) {
    console.error("[join-requests] insert member", memberError);
    return { ok: false, error: "unknown" };
  }

  const finalized = await finalizeApprovedJoinRequest(service, {
    requestId: request.id,
    userId: request.user_id,
    permissionProfileId: seatResolution.permissionProfileId,
    reviewedByUserId: input.reviewedByUserId,
    assignSeat,
  });
  if (!finalized.ok) {
    return { ok: false, error: "unknown" };
  }

  return {
    ok: true,
    userId: request.user_id,
    email: user.email ?? null,
    locale: request.locale === "fr" ? "fr" : "en",
  };
}

/** Activates the profile and marks the join request approved, checking both writes. */
async function finalizeApprovedJoinRequest(
  service: ServiceClient,
  input: {
    requestId: string;
    userId: string;
    permissionProfileId: string;
    reviewedByUserId: string;
    assignSeat?: boolean;
  },
): Promise<{ ok: boolean }> {
  const now = new Date().toISOString();

  const { error: profileError } = await service.from("profiles").upsert(
    { user_id: input.userId, status: "active", updated_at: now },
    { onConflict: "user_id" },
  );
  if (profileError) {
    console.error("[join-requests] approve profile upsert", profileError);
    return { ok: false };
  }

  const { error: requestError } = await service
    .from("workspace_join_requests")
    .update({
      status: "approved",
      permission_profile_id: input.permissionProfileId,
      reviewed_by: input.reviewedByUserId,
      reviewed_at: now,
      updated_at: now,
      assign_seat: Boolean(input.assignSeat),
    })
    .eq("id", input.requestId);
  if (requestError) {
    console.error("[join-requests] approve request update", requestError);
    return { ok: false };
  }

  return { ok: true };
}

export async function rejectWorkspaceJoinRequest(
  service: ServiceClient,
  input: {
    requestId: string;
    organizationId: string;
    reviewedByUserId: string;
  },
): Promise<
  | { ok: true; email: string | null; locale: "en" | "fr" }
  | { ok: false; error: "not_found" | "not_pending" | "unknown" }
> {
  const { data: request, error } = await service
    .from("workspace_join_requests")
    .select("id, user_id, status, locale")
    .eq("id", input.requestId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();

  if (error || !request) {
    return { ok: false, error: "not_found" };
  }

  if (request.status !== "pending") {
    return { ok: false, error: "not_pending" };
  }

  const authUser = await service.auth.admin.getUserById(request.user_id);
  const email = authUser.data.user?.email ?? null;

  const now = new Date().toISOString();
  const { error: updateError } = await service
    .from("workspace_join_requests")
    .update({
      status: "rejected",
      reviewed_by: input.reviewedByUserId,
      reviewed_at: now,
      updated_at: now,
    })
    .eq("id", request.id);

  if (updateError) {
    console.error("[join-requests] reject", updateError);
    return { ok: false, error: "unknown" };
  }

  return {
    ok: true,
    email,
    locale: request.locale === "fr" ? "fr" : "en",
  };
}

/** Ensures requester is not in another workspace (for email-based checks). */
export async function assertUserCanRequestJoin(
  service: ServiceClient,
  userId: string,
  email: string | null,
): Promise<{ ok: true } | { ok: false; reason: "already_member" }> {
  const { data: membership } = await service
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (membership) {
    return { ok: false, reason: "already_member" };
  }

  if (email) {
    const authUser = await findAuthUserByEmail(service, email);
    if (authUser && authUser.id !== userId) {
      const { data: otherMembership } = await service
        .from("organization_members")
        .select("organization_id")
        .eq("user_id", authUser.id)
        .maybeSingle();
      if (otherMembership) {
        return { ok: false, reason: "already_member" };
      }
    }
  }

  return { ok: true };
}
