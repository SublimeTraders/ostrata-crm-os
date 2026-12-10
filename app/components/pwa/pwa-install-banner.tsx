"use client";

import { Check, Download, Loader2, Share, SquarePlus } from "lucide-react";
import { useTranslations } from "next-intl";

import { useOptionalPwaInstall } from "@/components/pwa/pwa-install-provider";
import { Button } from "@/components/ui/button";
import {
  NATIVE_DIALOG_CLASS,
  useNativeDialog,
} from "@/components/ui/native-dialog";
import { cn } from "@/lib/utils";

/** Modal UI for PWA install (Chrome + iOS). Driven by PwaInstallProvider. */
export function PwaInstallBanner() {
  const t = useTranslations("pwa");
  const install = useOptionalPwaInstall();
  const open = Boolean(install?.open);
  const dialogRef = useNativeDialog(open);

  if (!install) {
    return null;
  }

  const { surface, step, busy, dismiss, markIosInstalled, installChrome } =
    install;

  return (
    <dialog
      ref={dialogRef}
      className={cn(
        NATIVE_DIALOG_CLASS,
        "backdrop:bg-[oklch(0.08_0.01_240/0.45)] backdrop:backdrop-blur-[6px]",
      )}
      onClose={() => {
        if (!busy && step !== "success") {
          dismiss();
        }
      }}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy && step !== "success") {
          dismiss();
        }
      }}
      aria-labelledby="pwa-install-title"
      aria-busy={busy || undefined}
    >
      {open ? (
        <div className="flex w-full flex-col gap-[length:var(--space-6)] p-[length:var(--space-7)]">
          {step === "offer" && surface === "chrome" ? (
            <>
              <header className="flex items-start gap-[length:var(--space-4)]">
                <span
                  className="flex size-11 shrink-0 items-center justify-center rounded-[length:var(--radius-md)] bg-[var(--accent)] text-[var(--accent-fg)] shadow-[var(--shadow-1)]"
                  aria-hidden
                >
                  <Download className="size-5" />
                </span>
                <div className="min-w-0 space-y-[length:var(--space-2)]">
                  <h2
                    id="pwa-install-title"
                    className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]"
                  >
                    {t("installTitle")}
                  </h2>
                  <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
                    {t("installBanner")}
                  </p>
                </div>
              </header>

              <div className="flex flex-col-reverse gap-[length:var(--space-3)] sm:flex-row sm:justify-end">
                <Button type="button" variant="secondary" onClick={dismiss}>
                  {t("notNow")}
                </Button>
                <Button type="button" onClick={() => void installChrome()}>
                  {t("install")}
                </Button>
              </div>
            </>
          ) : null}

          {step === "offer" && surface === "ios" ? (
            <>
              <header className="flex items-start gap-[length:var(--space-4)]">
                <span
                  className="flex size-11 shrink-0 items-center justify-center rounded-[length:var(--radius-md)] bg-[var(--accent)] text-[var(--accent-fg)] shadow-[var(--shadow-1)]"
                  aria-hidden
                >
                  <Download className="size-5" />
                </span>
                <div className="min-w-0 space-y-[length:var(--space-2)]">
                  <h2
                    id="pwa-install-title"
                    className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]"
                  >
                    {t("iosTitle")}
                  </h2>
                  <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
                    {t("iosBanner")}
                  </p>
                </div>
              </header>

              <ol className="space-y-[length:var(--space-3)] rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-2)] p-[length:var(--space-4)]">
                <li className="flex items-start gap-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
                  <span
                    className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[length:var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    aria-hidden
                  >
                    <Share className="size-3.5" />
                  </span>
                  <span>{t("iosStepShare")}</span>
                </li>
                <li className="flex items-start gap-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
                  <span
                    className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[length:var(--radius-sm)] bg-[var(--accent-soft)] text-[var(--accent)]"
                    aria-hidden
                  >
                    <SquarePlus className="size-3.5" />
                  </span>
                  <span>{t("iosStepAdd")}</span>
                </li>
                <li className="flex items-start gap-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
                  <span
                    className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-[length:var(--radius-sm)] bg-[var(--accent-soft)] text-[length:var(--text-xs)] font-semibold text-[var(--accent)]"
                    aria-hidden
                  >
                    3
                  </span>
                  <span>{t("iosStepOpen")}</span>
                </li>
              </ol>

              <div className="flex flex-col-reverse gap-[length:var(--space-3)] sm:flex-row sm:justify-end">
                <Button type="button" variant="secondary" onClick={dismiss}>
                  {t("notNow")}
                </Button>
                <Button type="button" onClick={markIosInstalled}>
                  {t("iosDone")}
                </Button>
              </div>
            </>
          ) : null}

          {step === "offer" && surface === "unavailable" ? (
            <>
              <header className="flex items-start gap-[length:var(--space-4)]">
                <span
                  className="flex size-11 shrink-0 items-center justify-center rounded-[length:var(--radius-md)] bg-[var(--accent)] text-[var(--accent-fg)] shadow-[var(--shadow-1)]"
                  aria-hidden
                >
                  <Download className="size-5" />
                </span>
                <div className="min-w-0 space-y-[length:var(--space-2)]">
                  <h2
                    id="pwa-install-title"
                    className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]"
                  >
                    {t("unavailableTitle")}
                  </h2>
                  <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
                    {t("unavailableBanner")}
                  </p>
                </div>
              </header>

              <div className="flex justify-end">
                <Button type="button" onClick={dismiss}>
                  {t("unavailableClose")}
                </Button>
              </div>
            </>
          ) : null}

          {step === "confirm" ? (
            <header className="flex items-start gap-[length:var(--space-4)]">
              <span
                className="flex size-11 shrink-0 items-center justify-center rounded-[length:var(--radius-md)] border border-[var(--accent-ring)] bg-[var(--accent-soft)] text-[var(--accent)]"
                aria-hidden
              >
                <Loader2 className="size-5 animate-spin" />
              </span>
              <div className="min-w-0 space-y-[length:var(--space-2)]">
                <h2
                  id="pwa-install-title"
                  className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]"
                >
                  {t("confirmTitle")}
                </h2>
                <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
                  {t("confirmBanner")}
                </p>
              </div>
            </header>
          ) : null}

          {step === "success" ? (
            <header className="flex items-start gap-[length:var(--space-4)]">
              <span
                className="flex size-11 shrink-0 items-center justify-center rounded-[length:var(--radius-md)] bg-[var(--success)] text-[var(--accent-fg)] shadow-[var(--shadow-1)]"
                aria-hidden
              >
                <Check className="size-5" />
              </span>
              <div className="min-w-0 space-y-[length:var(--space-2)]">
                <h2
                  id="pwa-install-title"
                  className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]"
                >
                  {t("successTitle")}
                </h2>
                <p className="text-[length:var(--text-sm)] leading-[var(--lh-normal)] text-[var(--fg-3)]">
                  {t("successBanner")}
                </p>
              </div>
            </header>
          ) : null}
        </div>
      ) : null}
    </dialog>
  );
}
