import { isPlatformAdminInviteExpired } from "@/lib/admin/platform-admin-invite-token";
import {
  parsePlatformAdminPermissions,
  type PlatformAdminPermissions,
} from "@/lib/admin/platform-admin-permissions";
import {
  normalizePlatformAdminInviteLocale,
  type PlatformAdminInviteLocale,
} from "@/lib/notifications/platform-admin-invite-email";
import type { createServiceRoleClient } from "@/lib/supabase/service-role";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

export type PlatformAdminInviteStatus = "pending" | "accepted" | "revoked" | "expired";

export const PLATFORM_ADMIN_INVITE_ROW_SELECT =
  "id, email, recipient_name, permissions, locale, token, status, expires_at, created_at, invited_by, auth_user_id, accepted_at";

export type PlatformAdminInviteRow = {
  id: string;
  email: string;
  recipientName: string;
  permissions: PlatformAdminPermissions;
  locale: PlatformAdminInviteLocale;
  token: string;
  status: PlatformAdminInviteStatus;
  effectiveStatus: PlatformAdminInviteStatus;
  expiresAt: string;
  createdAt: string;
  invitedByUserId: string;
  authUserId: string | null;
  acceptedAt: string | null;
};

export type PlatformAdminInviteDbRow = {
  id: string;
  email: string;
  recipient_name: string;
  permissions: unknown;
  locale?: string | null;
  token: string;
  status: PlatformAdminInviteStatus;
  expires_at: string;
  created_at: string;
  invited_by: string;
  auth_user_id: string | null;
  accepted_at: string | null;
};

function effectiveInviteStatus(
  status: PlatformAdminInviteStatus,
  expiresAt: string,
): PlatformAdminInviteStatus {
  if (status === "pending" && isPlatformAdminInviteExpired(expiresAt)) {
    return "expired";
  }
  return status;
}

export function parsePlatformAdminInviteRow(row: PlatformAdminInviteDbRow): PlatformAdminInviteRow {
  const status = row.status as PlatformAdminInviteStatus;
  return {
    id: row.id,
    email: row.email,
    recipientName: row.recipient_name,
    permissions: parsePlatformAdminPermissions(row.permissions),
    locale: normalizePlatformAdminInviteLocale(row.locale),
    token: row.token,
    status,
    effectiveStatus: effectiveInviteStatus(status, row.expires_at),
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    invitedByUserId: row.invited_by,
    authUserId: row.auth_user_id,
    acceptedAt: row.accepted_at,
  };
}

export async function listPlatformAdminInvites(
  service: ServiceClient,
): Promise<PlatformAdminInviteRow[]> {
  const { data, error } = await service
    .from("platform_admin_invites")
    .select(PLATFORM_ADMIN_INVITE_ROW_SELECT)
    .neq("status", "accepted")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => parsePlatformAdminInviteRow(row as PlatformAdminInviteDbRow));
}

export async function getPlatformAdminInviteByToken(
  service: ServiceClient,
  token: string,
): Promise<PlatformAdminInviteRow | null> {
  const normalizedToken = decodeURIComponent(token.trim());
  if (!normalizedToken) {
    return null;
  }

  const { data, error } = await service
    .from("platform_admin_invites")
    .select(PLATFORM_ADMIN_INVITE_ROW_SELECT)
    .eq("token", normalizedToken)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return parsePlatformAdminInviteRow(data as PlatformAdminInviteDbRow);
}
