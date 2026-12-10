"use client";

import { useTranslations } from "next-intl";

import { Button } from "@/components/ui/button";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";
import type { PilotChatThread } from "@/lib/operations/types";

type Props = {
  thread: PilotChatThread | null;
  onClose: () => void;
  onConfirm: () => void;
};

export function DeletePilotThreadDialog({ thread, onClose, onConfirm }: Props) {
  const t = useTranslations("operations");
  const tCommon = useTranslations("common");
  const dialogRef = useNativeDialog(Boolean(thread));

  const messageCount = thread?.messages.length ?? 0;
  const messagesSuffix =
    messageCount > 0
      ? messageCount === 1
        ? t("deleteThreadMessagesOne")
        : t("deleteThreadMessagesMany", { count: messageCount })
      : "";

  return (
    <dialog
      ref={dialogRef}
      className={NATIVE_DIALOG_CLASS}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {thread ? (
        <div className="flex flex-col gap-[length:var(--space-6)] p-[length:var(--space-7)]">
          <header className="flex flex-col gap-[length:var(--space-2)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              {t("deleteThreadTitle")}
            </h2>
            <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
              {t("deleteThreadBody", {
                title: thread.title,
                messages: messagesSuffix,
              })}
            </p>
          </header>

          <div className="flex flex-col-reverse gap-[length:var(--space-3)] sm:flex-row sm:justify-end">
            <Button type="button" variant="secondary" onClick={onClose}>
              {tCommon("cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={() => {
                onConfirm();
                onClose();
              }}
            >
              {t("deleteThreadConfirm")}
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
