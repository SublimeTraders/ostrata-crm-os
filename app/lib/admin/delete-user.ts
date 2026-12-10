import type { createServiceRoleClient } from "@/lib/supabase/service-role";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

const WORKSPACE_ADMIN_ROLES = ["owner", "admin"] as const;

export type WorkspaceAdminMembership = {
  organizationId: string;
  organizationName: string;
  role: (typeof WORKSPACE_ADMIN_ROLES)[number];
};

export async function getWorkspaceAdminMemberships(
  service: ServiceClient,
  userId: string,
): Promise<WorkspaceAdminMembership[]> {
  const { data, error } = await service
    .from("organization_members")
    .select("organization_id, role, organizations(name)")
    .eq("user_id", userId)
    .in("role", [...WORKSPACE_ADMIN_ROLES]);

  if (error) {
    throw error;
  }

  return (data ?? []).flatMap((row) => {
    const org = row.organizations as { name: string } | { name: string }[] | null;
    const name = Array.isArray(org) ? org[0]?.name : org?.name;
    if (!name || !WORKSPACE_ADMIN_ROLES.includes(row.role as (typeof WORKSPACE_ADMIN_ROLES)[number])) {
      return [];
    }
    return [
      {
        organizationId: row.organization_id,
        organizationName: name,
        role: row.role as (typeof WORKSPACE_ADMIN_ROLES)[number],
      },
    ];
  });
}

/** Removes a workspace and dependent tenant data (service role). */
export async function deleteOrganizationCascade(
  service: ServiceClient,
  organizationId: string,
): Promise<void> {
  const orgScopedDeletes = [
    { table: "object_links" as const, column: "org_id" as const },
    { table: "custom_records" as const, column: "org_id" as const },
    { table: "custom_object_schemas" as const, column: "org_id" as const },
    { table: "user_activity" as const, column: "organization_id" as const },
    { table: "workspace_activity_logs" as const, column: "organization_id" as const },
    { table: "workspace_mcp_interaction_logs" as const, column: "organization_id" as const },
    { table: "workspace_member_invites" as const, column: "organization_id" as const },
    { table: "organization_members" as const, column: "organization_id" as const },
  ];

  for (const { table, column } of orgScopedDeletes) {
    const { error } = await service.from(table).delete().eq(column, organizationId);
    if (error) {
      throw error;
    }
  }

  const { error: orgError } = await service
    .from("organizations")
    .delete()
    .eq("id", organizationId);
  if (orgError) {
    throw orgError;
  }
}

/** Clears invite + audit FKs that block auth.users delete (SECURITY DEFINER RPC). */
async function clearUserReferences(service: ServiceClient, userId: string): Promise<void> {
  const { error } = await service.rpc("platform_delete_user_auth_blockers", {
    p_user_id: userId,
  });
  if (error) {
    throw error;
  }
}

function isAuthUserMissingError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const record = error as { status?: number; code?: string; message?: string };
  if (record.status === 404 || record.code === "user_not_found") {
    return true;
  }
  const message = record.message?.toLowerCase() ?? "";
  return message.includes("user not found") || message.includes("not found");
}

/** Deletes auth user and remaining rows; orgs must already be removed if requested. */
export async function deleteAuthUserAndRows(
  service: ServiceClient,
  userId: string,
): Promise<void> {
  await clearUserReferences(service, userId);

  const { error: membersError } = await service
    .from("organization_members")
    .delete()
    .eq("user_id", userId);
  if (membersError) {
    throw membersError;
  }

  const { error: activityError } = await service
    .from("user_activity")
    .delete()
    .eq("user_id", userId);
  if (activityError) {
    throw activityError;
  }

  const { error: profilesError } = await service.from("profiles").delete().eq("user_id", userId);
  if (profilesError) {
    throw profilesError;
  }

  const { error: platformAdminError } = await service
    .from("platform_admins")
    .delete()
    .eq("user_id", userId);
  if (platformAdminError) {
    throw platformAdminError;
  }

  const { error: authError } = await service.auth.admin.deleteUser(userId);
  if (authError && !isAuthUserMissingError(authError)) {
    throw authError;
  }
}
