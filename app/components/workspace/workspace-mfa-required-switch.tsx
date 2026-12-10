"use client";

import * as React from "react";

import {
  disableWorkspaceMfaAction,
  enableWorkspaceMfaAction,
} from "@/app/[locale]/dashboard/(configure)/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useRouter } from "@/i18n/navigation";

export function WorkspaceMfaRequiredSwitch({
  initialChecked,
  requiresCode,
  label,
  description,
  errorMessage,
  invalidCodeMessage,
  disableCodeLabel,
  disableCodePlaceholder,
  disableConfirmLabel,
  disableCancelLabel,
}: {
  initialChecked: boolean;
  /** True when the acting admin has a verified TOTP factor (code needed to turn off). */
  requiresCode: boolean;
  label: string;
  description: string;
  errorMessage: string;
  invalidCodeMessage: string;
  disableCodeLabel: string;
  disableCodePlaceholder: string;
  disableConfirmLabel: string;
  disableCancelLabel: string;
}) {
  const router = useRouter();
  const [checked, setChecked] = React.useState(initialChecked);
  const [error, setError] = React.useState<"generic" | "invalid_code" | null>(null);
  const [confirmingOff, setConfirmingOff] = React.useState(false);
  const [code, setCode] = React.useState("");
  const [pending, startTransition] = React.useTransition();

  const disableMfa = (submittedCode: string) => {
    startTransition(async () => {
      const result = await disableWorkspaceMfaAction({ code: submittedCode });
      if (!result.ok) {
        setError(
          result.error === "invalid_code" || result.error === "verify_failed"
            ? "invalid_code"
            : "generic",
        );
        return;
      }
      setChecked(false);
      setConfirmingOff(false);
      setCode("");
    });
  };

  const enableMfa = () => {
    setChecked(true);
    startTransition(async () => {
      const result = await enableWorkspaceMfaAction();
      if (!result.ok) {
        setChecked(false);
        setError("generic");
        return;
      }
      if (result.requiresEnrollment) {
        router.push({
          pathname: "/account/mfa",
          query: { mode: "enroll", next: "/dashboard/settings" },
        });
      }
    });
  };

  return (
    <div className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] px-[length:var(--space-6)] py-[length:var(--space-5)]">
      <div className="flex items-center justify-between gap-[length:var(--space-6)]">
        <div className="min-w-0">
          <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
            {label}
          </p>
          <p className="mt-[length:var(--space-1)] max-w-[52ch] text-[length:var(--text-xs)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
            {description}
          </p>
          {error === "generic" ? (
            <p
              role="alert"
              className="mt-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--danger)]"
            >
              {errorMessage}
            </p>
          ) : null}
        </div>
        <Switch
          checked={checked}
          disabled={pending || confirmingOff}
          aria-label={label}
          onCheckedChange={(next) => {
            setError(null);
            if (next) {
              enableMfa();
              return;
            }
            if (requiresCode) {
              setConfirmingOff(true);
              return;
            }
            disableMfa("");
          }}
          className="shrink-0 focus-visible:shadow-[var(--shadow-focus)] data-[state=checked]:bg-[var(--accent)]"
        />
      </div>

      {confirmingOff ? (
        <form
          className="mt-[length:var(--space-5)] border-t border-[var(--border-1)] pt-[length:var(--space-5)]"
          onSubmit={(event) => {
            event.preventDefault();
            setError(null);
            disableMfa(code);
          }}
        >
          <label
            htmlFor="workspace-mfa-disable-code"
            className="block text-[length:var(--text-xs)] font-medium text-[var(--fg-2)]"
          >
            {disableCodeLabel}
          </label>
          <div className="mt-[length:var(--space-2)] flex flex-wrap items-center gap-[length:var(--space-3)]">
            <Input
              id="workspace-mfa-disable-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              required
              placeholder={disableCodePlaceholder}
              value={code}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
              disabled={pending}
              className="w-32 tracking-[0.2em]"
            />
            <Button type="submit" size="sm" disabled={pending || code.length !== 6}>
              {disableConfirmLabel}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={pending}
              onClick={() => {
                setConfirmingOff(false);
                setCode("");
                setError(null);
              }}
            >
              {disableCancelLabel}
            </Button>
          </div>
          {error === "invalid_code" ? (
            <p
              role="alert"
              className="mt-[length:var(--space-2)] text-[length:var(--text-xs)] text-[var(--danger)]"
            >
              {invalidCodeMessage}
            </p>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
