import type { User } from "@supabase/supabase-js";

import { findAuthUserByEmail } from "@/lib/admin/auth-users";
import {
  forgotPasswordLogicalUrl,
  verifyPageUrl,
} from "@/lib/auth/forgot-password-urls";
import { createPasswordResetGrant } from "@/lib/auth/password-reset-grant-core";
import {
  verifySignupVerificationCode,
  type SignupVerificationPayload,
} from "@/lib/auth/signup-verification-code";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export function readPasswordResetVerification(
  user: User,
): SignupVerificationPayload | null {
  const verification = (user.user_metadata?.password_reset_verification ?? null) as
    | { codeHash?: string; expiresAt?: string; attempts?: number; lastSentAt?: string }
    | null;

  if (!verification?.codeHash || !verification?.expiresAt) {
    return null;
  }

  return {
    codeHash: verification.codeHash,
    expiresAt: verification.expiresAt,
    attempts: verification.attempts,
    lastSentAt: verification.lastSentAt,
  };
}

export type CompletePasswordResetCodeResult =
  | { ok: true; userId: string; token: string }
  | { ok: false; path: string };

export async function completePasswordResetCodeVerification(input: {
  email: string;
  code: string;
}): Promise<CompletePasswordResetCodeResult> {
  const email = input.email.trim().toLowerCase();
  const code = input.code.trim().replace(/\D/g, "");

  if (!email || !code) {
    return {
      ok: false,
      path: verifyPageUrl(email, { error: "code_missing" }),
    };
  }

  const service = createServiceRoleClient();
  const user = await findAuthUserByEmail(service, email);
  if (!user) {
    return { ok: false, path: forgotPasswordLogicalUrl({ error: "user_not_found" }) };
  }

  const payload = readPasswordResetVerification(user);
  const check = verifySignupVerificationCode({ code, payload });

  if (!check.ok) {
    if (check.error === "invalid" && payload) {
      const { error: attemptError } = await service.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...(user.user_metadata ?? {}),
          password_reset_verification: {
            ...(user.user_metadata?.password_reset_verification ?? {}),
            attempts: (payload.attempts ?? 0) + 1,
          },
        },
      });
      if (attemptError) {
        console.error("[forgot-password] verify code attempt update", attemptError);
      }
    }

    const error =
      check.error === "expired"
        ? "code_expired"
        : check.error === "missing"
          ? "code_missing"
          : check.error === "too_many"
            ? "code_attempts"
            : "code_invalid";
    return { ok: false, path: verifyPageUrl(email, { error }) };
  }

  const grant = createPasswordResetGrant();
  const { error: grantError } = await service.auth.admin.updateUserById(user.id, {
    user_metadata: {
      ...(user.user_metadata ?? {}),
      password_reset_verification: null,
      password_reset_grant: grant.payload,
    },
  });
  if (grantError) {
    console.error("[forgot-password] store reset grant", grantError);
    return { ok: false, path: verifyPageUrl(email, { error: "unknown" }) };
  }

  return { ok: true, userId: user.id, token: grant.token };
}
