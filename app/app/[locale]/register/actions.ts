"use server";

import { redirect } from "next/navigation";

import {
  findAuthUserByEmail,
} from "@/lib/admin/auth-users";
import { getEmailConfirmationStatus } from "@/lib/admin/auth-user-status";
import type { User } from "@supabase/supabase-js";

import { isPlatformSignupEnabledWithServiceRole } from "@/lib/admin/platform-settings";
import { SIGNUP_EMAIL_VERIFIED_AT_METADATA } from "@/lib/auth/email-confirmation";
import { establishPostVerifySession } from "@/lib/auth/establish-session";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import {
  MIN_PASSWORD_LENGTH,
  PASSWORD_COMPLEXITY_RE,
} from "@/lib/auth/sign-up-error";
import { createActionClient } from "@/lib/supabase/server-action";
import {
  generateSignupVerificationCode,
  signupVerificationResendSecondsRemaining,
  type SignupVerificationPayload,
  verifySignupVerificationCode,
} from "@/lib/auth/signup-verification-code";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getAppLocale } from "@/lib/i18n/locale";
import {
  sendSignupWelcomeEmail,
  sendSignupVerificationCodeEmail,
} from "@/lib/notifications/signup-flow-email";
import {
  formAcceptedTerms,
  TERMS_ACCEPTANCE_VERSION,
  termsAcceptanceMetadata,
} from "@/lib/legal/terms-acceptance";
import { setRegisterTermsOAuthCookie } from "@/lib/auth/register-terms-oauth";
import { trackSignupCompleteRegistration } from "@/lib/analytics/track-signup-meta";

const REGISTER_VERIFY_NOTICE = "/register?notice=verify_code";

function normalizePersonName(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

type RegisterFormFields = {
  firstName: string;
  lastName: string;
  email: string;
};

function redirectRegisterError(
  error: string,
  fields?: RegisterFormFields,
): never {
  const params = new URLSearchParams({ error });
  if (fields?.firstName) {
    params.set("firstName", fields.firstName);
  }
  if (fields?.lastName) {
    params.set("lastName", fields.lastName);
  }
  if (fields?.email) {
    params.set("email", fields.email);
  }
  redirect(`/register?${params.toString()}`);
}

function verifyPageUrl(
  email: string,
  query?: { error?: string; resent?: boolean; wait?: number },
): string {
  const params = new URLSearchParams({ notice: "verify_code", email });
  if (query?.error) {
    params.set("error", query.error);
  }
  if (query?.resent) {
    params.set("resent", "1");
  }
  if (typeof query?.wait === "number" && query.wait > 0) {
    params.set("wait", String(query.wait));
  }
  return `/register?${params.toString()}`;
}

async function storeAndSendVerificationCode(input: {
  service: ReturnType<typeof createServiceRoleClient>;
  user: User;
  email: string;
  firstName: string;
  lastName: string;
}): Promise<{ ok: true } | { ok: false; reason: "store" | "email_send" }> {
  const generated = generateSignupVerificationCode();
  const lastSentAt = new Date().toISOString();
  const signup_verification: SignupVerificationPayload = {
    ...generated.payload,
    lastSentAt,
  };

  const { error: codeError } = await input.service.auth.admin.updateUserById(input.user.id, {
    user_metadata: {
      ...(input.user.user_metadata ?? {}),
      first_name: input.firstName,
      last_name: input.lastName,
      signup_verification,
    },
  });
  if (codeError) {
    console.error("[register] store verification code", codeError);
    return { ok: false, reason: "store" };
  }

  const locale = await getAppLocale();
  const sendResult = await sendSignupVerificationCodeEmail({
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

export async function getSignupVerificationResendState(email: string): Promise<{
  resendSecondsRemaining: number;
}> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) {
    return { resendSecondsRemaining: 0 };
  }

  const service = createServiceRoleClient();
  const user = await findAuthUserByEmail(service, normalized);
  if (!user || getEmailConfirmationStatus(user) === "confirmed") {
    return { resendSecondsRemaining: 0 };
  }

  const verification = (user.user_metadata?.signup_verification ?? null) as
    | SignupVerificationPayload
    | null;

  return {
    resendSecondsRemaining: signupVerificationResendSecondsRemaining(
      verification?.lastSentAt,
    ),
  };
}

export async function signUpWithPassword(formData: FormData): Promise<void> {
  const emailRaw = String(formData.get("email") ?? "").trim();
  const email = emailRaw.toLowerCase();
  const firstName = normalizePersonName(String(formData.get("firstName") ?? ""));
  const lastName = normalizePersonName(String(formData.get("lastName") ?? ""));
  const password = String(formData.get("password") ?? "");
  const passwordConfirm = String(formData.get("passwordConfirm") ?? "");

  const preservedFields: RegisterFormFields = { firstName, lastName, email };

  if (!formAcceptedTerms(formData)) {
    redirectRegisterError("terms_required", preservedFields);
  }

  if (!email || !password || !firstName || !lastName) {
    redirectRegisterError("missing", preservedFields);
  }

  if (password !== passwordConfirm) {
    redirectRegisterError("password_mismatch", preservedFields);
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    redirectRegisterError("password_length", preservedFields);
  }

  if (!PASSWORD_COMPLEXITY_RE.test(password)) {
    redirectRegisterError("password_complexity", preservedFields);
  }

  const service = createServiceRoleClient();
  let user = await findAuthUserByEmail(service, email);

  if (user && getEmailConfirmationStatus(user) === "confirmed") {
    redirectRegisterError("exists", preservedFields);
  }

  if (!user) {
    const signupEnabled = await isPlatformSignupEnabledWithServiceRole();
    if (!signupEnabled) {
      redirectRegisterError("signup_disabled", preservedFields);
    }
  }

  const acceptanceMeta = termsAcceptanceMetadata();

  if (!user) {
    const { data, error } = await service.auth.admin.createUser({
      email,
      password,
      email_confirm: false,
      user_metadata: {
        first_name: firstName,
        last_name: lastName,
        ...acceptanceMeta,
      },
    });
    if (error || !data.user) {
      console.error("[register] createUser", error);
      redirectRegisterError("signup", preservedFields);
    }
    user = data.user;
  } else {
    const { error: updateError } = await service.auth.admin.updateUserById(user.id, {
      password,
      user_metadata: {
        ...(user.user_metadata ?? {}),
        first_name: firstName,
        last_name: lastName,
        ...acceptanceMeta,
      },
    });
    if (updateError) {
      console.error("[register] updateUser", updateError);
      redirectRegisterError("signup", preservedFields);
    }
  }

  if (!user) {
    redirectRegisterError("unknown", preservedFields);
  }

  const issued = await storeAndSendVerificationCode({
    service,
    user,
    email,
    firstName,
    lastName,
  });
  if (!issued.ok) {
    if (issued.reason === "email_send") {
      redirect(verifyPageUrl(email, { error: "email_send" }));
    }
    redirectRegisterError("unknown", preservedFields);
  }

  redirect(verifyPageUrl(email));
}

export async function signUpWithGoogle(formData: FormData): Promise<void> {
  if (!formAcceptedTerms(formData)) {
    redirect("/register?error=terms_required");
  }

  const signupEnabled = await isPlatformSignupEnabledWithServiceRole();
  if (!signupEnabled) {
    redirect("/register?error=signup_disabled");
  }

  await setRegisterTermsOAuthCookie(TERMS_ACCEPTANCE_VERSION);

  const supabase = await createActionClient();
  const origin = await getAuthRedirectOrigin();
  const redirectTo = origin ? `${origin}/auth/callback` : undefined;

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
    },
  });

  if (error || !data.url) {
    console.error("[register] signUpWithGoogle", error);
    redirect("/register?error=oauth_start");
  }

  redirect(data.url);
}

export async function resendSignupVerificationCode(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();

  if (!email) {
    redirect(`${REGISTER_VERIFY_NOTICE}&error=code_missing`);
  }

  const service = createServiceRoleClient();
  const user = await findAuthUserByEmail(service, email);
  if (!user) {
    redirect(verifyPageUrl(email, { error: "unknown" }));
  }

  if (getEmailConfirmationStatus(user) === "confirmed") {
    const session = await establishPostVerifySession(email);
    if (session.ok) {
      redirect("/register/verified");
    }
    redirect("/login?error=callback");
  }

  const verification = (user.user_metadata?.signup_verification ?? null) as
    | SignupVerificationPayload
    | null;
  const secondsRemaining = signupVerificationResendSecondsRemaining(
    verification?.lastSentAt,
  );
  if (secondsRemaining > 0) {
    redirect(
      verifyPageUrl(email, { error: "resend_cooldown", wait: secondsRemaining }),
    );
  }

  const firstName = normalizePersonName(String(user.user_metadata?.first_name ?? ""));
  const lastName = normalizePersonName(String(user.user_metadata?.last_name ?? ""));
  const issued = await storeAndSendVerificationCode({
    service,
    user,
    email,
    firstName,
    lastName,
  });

  if (!issued.ok) {
    if (issued.reason === "email_send") {
      redirect(verifyPageUrl(email, { error: "email_send" }));
    }
    redirect(verifyPageUrl(email, { error: "unknown" }));
  }

  redirect(verifyPageUrl(email, { resent: true }));
}

export async function verifySignupCode(formData: FormData): Promise<void> {
  const email = String(formData.get("email") ?? "")
    .trim()
    .toLowerCase();
  const code = String(formData.get("code") ?? "")
    .trim()
    .replace(/\D/g, "");

  if (!email || !code) {
    redirect(`${REGISTER_VERIFY_NOTICE}&email=${encodeURIComponent(email)}&error=code_missing`);
  }

  const service = createServiceRoleClient();
  const user = await findAuthUserByEmail(service, email);
  if (!user) {
    redirect(`/register?error=unknown`);
  }

  const verification = (user.user_metadata?.signup_verification ?? null) as
    | { codeHash?: string; expiresAt?: string; attempts?: number }
    | null;
  const payload: SignupVerificationPayload | null =
    verification?.codeHash && verification?.expiresAt
      ? {
          codeHash: verification.codeHash,
          expiresAt: verification.expiresAt,
          attempts: verification.attempts,
        }
      : null;
  const check = verifySignupVerificationCode({ code, payload });

  if (!check.ok) {
    if (check.error === "invalid" && payload) {
      // Persist the failed attempt so codes can't be brute-forced across
      // requests/instances; the counter resets when a new code is issued.
      const { error: attemptError } = await service.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...(user.user_metadata ?? {}),
          signup_verification: {
            ...(user.user_metadata?.signup_verification ?? {}),
            attempts: (payload.attempts ?? 0) + 1,
          },
        },
      });
      if (attemptError) {
        console.error("[register] verify code attempt update", attemptError);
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
    redirect(`${REGISTER_VERIFY_NOTICE}&email=${encodeURIComponent(email)}&error=${error}`);
  }

  const firstName = normalizePersonName(String(user.user_metadata?.first_name ?? ""));
  const lastName = normalizePersonName(String(user.user_metadata?.last_name ?? ""));
  const { error: confirmError } = await service.auth.admin.updateUserById(user.id, {
    email_confirm: true,
    user_metadata: {
      ...(user.user_metadata ?? {}),
      signup_verification: null,
      [SIGNUP_EMAIL_VERIFIED_AT_METADATA]: new Date().toISOString(),
    },
  });
  if (confirmError) {
    console.error("[register] verify code confirm", confirmError);
    redirect(`${REGISTER_VERIFY_NOTICE}&email=${encodeURIComponent(email)}&error=unknown`);
  }

  await sendSignupWelcomeEmail({
    email,
    firstName,
    lastName,
    locale: await getAppLocale(),
  });

  const session = await establishPostVerifySession(email);
  if (!session.ok) {
    redirect("/login?error=callback");
  }

  const origin = await getAuthRedirectOrigin();
  await trackSignupCompleteRegistration({
    userId: user.id,
    email,
    eventSourceUrl: origin ? `${origin}/register` : undefined,
  });

  redirect("/register/verified");
}
