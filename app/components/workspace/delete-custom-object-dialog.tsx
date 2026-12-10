"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import { deleteCustomObjectAction } from "@/app/[locale]/dashboard/(configure)/actions";
import { Button } from "@/components/ui/button";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";

export type DeleteCustomObjectDialogTarget = {
  id: string;
  name: string;
  recordCount: number;
};

type DeleteCustomObjectDialogProps = {
  target: DeleteCustomObjectDialogTarget | null;
  onClose: () => void;
};

const ERROR_KEYS = ["not_deletable", "not_found", "unauthorized", "unknown"] as const;
type ErrorKey = (typeof ERROR_KEYS)[number];

export function DeleteCustomObjectDialog({ target, onClose }: DeleteCustomObjectDialogProps) {
  const t = useTranslations("configure.dangerZone.deleteObject");
  const tCommon = useTranslations("common");
  const router = useRouter();
  const dialogRef = useNativeDialog(Boolean(target));
  const [error, setError] = React.useState<string | null>(null);
  const [pending, startTransition] = React.useTransition();

  // Reset stale errors whenever the dialog opens (render-time derived state).
  // Tracking null on close means reopening the same target also resets.
  const targetId = target?.id ?? null;
  const [lastTargetId, setLastTargetId] = React.useState<string | null>(null);
  if (targetId !== lastTargetId) {
    setLastTargetId(targetId);
    if (targetId) {
      setError(null);
    }
  }

  function errorMessage(code: string): string {
    if ((ERROR_KEYS as readonly string[]).includes(code)) {
      return t(`errors.${code as ErrorKey}`);
    }
    return t("errors.unknown");
  }

  const recordLabel =
    !target || target.recordCount === 1
      ? t("recordOne")
      : t("recordsMany", { count: target.recordCount.toLocaleString() });

  const nameMark = (chunks: React.ReactNode) => (
    <span className="font-medium text-[var(--fg-2)]">{chunks}</span>
  );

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
          className="flex w-full flex-col gap-[length:var(--space-6)] p-[length:var(--space-7)]"
          onSubmit={(event) => {
            event.preventDefault();
            if (pending) {
              return;
            }
            setError(null);
            startTransition(async () => {
              const result = await deleteCustomObjectAction({ schemaId: target.id });
              if (result.ok) {
                onClose();
                router.refresh();
                return;
              }
              setError(errorMessage(result.error));
            });
          }}
        >
          <header className="flex flex-col gap-[length:var(--space-2)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              {t("title")}
            </h2>
            <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
              {target.recordCount > 0
                ? t.rich("body", {
                    objectName: target.name,
                    recordLabel,
                    strong: nameMark,
                  })
                : t.rich("bodyNoRecords", {
                    objectName: target.name,
                    strong: nameMark,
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
              {tCommon("cancel")}
            </Button>
            <Button type="submit" variant="destructive" disabled={pending}>
              {pending ? t("deleting") : t("button")}
            </Button>
          </div>
        </form>
      ) : null}
    </dialog>
  );
}
