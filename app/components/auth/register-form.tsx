"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { useFormStatus } from "react-dom";

import { signUpWithPassword } from "@/app/[locale]/register/actions";
import { PasswordField, PasswordStrengthMeter } from "@/components/auth/password-input";
import { reportInscriptionConversion } from "@/lib/analytics/google-ads";
import { validatePasswordPair } from "@/lib/auth/sign-up-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Link } from "@/i18n/navigation";

const CLIENT_ERROR_CODES = [
  "password_length",
  "password_complexity",
  "password_mismatch",
] as const;

type ClientErrorCode = (typeof CLIENT_ERROR_CODES)[number];

export type RegisterFormInitialValues = {
  firstName?: string;
  lastName?: string;
  email?: string;
};

function focusTermsError() {
  const errorEl = document.getElementById("register-terms-error");
  const checkbox = document.getElementById("register-accept-terms");
  errorEl?.scrollIntoView({ behavior: "smooth", block: "center" });
  if (checkbox instanceof HTMLInputElement) {
    checkbox.focus({ preventScroll: true });
  }
}

export function RegisterForm({
  errorMessage,
  errorCode,
  initialValues,
  termsAccepted = true,
  termsGateError = false,
  onTermsAcceptedChange,
  onTermsGateFail,
}: {
  errorMessage: string | null;
  errorCode?: string;
  initialValues?: RegisterFormInitialValues;
  /** When false, submit is blocked client-side (checkbox above create button). */
  termsAccepted?: boolean;
  termsGateError?: boolean;
  onTermsAcceptedChange?: (accepted: boolean) => void;
  onTermsGateFail?: () => void;
}) {
  const t = useTranslations("auth");
  const tErrors = useTranslations("auth.errors");

  const [firstName, setFirstName] = React.useState(initialValues?.firstName ?? "");
  const [lastName, setLastName] = React.useState(initialValues?.lastName ?? "");
  const [email, setEmail] = React.useState(initialValues?.email ?? "");
  const [password, setPassword] = React.useState("");
  const [passwordConfirm, setPasswordConfirm] = React.useState("");
  const [clientErrorCode, setClientErrorCode] = React.useState<string | null>(null);

  const showTermsError = termsGateError || errorCode === "terms_required";
  const displayErrorCode = clientErrorCode ?? errorCode;
  const displayErrorMessage =
    clientErrorCode != null && CLIENT_ERROR_CODES.includes(clientErrorCode as ClientErrorCode)
      ? tErrors(clientErrorCode as ClientErrorCode)
      : errorMessage;

  React.useEffect(() => {
    if (!showTermsError) return;
    // Wait a frame so the error node is in the DOM (esp. after Google submit).
    const id = window.requestAnimationFrame(() => focusTermsError());
    return () => window.cancelAnimationFrame(id);
  }, [showTermsError]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    if (!termsAccepted) {
      event.preventDefault();
      onTermsGateFail?.();
      return;
    }
    const passwordError = validatePasswordPair(password, passwordConfirm);
    if (passwordError) {
      event.preventDefault();
      setClientErrorCode(passwordError);
      return;
    }
    setClientErrorCode(null);
    reportInscriptionConversion();
  };

  return (
    <form
      action={signUpWithPassword}
      onSubmit={handleSubmit}
      className="flex flex-col gap-[length:var(--space-3)]"
    >
      <input type="hidden" name="acceptTerms" value={termsAccepted ? "1" : ""} />
      {displayErrorMessage ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-2)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--danger)]"
        >
          {displayErrorCode === "exists" ? (
            <>
              {displayErrorMessage}{" "}
              <Link
                href="/login"
                className="font-medium underline underline-offset-[3px]"
              >
                {t("signIn")}
              </Link>
            </>
          ) : displayErrorCode === "rate_limit" ? (
            <>
              {displayErrorMessage}{" "}
              <Link
                href="/login"
                className="font-medium underline underline-offset-[3px]"
              >
                {t("signIn")}
              </Link>
            </>
          ) : (
            displayErrorMessage
          )}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-[length:var(--space-3)] sm:grid-cols-2 sm:gap-[length:var(--space-3)]">
        <div className="flex flex-col gap-[length:var(--space-1)]">
          <Label htmlFor="register-first-name" className="text-[length:var(--text-xs)]">
            {t("firstName")}
          </Label>
          <Input
            id="register-first-name"
            name="firstName"
            type="text"
            autoComplete="given-name"
            required
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            className="h-9 text-[length:var(--text-sm)]"
          />
        </div>
        <div className="flex flex-col gap-[length:var(--space-1)]">
          <Label htmlFor="register-last-name" className="text-[length:var(--text-xs)]">
            {t("lastName")}
          </Label>
          <Input
            id="register-last-name"
            name="lastName"
            type="text"
            autoComplete="family-name"
            required
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            className="h-9 text-[length:var(--text-sm)]"
          />
        </div>
      </div>

      <div className="flex flex-col gap-[length:var(--space-1)]">
        <Label htmlFor="register-email" className="text-[length:var(--text-xs)]">
          {t("email")}
        </Label>
        <Input
          id="register-email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder={t("emailPlaceholder")}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-9 text-[length:var(--text-sm)]"
        />
      </div>

      <div className="flex flex-col gap-[length:var(--space-1)]">
        <Label htmlFor="register-password" className="text-[length:var(--text-xs)]">
          {t("password")}
        </Label>
        <PasswordField
          id="register-password"
          name="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            if (clientErrorCode) {
              setClientErrorCode(null);
            }
          }}
          className="h-9 text-[length:var(--text-sm)]"
        />
        <PasswordStrengthMeter password={password} />
        <p className="text-[length:var(--text-2xs)] leading-snug text-[var(--fg-4)]">
          {t("passwordHint")}
        </p>
      </div>

      <div className="flex flex-col gap-[length:var(--space-1)]">
        <Label htmlFor="register-password-confirm" className="text-[length:var(--text-xs)]">
          {t("confirmPassword")}
        </Label>
        <PasswordField
          id="register-password-confirm"
          name="passwordConfirm"
          autoComplete="new-password"
          required
          minLength={8}
          value={passwordConfirm}
          onChange={(event) => {
            setPasswordConfirm(event.target.value);
            if (clientErrorCode) {
              setClientErrorCode(null);
            }
          }}
          className="h-9 text-[length:var(--text-sm)]"
        />
      </div>

      <div className="mt-[length:var(--space-1)] flex flex-col gap-[length:var(--space-2)]">
        <div className="flex items-start gap-[length:var(--space-2)]">
          <input
            id="register-accept-terms"
            type="checkbox"
            checked={termsAccepted}
            onChange={(event) => onTermsAcceptedChange?.(event.target.checked)}
            className="mt-0.5 size-4 shrink-0 rounded-[length:var(--radius-xs)] border border-[var(--border-2)] accent-[var(--accent)]"
            aria-invalid={showTermsError}
            aria-describedby={showTermsError ? "register-terms-error" : undefined}
          />
          <Label
            htmlFor="register-accept-terms"
            className="text-[length:var(--text-xs)] font-normal leading-snug text-[var(--fg-3)]"
          >
            {t.rich("acceptTerms", {
              terms: (chunks) => (
                <Link
                  href="/terms"
                  className="font-medium text-[var(--fg-2)] underline underline-offset-[3px]"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {chunks}
                </Link>
              ),
              privacy: (chunks) => (
                <Link
                  href="/privacy"
                  className="font-medium text-[var(--fg-2)] underline underline-offset-[3px]"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {chunks}
                </Link>
              ),
            })}
          </Label>
        </div>

        {showTermsError ? (
          <p
            id="register-terms-error"
            role="alert"
            tabIndex={-1}
            className="text-[length:var(--text-xs)] leading-snug text-[var(--danger)] outline-none"
          >
            {tErrors("terms_required")}
          </p>
        ) : null}

        <RegisterSubmitButton />
      </div>
    </form>
  );
}

function RegisterSubmitButton() {
  const { pending } = useFormStatus();
  const t = useTranslations("auth");

  return (
    <Button type="submit" size="lg" className="h-9 w-full" disabled={pending}>
      {pending ? t("creatingAccount") : t("createAccount")}
    </Button>
  );
}
