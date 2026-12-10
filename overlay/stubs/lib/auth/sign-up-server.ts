/**
 * Ostrata CRM OS stub — autoconfirm when email delivery is not configured,
 * or when SUPABASE_SIGNUP_AUTOCONFIRM=true. Default false when email works.
 */
import { findAuthUserByEmail } from "@/lib/admin/auth-users";
import { getEmailConfirmationStatus } from "@/lib/admin/auth-user-status";
import { isEmailConfigured } from "@/lib/notifications/email";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

/**
 * Server-only: create confirmed users without sending email.
 * - Explicit SUPABASE_SIGNUP_AUTOCONFIRM=true → enabled
 * - Explicit false → disabled
 * - Otherwise: enabled only when transactional email is not configured
 */
export function isSignupAutoconfirmEnabled(): boolean {
  const flag = process.env.SUPABASE_SIGNUP_AUTOCONFIRM?.trim().toLowerCase();
  if (flag === "true") {
    return true;
  }
  if (flag === "false") {
    return false;
  }
  return !isEmailConfigured();
}

export type AutoconfirmSignUpResult =
  | { ok: true; userId: string }
  | { ok: false; error: "exists" | "unknown" };

/**
 * Creates or upgrades an auth user with email already confirmed — no confirmation email.
 * Use only when {@link isSignupAutoconfirmEnabled} is true.
 */
export async function signUpWithAutoconfirm(
  email: string,
  password: string,
): Promise<AutoconfirmSignUpResult> {
  const service = createServiceRoleClient();
  const existing = await findAuthUserByEmail(service, email);

  if (existing) {
    if (getEmailConfirmationStatus(existing) === "confirmed") {
      return { ok: false, error: "exists" };
    }

    const { error: updateError } = await service.auth.admin.updateUserById(existing.id, {
      password,
      email_confirm: true,
    });

    if (updateError) {
      console.error("[register] autoconfirm updateUser", updateError);
      return { ok: false, error: "unknown" };
    }

    return { ok: true, userId: existing.id };
  }

  const { data, error } = await service.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });

  if (error || !data.user) {
    const lower = error?.message?.toLowerCase() ?? "";
    if (lower.includes("already") || error?.code === "user_already_exists") {
      return { ok: false, error: "exists" };
    }
    console.error("[register] autoconfirm createUser", error);
    return { ok: false, error: "unknown" };
  }

  return { ok: true, userId: data.user.id };
}

/** If sign-up already created this email but hit send limits, avoid blocking the user. */
export async function redirectIfPendingSignupExists(email: string): Promise<boolean> {
  const service = createServiceRoleClient();
  const existing = await findAuthUserByEmail(service, email);

  if (!existing) {
    return false;
  }

  if (getEmailConfirmationStatus(existing) === "confirmed") {
    return false;
  }

  return true;
}
