"use client";

import * as React from "react";

import { resetPlatformUserMfa } from "@/app/[locale]/admin/account-actions";
import { Button } from "@/components/ui/button";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";

export type ResetUserMfaDialogTarget = {
  id: string;
  email: string | null;
  displayName: string;
  isSelf: boolean;
};

const ERROR_MESSAGES: Record<string, string> = {
  not_found: "That account no longer exists.",
  no_factors: "This user has no TOTP factors to reset.",
  unknown: "Could not reset MFA. Try again.",
};

type ResetUserMfaDialogProps = {
  target: ResetUserMfaDialogTarget | null;
  onClose: () => void;
};

export function ResetUserMfaDialog({ target, onClose }: ResetUserMfaDialogProps) {
  const dialogRef = useNativeDialog(Boolean(target));
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  const targetId = target?.id ?? null;
  const [lastTargetId, setLastTargetId] = React.useState<string | null>(null);
  if (targetId !== lastTargetId) {
    setLastTargetId(targetId);
    if (targetId) {
      setError(null);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className={NATIVE_DIALOG_CLASS}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        if (!pending) {
          onClose();
        }
      }}
    >
      {target ? (
        <form
          className="flex flex-col gap-[length:var(--space-6)] p-[length:var(--space-7)]"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending) {
              return;
            }
            setError(null);
            startTransition(async () => {
              const result = await resetPlatformUserMfa(target.id);
              if (result.ok) {
                onClose();
                return;
              }
              setError(ERROR_MESSAGES[result.error] ?? ERROR_MESSAGES.unknown);
            });
          }}
        >
          <header className="flex flex-col gap-[length:var(--space-2)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold text-foreground">
              Reset authenticator MFA?
            </h2>
            <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-muted-foreground">
              Removes all TOTP factors for{" "}
              <span className="font-medium text-foreground">
                {target.displayName}
                {target.email ? ` (${target.email})` : ""}
              </span>
              . They must set up an authenticator again before accessing platform or workspace
              admin areas.
            </p>
            {target.isSelf ? (
              <p className="text-[length:var(--text-sm)] text-[var(--warning)]">
                You are resetting your own MFA. Active sessions may be signed out; you will
                re-enroll on next admin access.
              </p>
            ) : null}
          </header>

          {error ? (
            <div
              role="alert"
              className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
            >
              {error}
            </div>
          ) : null}

          <div className="flex flex-wrap justify-end gap-[length:var(--space-3)]">
            <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Resetting…" : "Reset MFA"}
            </Button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
