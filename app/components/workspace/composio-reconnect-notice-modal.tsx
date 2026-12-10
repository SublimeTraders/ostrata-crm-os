"use client";

import { useTranslations } from "next-intl";
import * as React from "react";

import {
  dismissComposioReconnectNoticeAction,
  type ComposioReconnectNoticeState,
} from "@/app/[locale]/dashboard/composio-reconnect-actions";
import { Button } from "@/components/ui/button";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";
import { Link } from "@/i18n/navigation";

type Props = {
  initial: ComposioReconnectNoticeState;
};

export function ComposioReconnectNoticeModal({ initial }: Props) {
  const t = useTranslations("composioReconnectNotice");
  const [open, setOpen] = React.useState(initial.show);
  const [pending, setPending] = React.useState(false);
  const dialogRef = useNativeDialog(open);

  async function handleDismiss() {
    if (pending) return;
    setPending(true);
    const result = await dismissComposioReconnectNoticeAction();
    setPending(false);
    if (!result.ok) return;
    setOpen(false);
  }

  if (!initial.show && !open) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      className={NATIVE_DIALOG_CLASS}
      data-testid="composio-reconnect-notice"
      onClose={() => {
        /* require explicit dismiss so the notice is acknowledged */
      }}
      onCancel={(event) => {
        event.preventDefault();
      }}
    >
      {open ? (
        <div className="flex w-full flex-col gap-[length:var(--space-6)] p-[length:var(--space-7)]">
          <header className="flex flex-col gap-[length:var(--space-2)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              {t("title")}
            </h2>
            <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
              {t("body")}
            </p>
          </header>

          <ul className="grid gap-[length:var(--space-2)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
            <li>{t("personalStep")}</li>
            {initial.isWorkspaceAdmin ? <li>{t("adminDriveStep")}</li> : null}
            <li>{t("whyStep")}</li>
          </ul>

          <div className="flex flex-wrap items-center justify-end gap-[length:var(--space-2)]">
            <Button asChild variant="secondary" size="sm">
              <Link href="/dashboard/personal/connect" onClick={() => void handleDismiss()}>
                {t("goConnect")}
              </Link>
            </Button>
            {initial.isWorkspaceAdmin ? (
              <Button asChild variant="secondary" size="sm">
                <Link
                  href="/dashboard/integrations/google"
                  onClick={() => void handleDismiss()}
                >
                  {t("goDrive")}
                </Link>
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              disabled={pending}
              data-testid="composio-reconnect-dismiss"
              onClick={() => void handleDismiss()}
            >
              {t("gotIt")}
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}
