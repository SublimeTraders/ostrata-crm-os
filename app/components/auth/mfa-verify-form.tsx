"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import {
  verifyTotpChallengeAction,
  type MfaActionState,
} from "@/app/[locale]/account/mfa/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const INITIAL_STATE: MfaActionState = {};

export function MfaVerifyForm({ nextPath }: { nextPath: string }) {
  const t = useTranslations("auth.mfa");
  const [state, formAction, pending] = useActionState(verifyTotpChallengeAction, INITIAL_STATE);

  const errorMessage =
    state.error === "invalid_code"
      ? t("errors.invalidCode")
      : state.error === "verify_failed"
        ? t("errors.verifyFailed")
        : state.error === "no_factor"
          ? t("errors.noFactor")
          : null;

  return (
    <form action={formAction} className="flex flex-col gap-[length:var(--space-6)]">
      <input type="hidden" name="next" value={nextPath} />

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="flex flex-col gap-[length:var(--space-2)]">
        <Label htmlFor="mfa-verify-code">{t("codeLabel")}</Label>
        <Input
          id="mfa-verify-code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          autoFocus
          placeholder={t("codePlaceholder")}
          className="h-10 font-mono text-[length:var(--text-md)] tracking-[0.3em]"
          disabled={pending}
        />
      </div>

      <Button type="submit" size="lg" className="h-10 w-full" disabled={pending}>
        {pending ? t("verifying") : t("verifySubmit")}
      </Button>
    </form>
  );
}
