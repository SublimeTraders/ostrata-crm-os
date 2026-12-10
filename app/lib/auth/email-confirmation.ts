import type { User } from "@supabase/supabase-js";
import type { SupabaseClient } from "@supabase/supabase-js";

import { findAuthUserByEmail } from "@/lib/admin/auth-users";
import { getEmailConfirmationStatus } from "@/lib/admin/auth-user-status";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

/** Set when the user completes signup 6-digit code verification. */
export const SIGNUP_EMAIL_VERIFIED_AT_METADATA = "signup_email_verified_at";

export function isEmailConfirmedFromUserRecord(user: User): boolean {
  if (getEmailConfirmationStatus(user) === "confirmed") {
    return true;
  }

  const verifiedAt = user.user_metadata?.[SIGNUP_EMAIL_VERIFIED_AT_METADATA];
  return typeof verifiedAt === "string" && verifiedAt.length > 0;
}

async function isEmailConfirmedFromAuthAdmin(email: string): Promise<boolean> {
  const service = createServiceRoleClient();
  const fresh = await findAuthUserByEmail(service, email);
  return Boolean(fresh && isEmailConfirmedFromUserRecord(fresh));
}

/**
 * Whether the user may create a workspace. Refreshes the session JWT when the
 * access token is stale but auth admin already shows a confirmed email.
 */
export async function resolveEmailConfirmed(
  supabase: SupabaseClient,
  user: User,
): Promise<boolean> {
  if (isEmailConfirmedFromUserRecord(user)) {
    return true;
  }

  if (user.email) {
    try {
      if (await isEmailConfirmedFromAuthAdmin(user.email)) {
        await supabase.auth.refreshSession();
        const {
          data: { user: refreshed },
        } = await supabase.auth.getUser();
        if (refreshed && isEmailConfirmedFromUserRecord(refreshed)) {
          return true;
        }
        return true;
      }
    } catch (error) {
      console.error("[auth] email confirmation admin refresh", error);
    }
  }

  return false;
}
