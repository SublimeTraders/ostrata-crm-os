import { resolveAuthUserEmails } from "@/lib/admin/auth-users";
import {
  parsePlatformAdminPermissions,
  summarizePlatformAdminPermissions,
  type PlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";
import type { createServiceRoleClient } from "@/lib/supabase/service-role";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

export type PlatformAdminDirectoryRow = {
  userId: string;
  email: string | null;
  permissions: PlatformAdminPermissions;
  permissionsSummary: string;
  status: "active" | "inactive";
  mfaRequired: boolean;
  invitedByUserId: string | null;
  invitedByEmail: string | null;
  createdAt: string | null;
};

export async function listPlatformAdminDirectory(
  service: ServiceClient,
): Promise<PlatformAdminDirectoryRow[]> {
  const adminRowsResult = await service
    .from("platform_admins")
    .select("user_id, permissions, invited_by, created_at, mfa_required")
    .order("created_at", { ascending: true });

  if (adminRowsResult.error) {
    throw adminRowsResult.error;
  }

  const adminRows = adminRowsResult.data ?? [];
  if (adminRows.length === 0) {
    return [];
  }

  const adminUserIds = adminRows.map((row) => row.user_id);
  const invitedByIds = adminRows
    .map((row) => row.invited_by as string | null)
    .filter((id): id is string => Boolean(id));

  const [emailByUserId, profilesResult] = await Promise.all([
    resolveAuthUserEmails(service, [...adminUserIds, ...invitedByIds]),
    service.from("profiles").select("user_id, status").in("user_id", adminUserIds),
  ]);

  if (profilesResult.error) {
    throw profilesResult.error;
  }

  const statusByUserId = new Map(
    (profilesResult.data ?? []).map((profile) => [profile.user_id, profile.status as string]),
  );

  return adminRows.map((row) => {
    const permissions = parsePlatformAdminPermissions(row.permissions);
    const profileStatus = statusByUserId.get(row.user_id);
    const invitedByUserId = (row.invited_by as string | null) ?? null;

    return {
      userId: row.user_id,
      email: emailByUserId.get(row.user_id) ?? null,
      permissions,
      permissionsSummary: summarizePlatformAdminPermissions(permissions),
      status: profileStatus === "inactive" ? "inactive" : "active",
      mfaRequired: row.mfa_required === true,
      invitedByUserId,
      invitedByEmail: invitedByUserId ? emailByUserId.get(invitedByUserId) ?? null : null,
      createdAt: (row.created_at as string | null) ?? null,
    };
  });
}
