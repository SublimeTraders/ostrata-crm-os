"use client";

import { Loader2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  disconnectUserComposioConnectionAction,
  getComposioConfiguredAction,
  listUserComposioConnectionsAction,
  setPrimaryUserComposioConnectionAction,
} from "@/app/[locale]/dashboard/(configure)/integrations/composio-actions";
import {
  parseProGateReason,
  useSubscribeProGate,
} from "@/components/billing/use-subscribe-pro-gate";
import { IntegrationConnectionStatus } from "@/components/workspace/integration-connection-status";
import { PersonalConnectCard } from "@/components/workspace/personal-connect-card";
import {
  ROW_ACTIONS_MENU_DANGER_ITEM_CLASS,
  ROW_ACTIONS_MENU_ITEM_CLASS,
  RowActionsMenu,
} from "@/components/workspace/row-actions-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";
import type { ComposioPersonalToolkit } from "@/lib/integrations/composio/env";
import type { UserComposioConnection } from "@/lib/integrations/composio/user-connections";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import { cn } from "@/lib/utils";

const TOOLKITS: {
  toolkit: ComposioPersonalToolkit;
  logoSrc: string;
}[] = [
  { toolkit: "gmail", logoSrc: "/integrations/gmail.svg?v=3" },
  { toolkit: "googlecalendar", logoSrc: "/integrations/google-calendar.svg?v=2" },
  { toolkit: "outlook", logoSrc: "/integrations/outlook.svg?v=2" },
];

function connectHref(toolkit: ComposioPersonalToolkit): string {
  return `/api/integrations/composio/connect?toolkit=${toolkit}`;
}

type PersonalComposioConnectionsSectionProps = {
  isWorkspaceAdmin?: boolean;
  monthlyAmountCents?: number;
  yearlyDiscountPercent?: number;
  currency?: string;
};

function accountLabel(row: UserComposioConnection): string {
  return (
    row.accountEmail ?? row.accountLabel ?? row.composioConnectedAccountId
  );
}

function DetailRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="grid min-w-0 gap-0.5">
      <dt className="text-[length:var(--text-xs)] text-[var(--fg-3)]">{label}</dt>
      <dd className="min-w-0 break-all text-[length:var(--text-sm)] text-[var(--fg-1)]">
        {value}
      </dd>
    </div>
  );
}

function AccountDetailsDialog({
  account,
  onClose,
}: {
  account: UserComposioConnection | null;
  onClose: () => void;
}) {
  const t = useTranslations("configure.pages.personalConnect.composio");
  const tCommon = useTranslations("common");
  const open = Boolean(account);
  const dialogRef = useNativeDialog(open);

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
      {account ? (
        <div className="flex w-full flex-col gap-[length:var(--space-6)] p-[length:var(--space-7)]">
          <header className="flex flex-col gap-[length:var(--space-2)]">
            <h2 className="text-[length:var(--text-lg)] font-semibold tracking-[var(--tracking-snug)] text-[var(--fg-1)]">
              {t("accountDetailsTitle")}
            </h2>
            <p className="break-all text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
              {account.accountEmail ?? accountLabel(account)}
            </p>
          </header>

          <dl className="grid min-w-0 gap-[length:var(--space-4)]">
            {account.accountEmail ? (
              <DetailRow label={t("detailEmail")} value={account.accountEmail} />
            ) : null}
            {account.accountLabel &&
            account.accountLabel !== account.accountEmail ? (
              <DetailRow label={t("detailLabel")} value={account.accountLabel} />
            ) : null}
            <DetailRow
              label={t("detailService")}
              value={t(`toolkits.${account.toolkit}`)}
            />
            <DetailRow
              label={t("detailStatus")}
              value={<IntegrationConnectionStatus status="connected" />}
            />
            <DetailRow
              label={t("detailPrimary")}
              value={account.isPrimary ? t("detailPrimaryYes") : t("detailPrimaryNo")}
            />
            <DetailRow
              label={t("detailConnectedAt")}
              value={formatSchemaDate(account.connectedAt)}
            />
            <DetailRow
              label={t("detailConnectionId")}
              value={account.composioConnectedAccountId}
            />
            {account.lastError ? (
              <DetailRow label={t("detailLastError")} value={account.lastError} />
            ) : null}
          </dl>

          <div className="flex justify-end">
            <Button type="button" variant="secondary" onClick={onClose}>
              {tCommon("close")}
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

export function PersonalComposioConnectionsSection({
  isWorkspaceAdmin = false,
  monthlyAmountCents = 0,
  yearlyDiscountPercent,
  currency = "eur",
}: PersonalComposioConnectionsSectionProps = {}) {
  const t = useTranslations("configure.pages.personalConnect.composio");
  const tCommon = useTranslations("common");
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const [configured, setConfigured] = React.useState(false);
  const [connections, setConnections] = React.useState<UserComposioConnection[]>(
    [],
  );
  const [loading, setLoading] = React.useState(true);
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<string | null>(null);
  const [disconnectId, setDisconnectId] = React.useState<string | null>(null);
  const [detailAccount, setDetailAccount] =
    React.useState<UserComposioConnection | null>(null);
  const handledQueryRef = React.useRef<string | null>(null);
  const { openGate, modal: proModal } = useSubscribeProGate({
    isWorkspaceAdmin,
    monthlyAmountCents,
    yearlyDiscountPercent,
    currency,
    returnPath: "/dashboard/personal/connect",
  });

  const clearComposioQueryParams = React.useCallback(() => {
    const params = new URLSearchParams(searchParams.toString());
    let changed = false;
    for (const key of ["composio_connected", "composio_error", "pro_reason"] as const) {
      if (params.has(key)) {
        params.delete(key);
        changed = true;
      }
    }
    if (!changed) return;
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, router, searchParams]);

  const load = React.useCallback(async () => {
    try {
      const [isConfigured, rows] = await Promise.all([
        getComposioConfiguredAction(),
        listUserComposioConnectionsAction(),
      ]);
      setConfigured(isConfigured);
      setConnections(rows);
    } catch {
      /* ignore soft-nav abort */
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  const connectedToolkit = searchParams.get("composio_connected");
  const composioError = searchParams.get("composio_error");
  const proReason = parseProGateReason(searchParams.get("pro_reason"));
  const queryFingerprint = `${connectedToolkit ?? ""}|${composioError ?? ""}|${proReason ?? ""}`;

  React.useEffect(() => {
    if (!connectedToolkit && !composioError) return;
    // One-shot: clearing the URL must not re-open the PRO modal on every render.
    if (handledQueryRef.current === queryFingerprint) return;
    handledQueryRef.current = queryFingerprint;

    if (connectedToolkit) {
      setBanner(t("connectedBanner"));
      void load();
      clearComposioQueryParams();
      return;
    }
    if (composioError === "needs_pro") {
      openGate(proReason ?? "second_email");
      clearComposioQueryParams();
      return;
    }
    if (composioError) {
      const key = `errors.${composioError}` as "errors.generic";
      setBanner(t.has(key) ? t(key) : t("errors.generic"));
      clearComposioQueryParams();
    }
  }, [
    connectedToolkit,
    composioError,
    proReason,
    queryFingerprint,
    load,
    t,
    openGate,
    clearComposioQueryParams,
  ]);

  async function handleDisconnect() {
    if (!disconnectId) return;
    setPendingId(disconnectId);
    setError(null);
    const result = await disconnectUserComposioConnectionAction(disconnectId);
    setPendingId(null);
    setDisconnectId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setBanner(t("disconnectedBanner"));
    setDetailAccount(null);
    await load();
  }

  async function handleSetPrimary(connectionId: string) {
    setPendingId(connectionId);
    setError(null);
    const result = await setPrimaryUserComposioConnectionAction(connectionId);
    setPendingId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    await load();
  }

  return (
    <>
      {proModal}
      {banner ? (
        <p className="col-span-full text-[length:var(--text-sm)] text-[var(--fg-2)]">
          {banner}
        </p>
      ) : null}
      {error ? (
        <p className="col-span-full text-[length:var(--text-sm)] text-[var(--danger)]">
          {error}
        </p>
      ) : null}

      {TOOLKITS.map(({ toolkit, logoSrc }) => {
        const rows = connections.filter((c) => c.toolkit === toolkit);
        const hasAccounts = rows.length > 0;
        return (
          <PersonalConnectCard
            key={toolkit}
            name={t(`toolkits.${toolkit}`)}
            logoSrc={logoSrc}
            description={t(`toolkitDescriptions.${toolkit}`)}
            status={loading || hasAccounts ? undefined : "disconnected"}
          >
            {loading ? (
              <div
                className="flex min-h-14 items-center justify-center py-[length:var(--space-4)]"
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
            ) : (
              <>
                {configured ? (
                  <Button asChild size="sm" className="w-fit shrink-0">
                    <a href={connectHref(toolkit)}>
                      {hasAccounts ? t("addAccount") : t("connect")}
                    </a>
                  </Button>
                ) : null}

                {hasAccounts ? (
                  <ul className="grid min-w-0 gap-[length:var(--space-1)]">
                    {rows.map((row) => {
                      const label = accountLabel(row);
                      return (
                        <li
                          key={row.id}
                          className={cn(
                            "flex min-w-0 items-center gap-[length:var(--space-2)] rounded-[length:var(--radius-2)] bg-[var(--surface-2)] py-[length:var(--space-1)] pr-[length:var(--space-1)] pl-[length:var(--space-1)]",
                          )}
                        >
                          <button
                            type="button"
                            className="flex min-w-0 flex-1 items-center gap-[length:var(--space-2)] rounded-[length:var(--radius-1)] px-[length:var(--space-2)] py-[length:var(--space-1)] text-left transition-colors hover:bg-[var(--surface-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--focus-ring)]"
                            aria-label={t("accountDetailsOpen", { email: label })}
                            onClick={() => setDetailAccount(row)}
                          >
                            <span className="min-w-0 truncate text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                              {label}
                            </span>
                            {row.isPrimary ? (
                              <span className="shrink-0 rounded-[length:var(--radius-1)] bg-[var(--surface-3)] px-1.5 py-0.5 text-[length:var(--text-xs)] text-[var(--fg-3)]">
                                {t("primary")}
                              </span>
                            ) : null}
                            <IntegrationConnectionStatus
                              status="connected"
                              className="ml-auto shrink-0 text-[length:var(--text-xs)]"
                            />
                          </button>
                          <RowActionsMenu
                            ariaLabel={tCommon("actionsFor", { name: label })}
                            triggerIcon="moreVertical"
                            triggerVariant="ghost"
                            triggerSize="sm"
                            menuHeight={row.isPrimary ? 48 : 88}
                            disabled={pendingId === row.id}
                          >
                            {(closeMenu) => (
                              <>
                                {!row.isPrimary ? (
                                  <button
                                    type="button"
                                    role="menuitem"
                                    className={ROW_ACTIONS_MENU_ITEM_CLASS}
                                    onClick={() => {
                                      closeMenu();
                                      void handleSetPrimary(row.id);
                                    }}
                                  >
                                    {t("setPrimary")}
                                  </button>
                                ) : null}
                                <button
                                  type="button"
                                  role="menuitem"
                                  className={ROW_ACTIONS_MENU_DANGER_ITEM_CLASS}
                                  onClick={() => {
                                    closeMenu();
                                    setDisconnectId(row.id);
                                  }}
                                >
                                  {t("disconnect")}
                                </button>
                              </>
                            )}
                          </RowActionsMenu>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                    {t("noneConnected")}
                  </p>
                )}
              </>
            )}
          </PersonalConnectCard>
        );
      })}

      <AccountDetailsDialog
        account={detailAccount}
        onClose={() => setDetailAccount(null)}
      />

      <ConfirmDialog
        open={Boolean(disconnectId)}
        title={t("disconnectConfirm")}
        description={null}
        confirmLabel={t("disconnect")}
        cancelLabel={tCommon("cancel")}
        pending={Boolean(pendingId)}
        onClose={() => {
          if (!pendingId) setDisconnectId(null);
        }}
        onConfirm={() => void handleDisconnect()}
      />
    </>
  );
}
