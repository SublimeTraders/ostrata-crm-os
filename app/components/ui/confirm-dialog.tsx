"use client";

import { useTranslations } from "next-intl";
import { type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  /** Defaults to true (red confirm). Set false for non-destructive actions. */
  destructive?: boolean;
  pending?: boolean;
  onClose: () => void;
  onConfirm: () => void;
};

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  destructive = true,
  pending = false,
  onClose,
  onConfirm,
}: ConfirmDialogProps) {
  const tCommon = useTranslations("common");
  const resolvedCancelLabel = cancelLabel ?? tCommon("cancel");
  const resolvedConfirmLabel = confirmLabel ?? tCommon("confirm");
  const dialogRef = useNativeDialog(open);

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
      {open ? (
        <div className="flex w-full flex-col gap-[length:var(--space-6)] p-[length:var(--space-7)]">
          <header className="flex flex-col gap-[length:var(--space-2)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              {title}
            </h2>
            <div className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
              {description}
            </div>
          </header>

          <div className="flex flex-col-reverse gap-[length:var(--space-3)] sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>
              {resolvedCancelLabel}
            </Button>
            <Button
              type="button"
              variant={destructive ? "destructive" : "default"}
              disabled={pending}
              onClick={() => {
                onConfirm();
              }}
            >
              {pending ? `${resolvedConfirmLabel}…` : resolvedConfirmLabel}
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
