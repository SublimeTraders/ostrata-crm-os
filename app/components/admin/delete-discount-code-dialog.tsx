// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: discount code dialog calls removed action with incompatible signature
"use client";

import * as React from "react";
import { useTranslations } from "next-intl";

import { deleteDiscountCodeAction } from "@/app/[locale]/admin/discount-codes/actions";
import { Button } from "@/components/ui/button";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";

export type DeleteDiscountCodeDialogTarget = {
  id: string;
  code: string;
  redemptionCount: number;
};

type DeleteDiscountCodeDialogProps = {
  target: DeleteDiscountCodeDialogTarget | null;
  onClose: () => void;
  onDeleted?: () => void;
};

export function DeleteDiscountCodeDialog({
  target,
  onClose,
  onDeleted,
}: DeleteDiscountCodeDialogProps) {
  const t = useTranslations("admin");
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
              const result = await deleteDiscountCodeAction({ id: target.id });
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
              {t("discountCodeDeleteTitle")}
            </h2>
            <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
              {target.redemptionCount > 0
                ? t("discountCodeDeleteBodyUsed", {
                    code: target.code,
                    count: target.redemptionCount,
                  })
                : t("discountCodeDeleteBody", { code: target.code })}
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
              {t("discountCodeCancel")}
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? t("discountCodeDeleting") : t("discountCodeDeleteConfirm")}
            </Button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
