"use client";

import { Loader2 } from "lucide-react";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  createTelegramConnectLinkAction,
  disconnectUserTelegramAction,
  getUserTelegramStatusAction,
} from "@/app/[locale]/dashboard/(configure)/integrations/actions";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { PersonalConnectCard } from "@/components/workspace/personal-connect-card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

type PersonalTelegramConnectSectionProps = {
  botUsername: string | null;
  workspaceEnabled: boolean;
  configured: boolean;
};

export function PersonalTelegramConnectSection({
  botUsername,
  workspaceEnabled,
  configured,
}: PersonalTelegramConnectSectionProps) {
  const t = useTranslations("configure.pages.personalConnect.telegram");
  const tCommon = useTranslations("common");
  const { tourActive, activeStep, refreshLiveFacts } = useSetupGuide();
  const guideTelegram = tourActive && activeStep?.id === "telegram-personal";
  const [status, setStatus] = React.useState<"connected" | "disconnected" | "loading">(
    "loading",
  );
  const [telegramUsername, setTelegramUsername] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [disconnectConfirmOpen, setDisconnectConfirmOpen] = React.useState(false);

  const mountedRef = React.useRef(true);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const loadStatus = React.useCallback(async () => {
    const result = await getUserTelegramStatusAction();
    if (!mountedRef.current) return;
    setStatus(result.linked ? "connected" : "disconnected");
    setTelegramUsername(result.telegramUsername);
  }, []);

  React.useEffect(() => {
    queueMicrotask(() => {
      void loadStatus().catch(() => {
        /* Soft-nav may POST this action to another personal route; ignore abort noise. */
      });
    });
  }, [loadStatus]);

  async function handleConnect() {
    setPending(true);
    setError(null);
    const result = await createTelegramConnectLinkAction();
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    window.open(result.url, "_blank", "noopener,noreferrer");
    setBanner(t("connectBanner"));
    if (guideTelegram) refreshLiveFacts();
  }

  async function handleDisconnectConfirmed() {
    setPending(true);
    setError(null);
    const result = await disconnectUserTelegramAction();
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDisconnectConfirmOpen(false);
    setBanner(t("disconnectedBanner"));
    await loadStatus();
    if (guideTelegram) refreshLiveFacts();
  }

  const canConnect = configured && workspaceEnabled;
  const statusDetail =
    status === "connected" && telegramUsername
      ? `@${telegramUsername}${botUsername ? ` · ${t("botLabel", { username: botUsername })}` : ""}`
      : botUsername
        ? t("botLabel", { username: botUsername })
        : undefined;

  return (
    <PersonalConnectCard
      name={t("name")}
      logoSrc="/integrations/telegram.svg?v=2"
      description={t("description")}
      status={status}
      statusDetail={statusDetail}
    >
      {banner ? <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">{banner}</p> : null}
      {!configured ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("notConfigured")}</p>
      ) : !workspaceEnabled ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("workspaceDisabled")}</p>
      ) : null}
      {error ? <p className="text-[length:var(--text-sm)] text-[var(--danger)]">{error}</p> : null}
      <div className="flex flex-wrap gap-[length:var(--space-3)]">
        {status === "loading" ? (
          <div
            className="flex min-h-10 w-full items-center justify-center py-[length:var(--space-2)]"
            role="status"
            aria-label={tCommon("loading")}
          >
            <span className="flex size-9 items-center justify-center rounded-full bg-[var(--accent-soft)] ring-1 ring-[color-mix(in_oklch,var(--accent)_28%,transparent)]">
              <Loader2
                className="size-5 animate-spin text-[var(--accent)]"
                strokeWidth={2.25}
                aria-hidden
              />
            </span>
          </div>
        ) : status === "connected" ? (
          <>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending || !configured}
              data-setup-guide={
                guideTelegram ? "telegram-personal--disconnect" : undefined
              }
              onClick={() => setDisconnectConfirmOpen(true)}
            >
              {t("disconnect")}
            </Button>
            {botUsername ? (
              <Button asChild variant="outline" size="sm">
                <a
                  href={`https://t.me/${botUsername}`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {t("openBotChat")}
                </a>
              </Button>
            ) : null}
          </>
        ) : (
          <Button
            type="button"
            size="sm"
            disabled={pending || !canConnect}
            data-setup-guide={guideTelegram ? "telegram-personal--connect" : undefined}
            onClick={() => void handleConnect()}
          >
            {t("connect")}
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={disconnectConfirmOpen}
        title={t("disconnectConfirm")}
        description={null}
        confirmLabel={t("disconnect")}
        cancelLabel={tCommon("cancel")}
        pending={pending}
        onClose={() => {
          if (!pending) {
            setDisconnectConfirmOpen(false);
          }
        }}
        onConfirm={() => void handleDisconnectConfirmed()}
      />
    </PersonalConnectCard>
  );
}
