"use server";

import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";

import { findAuthUserByEmail } from "@/lib/admin/auth-users";
import {
  getAuthProvidersFromUser,
  userCanChangePassword,
} from "@/lib/admin/auth-user-providers";
import { readPasswordResetVerification } from "@/lib/auth/complete-password-reset-code";
import {
  forgotPasswordLogicalUrl,
  localizeForgotPasswordPath,
  verifyPageUrl,
} from "@/lib/auth/forgot-password-urls";
import { getAppLocale } from "@/lib/i18n/locale";
import {
  generateSignupVerificationCode,
  signupVerificationResendSecondsRemaining,
  type SignupVerificationPayload,
} from "@/lib/auth/signup-verification-code";
import { sendPasswordResetCodeEmail } from "@/lib/notifications/password-reset-email";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

async function localizedForgotPath(path: string): Promise<string> {
  const locale = await getAppLocale();
  return localizeForgotPasswordPath(path, locale);
}

function normalizePersonName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

async function storeAndSendPasswordResetCode(input: {
  service: ReturnType<typeof createServiceRoleClient>;
  user: User;
  email: string;
  firstName: string;
}): Promise<{ ok: true } | { ok: false; reason: "store" | "email_send" }> {
  const generated = generateSignupVerificationCode();
  const lastSentAt = new Date().toISOString();
  const password_reset_verification: SignupVerificationPayload = {
    ...generated.payload,
    lastSentAt,
  };

  const { error: codeError } = await input.service.auth.admin.updateUserById(input.user.id, {
    user_metadata: {
      ...(input.user.user_metadata ?? {}),
      password_reset_verification,
    },
  });
  if (codeError) {
    console.error("[forgot-password] store reset code", codeError);
    return { ok: false, reason: "store" };
  }

  const locale = await getAppLocale();
  const sendResult = await sendPasswordResetCodeEmail({
    email: input.email,
    firstName: input.firstName,
    code: generated.code,
    locale,
  });
  if (!sendResult.ok) {
    return { ok: false, reason: "email_send" };
  }

  return { ok: true };
}

export async function getPasswordResetResendState(email: string): Promise<{
  resendSecondsRemaining: number;
}> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { resendSecondsRemaining: 0 };
  }

  const service = createServiceRoleClient();
  const user = await findAuthUserByEmail(service, normalized);
  if (!user) {
    return { resendSecondsRemaining: 0 };
  }

  const verification = readPasswordResetVerification(user);
  return {
    resendSecondsRemaining: signupVerificationResendSecondsRemaining(
      verification?.lastSentAt,
    ),
  };
}

export async function requestPasswordReset(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (!email) {
    redirect(await localizedForgotPath(forgotPasswordLogicalUrl({ error: "missing_email" })));
  }

  const service = createServiceRoleClient();
  const user = await findAuthUserByEmail(service, email);
  if (!user) {
    redirect(
      await localizedForgotPath(forgotPasswordLogicalUrl({ error: "user_not_found", email })),
    );
  }

  const providers = getAuthProvidersFromUser(user);
  if (!userCanChangePassword(providers)) {
    redirect(await localizedForgotPath(forgotPasswordLogicalUrl({ error: "oauth_only", email })));
  }

  const firstName = normalizePersonName(String(user.user_metadata?.first_name ?? ""));
  const issued = await storeAndSendPasswordResetCode({
    service,
    user,
    email,
    firstName,
  });

  if (!issued.ok) {
    if (issued.reason === "email_send") {
      redirect(await localizedForgotPath(verifyPageUrl(email, { error: "email_send" })));
    }
    redirect(await localizedForgotPath(forgotPasswordLogicalUrl({ error: "unknown" })));
  }

  redirect(await localizedForgotPath(verifyPageUrl(email, { sent: true })));
}

export async function resendPasswordResetCode(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (!email) {
    redirect(await localizedForgotPath(verifyPageUrl("", { error: "code_missing" })));
  }

  const service = createServiceRoleClient();
  const user = await findAuthUserByEmail(service, email);
  if (!user) {
    redirect(await localizedForgotPath(verifyPageUrl(email, { error: "user_not_found" })));
  }

  const providers = getAuthProvidersFromUser(user);
  if (!userCanChangePassword(providers)) {
    redirect(await localizedForgotPath(forgotPasswordLogicalUrl({ error: "oauth_only", email })));
  }

  const verification = readPasswordResetVerification(user);
  const secondsRemaining = signupVerificationResendSecondsRemaining(
    verification?.lastSentAt,
  );
  if (secondsRemaining > 0) {
    redirect(
      await localizedForgotPath(
        verifyPageUrl(email, { error: "resend_cooldown", wait: secondsRemaining }),
      ),
    );
  }

  const firstName = normalizePersonName(String(user.user_metadata?.first_name ?? ""));
  const issued = await storeAndSendPasswordResetCode({
    service,
    user,
    email,
    firstName,
  });

  if (!issued.ok) {
    if (issued.reason === "email_send") {
      redirect(await localizedForgotPath(verifyPageUrl(email, { error: "email_send" })));
    }
    redirect(await localizedForgotPath(verifyPageUrl(email, { error: "unknown" })));
  }

  redirect(await localizedForgotPath(verifyPageUrl(email, { resent: true })));
}
