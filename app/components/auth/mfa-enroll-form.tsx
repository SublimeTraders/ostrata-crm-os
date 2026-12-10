"use client";

import { useActionState } from "react";
import { useTranslations } from "next-intl";

import {
  verifyTotpEnrollmentAction,
  type MfaActionState,
} from "@/app/[locale]/account/mfa/actions";
import type { TotpEnrollmentPayload } from "@/lib/auth/mfa-client";
import { mapMfaEnrollErrorKey } from "@/lib/auth/mfa-enroll-errors";
import { TOTP_QR_DISPLAY_PX, totpQrImageSrc } from "@/lib/auth/totp-qr-display";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const INITIAL_STATE: MfaActionState = {};

function resolveActionError(
  t: ReturnType<typeof useTranslations<"auth.mfa">>,
  state: MfaActionState,
  enrollError: string | null,
): string | null {
  if (state.error === "invalid_code") {
    return t("errors.invalidCode");
  }
  if (state.error === "verify_failed") {
    return t("errors.verifyFailed");
  }
  if (state.error === "no_factor") {
    return t("errors.noFactor");
  }
  if (enrollError === "missing_enrollment_payload") {
    return t("errors.enrollFailed");
  }
  const enrollKey = mapMfaEnrollErrorKey(enrollError);
  if (enrollKey) {
    return t(`errors.${enrollKey}`);
  }
  if (enrollError) {
    return enrollError;
  }
  return null;
}

export function MfaEnrollForm({
  nextPath,
  enrollment,
  enrollError,
}: {
  nextPath: string;
  enrollment: TotpEnrollmentPayload | null;
  enrollError: string | null;
}) {
  const t = useTranslations("auth.mfa");
  const [state, formAction, pending] = useActionState(verifyTotpEnrollmentAction, INITIAL_STATE);
  const errorMessage = resolveActionError(t, state, enrollError);

  if (!enrollment) {
    return (
      <div className="flex flex-col gap-[length:var(--space-4)]">
        {errorMessage ? (
          <div
            role="alert"
            className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
          >
            {errorMessage}
          </div>
        ) : null}
        <Button type="button" variant="secondary" size="lg" className="h-10 w-full" onClick={() => window.location.reload()}>
          {t("retryEnroll")}
        </Button>
      </div>
    );
  }

  return (
    <form action={formAction} className="flex flex-col gap-[length:var(--space-6)]">
      <input type="hidden" name="factorId" value={enrollment.factorId} />
      <input type="hidden" name="next" value={nextPath} />

      <div className="mx-auto rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-white p-[length:var(--space-4)]">
        <img
          src={totpQrImageSrc(enrollment.qrCode)}
          alt={t("qrAlt")}
          width={TOTP_QR_DISPLAY_PX}
          height={TOTP_QR_DISPLAY_PX}
          className="mx-auto"
          style={{ imageRendering: "pixelated" }}
        />
      </div>

      <div className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-3)] py-[length:var(--space-3)]">
        <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">{t("manualEntry")}</p>
        <p className="mt-[length:var(--space-1)] break-all font-mono text-[length:var(--text-sm)]">
          {enrollment.secret}
        </p>
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
        >
          {errorMessage}
        </div>
      ) : null}

      <div className="flex flex-col gap-[length:var(--space-2)]">
        <Label htmlFor="mfa-enroll-code">{t("codeLabel")}</Label>
        <Input
          id="mfa-enroll-code"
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
        {pending ? t("verifying") : t("enrollSubmit")}
      </Button>
    </form>
  );
}
