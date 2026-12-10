"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { cancelMyPlatformFeedbackTicketAction } from "@/app/[locale]/dashboard/operations/submit-platform-feedback-actions";
import { Button } from "@/components/ui/button";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";
import { formatPlatformFeedbackIssueCode } from "@/lib/platform-feedback/issue-code";

export type CancelPlatformFeedbackTicketDialogTarget = {
  id: string;
  issueCode: string;
  subject: string;
};

type CancelPlatformFeedbackTicketDialogProps = {
  target: CancelPlatformFeedbackTicketDialogTarget | null;
  onClose: () => void;
  onCancelled?: () => void;
};

export function CancelPlatformFeedbackTicketDialog({
  target,
  onClose,
  onCancelled,
}: CancelPlatformFeedbackTicketDialogProps) {
  const t = useTranslations("feedback");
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
              const result = await cancelMyPlatformFeedbackTicketAction(target.id);
              if (!result.ok) {
                setError(result.error);
                return;
              }
              onCancelled?.();
              onClose();
            });
          }}
        >
          <header className="flex flex-col gap-[length:var(--space-2)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              {t("cancelTitle")}
            </h2>
            <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
              {t("cancelBody", {
                issueCode: formatPlatformFeedbackIssueCode(target.issueCode),
                subject: target.subject,
              })}
            </p>
          </header>

          {error ? (
            <p
              role="alert"
              className="rounded-[length:var(--radius-sm)] border border-[color-mix(in_oklch,var(--danger)_45%,var(--border-1))] bg-[color-mix(in_oklch,var(--danger)_10%,var(--surface-2))] px-[length:var(--space-3)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--danger)]"
            >
              {error}
            </p>
          ) : null}

          <div className="flex flex-col-reverse gap-[length:var(--space-3)] sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
              {t("keepRequest")}
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? t("cancelling") : t("cancelRequest")}
            </Button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
