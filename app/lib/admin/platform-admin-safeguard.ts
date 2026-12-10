import {
  hasAllPlatformAdminPermissions,
  parsePlatformAdminPermissions,
  type PlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";
import type { createServiceRoleClient } from "@/lib/supabase/service-role";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

type PlatformAdminSafeguardRow = {
  user_id: string;
  permissions: unknown;
  status: "active" | "inactive";
};

async function loadPlatformAdminSafeguardRows(
  service: ServiceClient,
): Promise<PlatformAdminSafeguardRow[]> {
  const { data, error } = await service
    .from("platform_admins")
    .select("user_id, permissions");

  if (error) {
    throw error;
  }

  const rows = data ?? [];
  if (rows.length === 0) {
    return [];
  }

  const userIds = rows.map((row) => row.user_id);
  const { data: profiles, error: profilesError } = await service
    .from("profiles")
    .select("user_id, status")
    .in("user_id", userIds);

  if (profilesError) {
    throw profilesError;
  }

  const statusByUserId = new Map(
    (profiles ?? []).map((profile) => [profile.user_id, profile.status as string]),
  );

  return rows.map((row) => ({
    user_id: row.user_id,
    permissions: row.permissions,
    status: statusByUserId.get(row.user_id) === "inactive" ? "inactive" : "active",
  }));
}

function isActiveFullPlatformAdminRow(row: PlatformAdminSafeguardRow): boolean {
  if (row.status !== "active") {
    return false;
  }
  return hasAllPlatformAdminPermissions(parsePlatformAdminPermissions(row.permissions));
}

export async function listActiveFullPlatformAdminUserIds(
  service: ServiceClient,
): Promise<string[]> {
  const rows = await loadPlatformAdminSafeguardRows(service);
  return rows.filter(isActiveFullPlatformAdminRow).map((row) => row.user_id);
}

export async function countActiveFullPlatformAdmins(service: ServiceClient): Promise<number> {
  const ids = await listActiveFullPlatformAdminUserIds(service);
  return ids.length;
}

export type LastFullAdminGuardInput = {
  excludeUserId?: string;
  proposedPermissions?: PlatformAdminPermissions;
  proposedStatus?: "active" | "inactive";
};

/**
 * Returns true when the proposed change would leave zero active full-permission admins.
 */
export async function wouldViolateLastFullAdminGuard(
  service: ServiceClient,
  input: LastFullAdminGuardInput = {},
): Promise<boolean> {
  const rows = await loadPlatformAdminSafeguardRows(service);
  let activeFullCount = 0;

  for (const row of rows) {
    const userId = row.user_id;
    const isExcluded = input.excludeUserId === userId;

    const status = isExcluded && input.proposedStatus
      ? input.proposedStatus
      : row.status;

    const permissions = isExcluded && input.proposedPermissions
      ? input.proposedPermissions
      : parsePlatformAdminPermissions(row.permissions);

    if (status === "active" && hasAllPlatformAdminPermissions(permissions)) {
      activeFullCount += 1;
    }
  }

  return activeFullCount < 1;
}
