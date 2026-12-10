"use server";

import { revalidatePath } from "next/cache";

import { buildOwnerInviteUrl } from "@/lib/admin/build-owner-invite-url";
import {
  createPlatformOwnerInvite,
  deletePlatformOwnerInvite,
  resendPlatformOwnerInvite,
  revokePlatformOwnerInvite,
} from "@/lib/admin/platform-owner-invites";
import { assertPlatformAdminAction } from "@/lib/admin/require-platform-admin";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { sendPlatformOwnerInviteEmail } from "@/lib/notifications/platform-owner-invite-email";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

async function resolveInviteOrigin(): Promise<string> {
  return (
    (await getAuthRedirectOrigin()) ??
    process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "") ??
    "http://localhost:3000"
  );
}

export type SendPlatformOwnerInviteResult =
  | { ok: true; inviteId: string }
  | {
      ok: false;
      error:
        | "invalid_email"
        | "invalid_name"
        | "invalid_company"
        | "invalid_seat_count"
        | "invalid_seat_expiry"
        | "invalid_seat_date"
        | "duplicate"
        | "other_workspace"
        | "unknown";
    };

export async function sendPlatformOwnerInviteAction(input: {
  email: string;
  recipientName: string;
  companyName: string;
  locale: "en" | "fr";
  seatCount: number;
  seatExpiryMode: "never" | "30_days" | "date";
  seatExpiresAt?: string | null;
}): Promise<SendPlatformOwnerInviteResult> {
  await assertPlatformAdminAction("organizations");

  const session = await createClient();
  const {
    data: { user },
  } = await session.auth.getUser();
  if (!user) {
    return { ok: false, error: "unknown" };
  }

  const service = createServiceRoleClient();
  const locale = input.locale === "fr" ? "fr" : "en";
  const result = await createPlatformOwnerInvite(service, {
    email: input.email,
    recipientName: input.recipientName,
    companyName: input.companyName,
    invitedByUserId: user.id,
    locale,
    seatCount: input.seatCount,
    seatExpiryMode: input.seatExpiryMode,
    seatExpiresAt: input.seatExpiresAt,
  });

  if (!result.ok) {
    if (result.error === "invalid_locale") {
      return { ok: false, error: "unknown" };
    }
    return { ok: false, error: result.error };
  }

  const origin = await resolveInviteOrigin();
  const inviteUrl = buildOwnerInviteUrl(origin, result.invite.token, result.invite.locale);

  await sendPlatformOwnerInviteEmail({
    email: result.invite.email,
    recipientName: result.invite.recipientName,
    companyName: result.invite.companyName,
    inviteUrl,
    expiresAt: result.invite.expiresAt,
    locale: result.invite.locale,
    seatCount: result.invite.seatCount,
    seatExpiryMode: result.invite.seatExpiryMode,
    seatExpiresAt: result.invite.seatExpiresAt,
    requestOrigin: origin,
  });

  revalidatePath("/admin/organizations");
  return { ok: true, inviteId: result.invite.id };
}

export type RevokePlatformOwnerInviteResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "not_pending" | "unknown" };

export async function revokePlatformOwnerInviteAction(
  inviteId: string,
): Promise<RevokePlatformOwnerInviteResult> {
  await assertPlatformAdminAction("organizations");
  const service = createServiceRoleClient();
  const result = await revokePlatformOwnerInvite(service, inviteId);
  if (result.ok) {
    revalidatePath("/admin/organizations");
  }
  return result;
}

export type DeletePlatformOwnerInviteResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "not_removable" | "unknown" };

export async function deletePlatformOwnerInviteAction(
  inviteId: string,
): Promise<DeletePlatformOwnerInviteResult> {
  await assertPlatformAdminAction("organizations");
  const service = createServiceRoleClient();
  const result = await deletePlatformOwnerInvite(service, inviteId);
  if (result.ok) {
    revalidatePath("/admin/organizations");
  }
  return result;
}

export type ResendPlatformOwnerInviteResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "not_pending" | "unknown" };

export async function resendPlatformOwnerInviteAction(
  inviteId: string,
): Promise<ResendPlatformOwnerInviteResult> {
  await assertPlatformAdminAction("organizations");
  const service = createServiceRoleClient();
  const result = await resendPlatformOwnerInvite(service, inviteId);
  if (!result.ok) {
    return result;
  }

  const origin = await resolveInviteOrigin();
  const inviteUrl = buildOwnerInviteUrl(origin, result.invite.token, result.invite.locale);

  await sendPlatformOwnerInviteEmail({
    email: result.invite.email,
    recipientName: result.invite.recipientName,
    companyName: result.invite.companyName,
    inviteUrl,
    expiresAt: result.invite.expiresAt,
    locale: result.invite.locale,
    seatCount: result.invite.seatCount,
    seatExpiryMode: result.invite.seatExpiryMode,
    seatExpiresAt: result.invite.seatExpiresAt,
    requestOrigin: origin,
  });

  revalidatePath("/admin/organizations");
  return { ok: true };
}
