import { getLocale, getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";

import {
  getPasswordResetResendState,
  requestPasswordReset,
} from "@/app/[locale]/forgot-password/actions";
import { ForgotPasswordNewPasswordForm } from "@/components/auth/forgot-password-new-password-form";
import { ResendPasswordResetCodeButton } from "@/components/auth/resend-password-reset-code";
import { localizeForgotPasswordPath, parseForgotPasswordLocale } from "@/lib/auth/forgot-password-urls";
import { resolveValidPasswordResetGrant } from "@/lib/auth/password-reset-grant";
import { resolvePostAuthRedirectPath } from "@/lib/auth/post-auth-routing";
import { createClient } from "@/lib/supabase/server";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";

const FORGOT_PASSWORD_ERROR_CODES = [
  "missing_email",
  "user_not_found",
  "oauth_only",
  "code_missing",
  "code_invalid",
  "code_expired",
  "code_attempts",
  "email_send",
  "resend_cooldown",
  "password_length",
  "password_complexity",
  "password_mismatch",
  "same_password",
  "session_expired",
  "unknown",
] as const;

function resolveForgotPasswordError(
  code: string | undefined,
  tErrors: Awaited<ReturnType<typeof getTranslations<"auth.errors">>>,
): string | null {
  if (!code) return null;

  if (FORGOT_PASSWORD_ERROR_CODES.includes(code as (typeof FORGOT_PASSWORD_ERROR_CODES)[number])) {
    return tErrors(code as (typeof FORGOT_PASSWORD_ERROR_CODES)[number]);
  }

  return tErrors("unknown");
}

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{
    error?: string;
    notice?: string;
    email?: string;
    sent?: string;
    resent?: string;
    wait?: string;
  }>;
}) {
  const t = await getTranslations("auth");
  const tErrors = await getTranslations("auth.errors");
  const locale = parseForgotPasswordLocale(await getLocale());

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const params = await searchParams;
  const notice = params.notice;
  const verifyCode = notice === "verify_code";
  const newPassword = notice === "new_password";
  const success = notice === "success";

  if (user && !newPassword && !success) {
    redirect(await resolvePostAuthRedirectPath(supabase, user.id));
  }

  const resetGrant = newPassword ? await resolveValidPasswordResetGrant() : null;
  if (newPassword && !resetGrant) {
    redirect(localizeForgotPasswordPath("/forgot-password?error=session_expired", locale));
  }

  const errorMessage = resolveForgotPasswordError(params.error, tErrors);
  const verifyEmail = (params.email ?? "").trim().toLowerCase();
  const emailSent = params.sent === "1";
  const codeResent = params.resent === "1";
  const waitFromUrl = Number.parseInt(params.wait ?? "", 10);
  const resendState = verifyCode && verifyEmail
    ? await getPasswordResetResendState(verifyEmail)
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

  const title = success
    ? t("resetSuccessTitle")
    : newPassword
      ? t("resetNewPasswordTitle")
      : verifyCode
        ? t("forgotPasswordTitle")
        : t("forgotPasswordTitle");

  const subtitle = success
    ? t("resetSuccessSubtitle")
    : newPassword
      ? t("resetNewPasswordSubtitle")
      : verifyCode
        ? t("resetCodeSubtitle")
        : t("forgotPasswordSubtitle");

  return (
    <section
      className="flex flex-1 flex-col items-center justify-center px-[length:var(--space-6)] py-[length:var(--space-14)] sm:px-[length:var(--space-10)] md:py-[length:var(--space-20)]"
      aria-labelledby="forgot-password-title"
    >
      <div className="w-full max-w-[min(26rem,100%)]">
        <header className="mb-[length:var(--space-10)] text-center md:mb-[length:var(--space-12)]">
          <p className="mb-[length:var(--space-3)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[length:var(--text-2xs)] text-[var(--fg-3)]">
            {t("account")}
          </p>
          <h1
            id="forgot-password-title"
            className="text-[length:var(--text-3xl)] font-semibold leading-[var(--lh-snug)] tracking-[var(--tracking-snug)] text-foreground"
          >
            {title}
          </h1>
          <div
            className="mx-auto mt-[length:var(--space-4)] h-px w-10 bg-[var(--accent)] opacity-[0.85]"
            aria-hidden="true"
          />
          <p className="mx-auto mt-[length:var(--space-6)] max-w-[34ch] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-muted-foreground">
            {subtitle}
          </p>
        </header>

        {success ? (
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] text-center md:p-[length:var(--space-8)]">
            <div
              role="status"
              className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--accent)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--accent)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-foreground"
            >
              {t("passwordChanged")}
            </div>
            <Button asChild size="lg" className="mt-[length:var(--space-6)] h-10 w-full">
              <Link href="/login">{t("continueToSignIn")}</Link>
            </Button>
          </div>
        ) : newPassword ? (
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] md:p-[length:var(--space-8)]">
            <ForgotPasswordNewPasswordForm errorMessage={errorMessage} locale={locale} />
          </div>
        ) : verifyCode ? (
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] text-center md:p-[length:var(--space-8)]">
            <form
              action="/auth/password-reset/verify"
              method="post"
              className="flex flex-col gap-[length:var(--space-5)] text-left"
            >
              {emailSent ? (
                <div
                  role="status"
                  className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--accent)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--accent)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-foreground"
                >
                  {t("resetEmailSent")}
                </div>
              ) : null}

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

              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="email" value={verifyEmail} />

              <div className="flex flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="reset-email-readonly">{t("email")}</Label>
                <Input
                  id="reset-email-readonly"
                  value={verifyEmail}
                  readOnly
                  className="h-10 text-[length:var(--text-md)] opacity-80"
                />
              </div>

              <div className="flex flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="reset-code">{t("verificationCode")}</Label>
                <Input
                  id="reset-code"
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
                <ResendPasswordResetCodeButton
                  email={verifyEmail}
                  initialSecondsRemaining={resendSecondsRemaining}
                />
              ) : null}
              <p className="text-center text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-muted-foreground">
                {t("resendHint")}
              </p>
              <Button asChild variant="secondary" size="lg" className="h-10 w-full">
                <Link href="/forgot-password">{t("startAgain")}</Link>
              </Button>
            </div>
          </div>
        ) : (
          <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-7)] md:p-[length:var(--space-8)]">
            <form action={requestPasswordReset} className="flex flex-col gap-[length:var(--space-6)]">
              {errorMessage ? (
                <div
                  role="alert"
                  className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--danger)]"
                >
                  {errorMessage}
                </div>
              ) : null}

              <div className="flex flex-col gap-[length:var(--space-2)]">
                <Label htmlFor="reset-email">{t("email")}</Label>
                <Input
                  id="reset-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  defaultValue={verifyEmail}
                  placeholder={t("emailPlaceholder")}
                  className="h-10 text-[length:var(--text-md)]"
                />
              </div>

              <div className="pt-[length:var(--space-1)]">
                <Button type="submit" size="lg" className="h-10 w-full">
                  {t("resetPassword")}
                </Button>
              </div>
            </form>
          </div>
        )}

        <p className="mx-auto mt-[length:var(--space-8)] max-w-[34ch] text-center text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-4)]">
          <Link
            href="/login"
            className="text-[var(--fg-3)] underline underline-offset-[3px] transition-colors duration-[length:var(--dur-fast)] ease-[var(--ease-out-quart)] hover:text-[var(--fg-2)] motion-reduce:transition-none"
          >
            {t("backToSignIn")}
          </Link>
        </p>
      </div>
    </section>
  );
}
