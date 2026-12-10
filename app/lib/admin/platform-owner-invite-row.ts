import { isPlatformOwnerInviteExpired } from "@/lib/admin/platform-owner-invite-token";
import {
  isPlatformOwnerInviteSeatExpiryMode,
  type PlatformOwnerInviteSeatExpiryMode,
} from "@/lib/admin/platform-owner-invite-seats";
import {
  normalizePlatformOwnerInviteLocale,
  type PlatformOwnerInviteLocale,
} from "@/lib/notifications/platform-owner-invite-email";
import type { createServiceRoleClient } from "@/lib/supabase/service-role";

type ServiceClient = ReturnType<typeof createServiceRoleClient>;

export type PlatformOwnerInviteStatus = "pending" | "accepted" | "revoked" | "expired";

export const PLATFORM_OWNER_INVITE_ROW_SELECT =
  "id, email, recipient_name, company_name, locale, token, status, expires_at, created_at, invited_by, organization_id, auth_user_id, accepted_at, seat_count, seat_expiry_mode, seat_expires_at";

export type PlatformOwnerInviteRow = {
  id: string;
  email: string;
  recipientName: string;
  companyName: string;
  locale: PlatformOwnerInviteLocale;
  token: string;
  status: PlatformOwnerInviteStatus;
  effectiveStatus: PlatformOwnerInviteStatus;
  expiresAt: string;
  createdAt: string;
  invitedByUserId: string;
  organizationId: string | null;
  authUserId: string | null;
  acceptedAt: string | null;
  seatCount: number;
  seatExpiryMode: PlatformOwnerInviteSeatExpiryMode;
  seatExpiresAt: string | null;
};

export type PlatformOwnerInviteDbRow = {
  id: string;
  email: string;
  recipient_name: string;
  company_name: string;
  locale?: string | null;
  token: string;
  status: PlatformOwnerInviteStatus;
  expires_at: string;
  created_at: string;
  invited_by: string;
  organization_id: string | null;
  auth_user_id: string | null;
  accepted_at: string | null;
  seat_count?: number | null;
  seat_expiry_mode?: string | null;
  seat_expires_at?: string | null;
};

function effectiveInviteStatus(
  status: PlatformOwnerInviteStatus,
  expiresAt: string,
): PlatformOwnerInviteStatus {
  if (status === "pending" && isPlatformOwnerInviteExpired(expiresAt)) {
    return "expired";
  }
  return status;
}

function parseSeatExpiryMode(
  value: string | null | undefined,
): PlatformOwnerInviteSeatExpiryMode {
  if (isPlatformOwnerInviteSeatExpiryMode(value)) {
    return value;
  }
  return "30_days";
}

export function parsePlatformOwnerInviteRow(row: PlatformOwnerInviteDbRow): PlatformOwnerInviteRow {
  const status = row.status as PlatformOwnerInviteStatus;
  const seatCount =
    typeof row.seat_count === "number" && Number.isInteger(row.seat_count) && row.seat_count >= 1
      ? row.seat_count
      : 1;
  return {
    id: row.id,
    email: row.email,
    recipientName: row.recipient_name,
    companyName: row.company_name,
    locale: normalizePlatformOwnerInviteLocale(row.locale),
    token: row.token,
    status,
    effectiveStatus: effectiveInviteStatus(status, row.expires_at),
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    invitedByUserId: row.invited_by,
    organizationId: row.organization_id,
    authUserId: row.auth_user_id,
    acceptedAt: row.accepted_at,
    seatCount,
    seatExpiryMode: parseSeatExpiryMode(row.seat_expiry_mode),
    seatExpiresAt: row.seat_expires_at ?? null,
  };
}

export async function listPlatformOwnerInvites(
  service: ServiceClient,
): Promise<PlatformOwnerInviteRow[]> {
  const { data, error } = await service
    .from("platform_owner_invites")
    .select(PLATFORM_OWNER_INVITE_ROW_SELECT)
    .neq("status", "accepted")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map((row) => parsePlatformOwnerInviteRow(row));
}
