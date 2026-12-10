import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import { ResendVerificationCodeButton } from "@/components/auth/resend-verification-code";
import { RegisterSignupPanel } from "@/components/auth/register-signup-panel";
import {
  getSignupVerificationResendState,
  verifySignupCode,
} from "@/app/[locale]/register/actions";
import { isPlatformSignupEnabled } from "@/lib/admin/platform-settings";
import { resolvePostAuthRedirectPath } from "@/lib/auth/post-auth-routing";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";

function resolveRegisterError(
  code: string | undefined,
  tErrors: Awaited<ReturnType<typeof getTranslations<"auth.errors">>>,
): string | null {
  if (!code) return null;

  const registerMap: Record<string, string> = {
    missing: "register_missing",
    signup_disabled: "register_signup_disabled",
    oauth_start: "register_oauth_start",
  };

  const key = registerMap[code] ?? code;
  const knownKeys = [
    "register_missing",
    "password_length",
    "password_complexity",
    "password_mismatch",
    "terms_required",
    "exists",
    "code_missing",
    "code_invalid",
    "code_expired",
    "code_attempts",
    "email_send",
    "resend_cooldown",
    "signup",
    "register_signup_disabled",
    "register_oauth_start",
    "oauth_link_conflict",
    "unknown",
  ] as const;

  if (knownKeys.includes(key as (typeof knownKeys)[number])) {
    return tErrors(key as (typeof knownKeys)[number]);
  }

  return tErrors("unknown");
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    notice?: string;
    email?: string;
    firstName?: string;
    lastName?: string;
    resent?: string;
    wait?: string;
  }>;
}) {
  const t = await getTranslations("auth");
  const tErrors = await getTranslations("auth.errors");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect(await resolvePostAuthRedirectPath(supabase, user.id));
  }

  const params = await searchParams;
  const errorMessage = resolveRegisterError(params.error, tErrors);

  const signupEnabled = await isPlatformSignupEnabled();
  const verifyCode = params.notice === "verify_code";
  const signupClosed = !signupEnabled && !verifyCode;
  const verifyEmail = (params.email ?? "").trim().toLowerCase();
  const codeResent = params.resent === "1";
  const waitFromUrl = Number.parseInt(params.wait ?? "", 10);
  const resendState = verifyCode && verifyEmail
    ? await getSignupVerificationResendState(verifyEmail)
    : { resendSecondsRemaining: 0 };
  const resendSecondsRemaining = Math.max(
    resendState.resendSecondsRemaining,
    Number.isFinite(waitFromUrl) ? waitFromUrl : 0,
  );

  let verifyErrorMessage = errorMessage;
  if (params.error === "resend_cooldown" && resendSecondsRemaining > 0) {
    verifyErrorMessage = tErrors("resend_cooldown_seconds", {
      seconds: resendSecondsRemaining,
    });
  }

  return (
    <section
      className="flex flex-1 flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-8)] sm:px-[length:var(--space-10)] md:py-[length:var(--space-10)]"
      aria-labelledby="register-title"
    >
      <div className="w-full max-w-[min(26rem,100%)]">
        <header className="mb-[length:var(--space-6)] text-center md:mb-[length:var(--space-7)]">
          <p className="mb-[length:var(--space-2)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[length:var(--text-2xs)] text-[var(--fg-3)]">
            {t("account")}
          </p>
          <h1
            id="register-title"
            className="text-[length:var(--text-2xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-foreground md:text-[length:var(--text-3xl)]"
          >
            {verifyCode
              ? t("verifyEmailTitle")
              : signupClosed
                ? t("signupsClosedTitle")
                : t("registerTitle")}
          </h1>
          <div
            className="mx-auto mt-[length:var(--space-3)] h-px w-10 bg-[var(--accent)] opacity-[0.85]"
            aria-hidden="true"
          />
          <p className="mx-auto mt-[length:var(--space-4)] max-w-[34ch] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-muted-foreground">
            {verifyCode
              ? t("verifySubtitle")
              : signupClosed
                ? t("signupsClosedSubtitle")
                : t("registerSubtitle")}
          </p>
        </header>

        {verifyCode ? (
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] text-center md:p-[length:var(--space-8)]">
            <form action={verifySignupCode} className="flex flex-col gap-[length:var(--space-5)] text-left">
              {codeResent ? (
                <div
                  role="status"
                  className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--accent)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--accent)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-foreground"
                >
                  {t("codeResent")}
                </div>
              ) : null}

              {verifyErrorMessage ? (
                <div
                  role="alert"
                  className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--danger)]"
                >
                  {verifyErrorMessage}
                </div>
              ) : null}

              <input type="hidden" name="email" value={verifyEmail} />

              <div className="flex flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="register-email-readonly">{t("email")}</Label>
                <Input
                  id="register-email-readonly"
                  value={verifyEmail}
                  readOnly
                  className="h-10 text-[length:var(--text-md)] opacity-80"
                />
              </div>

              <div className="flex flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="register-code">{t("verificationCode")}</Label>
                <Input
                  id="register-code"
                  name="code"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={12}
                  required
                  placeholder="123456"
                  className="h-10 text-[length:var(--text-md)] tracking-[0.2em]"
                />
              </div>

              <Button type="submit" size="lg" className="h-10 w-full">
                {t("verifyAndContinue")}
              </Button>
            </form>
            <div className="mt-[length:var(--space-6)] flex flex-col gap-[length:var(--space-3)]">
              {verifyEmail ? (
                <ResendVerificationCodeButton
                  email={verifyEmail}
                  initialSecondsRemaining={resendSecondsRemaining}
                />
              ) : null}
              <p className="text-center text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-muted-foreground">
                {t("resendHint")}
              </p>
              <Button asChild variant="secondary" size="lg" className="h-10 w-full">
                <Link href="/register">{t("startAgain")}</Link>
              </Button>
            </div>
          </div>
        ) : signupClosed ? (
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] text-center md:p-[length:var(--space-8)]">
            {errorMessage ? (
              <div
                role="alert"
                className="mb-[length:var(--space-5)] rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--danger)]"
              >
                {errorMessage}
              </div>
            ) : null}
            <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-muted-foreground">
              {t("hasAccount")}{" "}
              <Link
                href="/login"
                className="text-[var(--fg-3)] underline underline-offset-[3px] transition-colors duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] hover:text-[var(--fg-2)] motion-reduce:transition-none"
              >
                {t("signIn")}
              </Link>
              .
            </p>
            <Button asChild variant="secondary" size="lg" className="mt-[length:var(--space-6)] h-10 w-full">
              <Link href="/">{t("backToHome")}</Link>
            </Button>
          </div>
        ) : (
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-5)] md:p-[length:var(--space-6)]">
            <RegisterSignupPanel
              key={[params.error, params.firstName, params.lastName, params.email]
                .filter(Boolean)
                .join("|")}
              errorMessage={params.error === "terms_required" ? null : errorMessage}
              errorCode={params.error}
              initialValues={{
                firstName: params.firstName,
                lastName: params.lastName,
                email: params.email,
              }}
            />
          </div>
        )}

        {!verifyCode && !signupClosed ? (
          <p className="mx-auto mt-[length:var(--space-5)] max-w-[34ch] text-center text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-4)]">
            {t("hasAccount")}{" "}
            <Link
              href="/login"
              className="text-[var(--fg-3)] underline underline-offset-[3px] transition-colors duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] hover:text-[var(--fg-2)] motion-reduce:transition-none"
            >
              {t("signIn")}
            </Link>
          </p>
        ) : null}

        <p className="mt-[length:var(--space-4)] text-center text-[length:var(--text-xs)] text-[var(--fg-4)]">
          <Link
            href="/"
            className="text-[var(--fg-3)] underline underline-offset-[3px] transition-colors duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] hover:text-[var(--fg-2)] motion-reduce:transition-none"
          >
            {t("backToHome")}
          </Link>
        </p>
      </div>
    </section>
  );
}
