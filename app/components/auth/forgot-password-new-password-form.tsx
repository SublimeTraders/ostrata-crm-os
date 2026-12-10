"use client";

import { useTranslations } from "next-intl";
import * as React from "react";
import { useFormStatus } from "react-dom";

import { PasswordField, PasswordStrengthMeter } from "@/components/auth/password-input";
import { validatePasswordPair } from "@/lib/auth/sign-up-error";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";

const CLIENT_ERROR_CODES = [
  "password_length",
  "password_complexity",
  "password_mismatch",
] as const;

type ClientErrorCode = (typeof CLIENT_ERROR_CODES)[number];

function SubmitButton() {
  const t = useTranslations("auth");
  const { pending } = useFormStatus();

  return (
    <Button type="submit" size="lg" className="h-10 w-full" disabled={pending}>
      {pending ? t("updatingPassword") : t("resetPassword")}
    </Button>
  );
}

export function ForgotPasswordNewPasswordForm({
  errorMessage,
  locale,
}: {
  errorMessage: string | null;
  locale: string;
}) {
  const t = useTranslations("auth");
  const tErrors = useTranslations("auth.errors");

  const [password, setPassword] = React.useState("");
  const [passwordConfirm, setPasswordConfirm] = React.useState("");
  const [clientErrorCode, setClientErrorCode] = React.useState<string | null>(null);

  const displayError =
    clientErrorCode != null && CLIENT_ERROR_CODES.includes(clientErrorCode as ClientErrorCode)
      ? tErrors(clientErrorCode as ClientErrorCode)
      : errorMessage;

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    const validationError = validatePasswordPair(password, passwordConfirm);
    if (validationError) {
      event.preventDefault();
      setClientErrorCode(validationError);
      return;
    }
    setClientErrorCode(null);
  }

  return (
    <form
      action="/auth/password-reset/update"
      method="post"
      onSubmit={handleSubmit}
      className="flex flex-col gap-[length:var(--space-6)]"
    >
      <input type="hidden" name="locale" value={locale} />
      {displayError ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--danger)]"
        >
          {displayError}
        </div>
      ) : null}

      <div className="flex flex-col gap-[length:var(--space-2)]">
        <Label htmlFor="reset-password">{t("password")}</Label>
        <PasswordField
          id="reset-password"
          name="password"
          autoComplete="new-password"
          required
          value={password}
          onChange={(event) => setPassword(event.target.value)}
        />
        <PasswordStrengthMeter password={password} />
        <p className="text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-muted-foreground">
          {t("passwordHint")}
        </p>
      </div>

      <div className="flex flex-col gap-[length:var(--space-2)]">
        <Label htmlFor="reset-password-confirm">{t("confirmPassword")}</Label>
        <PasswordField
          id="reset-password-confirm"
          name="passwordConfirm"
          autoComplete="new-password"
          required
          value={passwordConfirm}
          onChange={(event) => setPasswordConfirm(event.target.value)}
        />
      </div>

      <div className="pt-[length:var(--space-1)]">
        <SubmitButton />
      </div>
    </form>
  );
}
