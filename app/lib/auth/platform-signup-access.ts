import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

import { isPlatformSignupEnabled } from "@/lib/admin/platform-settings";

/** Accounts created within this window are treated as new self-service signups. */
const NEW_ACCOUNT_MAX_AGE_MS = 5 * 60 * 1000;

export type PlatformSignupAccessResult = {
  allowed: boolean;
  isNewSelfServiceAccount: boolean;
};

function hasInProgressEmailSignup(metadata: Record<string, unknown>): boolean {
  return Boolean(metadata.signup_verification) || Boolean(metadata.signup_email_verified_at);
}

function isRecentlyCreatedAccount(createdAt: string | undefined): boolean {
  if (!createdAt) {
    return false;
  }
  const ageMs = Date.now() - new Date(createdAt).getTime();
  return ageMs >= 0 && ageMs <= NEW_ACCOUNT_MAX_AGE_MS;
}

/**
 * When public signup is off, allow existing users and in-progress/invited signups;
 * block brand-new self-service accounts (e.g. OAuth from login).
 */
export async function resolvePlatformSignupAccess(
  service: SupabaseClient,
  user: User,
): Promise<PlatformSignupAccessResult> {
  const signupEnabled = await isPlatformSignupEnabled(service);
  const metadata = (user.user_metadata ?? {}) as Record<string, unknown>;
  const isNewSelfServiceAccount = isRecentlyCreatedAccount(user.created_at);

  if (signupEnabled) {
    return { allowed: true, isNewSelfServiceAccount };
  }

  if (hasInProgressEmailSignup(metadata)) {
    return { allowed: true, isNewSelfServiceAccount };
  }

  const { data: membership } = await service
    .from("organization_members")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (membership) {
    return { allowed: true, isNewSelfServiceAccount };
  }

  const normalizedEmail = user.email?.trim().toLowerCase();
  if (normalizedEmail) {
    const [{ data: memberInvite }, { data: ownerInvite }, { data: adminInvite }] =
      await Promise.all([
      service
        .from("workspace_member_invites")
        .select("id")
        .eq("email", normalizedEmail)
        .eq("status", "pending")
        .maybeSingle(),
      service
        .from("platform_owner_invites")
        .select("id")
        .eq("email", normalizedEmail)
        .eq("status", "pending")
        .maybeSingle(),
      service
        .from("platform_admin_invites")
        .select("id")
        .eq("email", normalizedEmail)
        .eq("status", "pending")
        .maybeSingle(),
    ]);

    if (memberInvite || ownerInvite || adminInvite) {
      return { allowed: true, isNewSelfServiceAccount };
    }
  }

  if (!isNewSelfServiceAccount) {
    return { allowed: true, isNewSelfServiceAccount };
  }

  return { allowed: false, isNewSelfServiceAccount };
}
