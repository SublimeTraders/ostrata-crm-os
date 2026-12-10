"use client";

import * as React from "react";

import { deletePlatformFeedbackTicketAction } from "@/app/[locale]/admin/feedback/actions";
import { Button } from "@/components/ui/button";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";
import { formatPlatformFeedbackIssueCode } from "@/lib/platform-feedback/issue-code";

export type DeletePlatformFeedbackTicketDialogTarget = {
  id: string;
  issueCode: string;
  subject: string;
};

type DeletePlatformFeedbackTicketDialogProps = {
  target: DeletePlatformFeedbackTicketDialogTarget | null;
  onClose: () => void;
  onDeleted?: () => void;
};

export function DeletePlatformFeedbackTicketDialog({
  target,
  onClose,
  onDeleted,
}: DeletePlatformFeedbackTicketDialogProps) {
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
              const result = await deletePlatformFeedbackTicketAction(target.id);
              if (!result.ok) {
                setError(result.error);
                return;
              }
              onDeleted?.();
              onClose();
            });
          }}
        >
          <header className="flex flex-col gap-[length:var(--space-2)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              Delete ticket?
            </h2>
            <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
              This permanently deletes{" "}
              <span className="font-medium text-[var(--fg-2)]">
                {formatPlatformFeedbackIssueCode(target.issueCode)}
              </span>{" "}
              <span className="font-medium text-[var(--fg-2)]">{target.subject}</span>
              {", including any screenshot attachment. This cannot be undone."}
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
              Cancel
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? "Deleting…" : "Delete ticket"}
            </Button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
