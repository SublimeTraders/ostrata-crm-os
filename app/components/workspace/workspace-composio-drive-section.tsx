"use client";

import { Loader2 } from "lucide-react";
import Image from "next/image";
import { usePathname, useRouter as useNextRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as React from "react";

import { refreshDriveKnowledgeIndexAction } from "@/app/[locale]/dashboard/(configure)/integrations/actions";
import {
  disconnectWorkspaceComposioDriveAction,
  getComposioConfiguredAction,
  listWorkspaceComposioDriveConnectionsAction,
} from "@/app/[locale]/dashboard/(configure)/integrations/composio-actions";
import {
  parseProGateReason,
  useSubscribeProGate,
} from "@/components/billing/use-subscribe-pro-gate";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { IntegrationConnectionStatus } from "@/components/workspace/integration-connection-status";
import {
  ROW_ACTIONS_MENU_DANGER_ITEM_CLASS,
  RowActionsMenu,
} from "@/components/workspace/row-actions-menu";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { InfoHint } from "@/components/ui/info-hint";
import { NATIVE_DIALOG_CLASS, useNativeDialog } from "@/components/ui/native-dialog";
import { useRouter } from "@/i18n/navigation";
import { MAX_WORKSPACE_DRIVE_CONNECTIONS } from "@/lib/integrations/composio/workspace-drive-limits";
import type { WorkspaceComposioDriveConnection } from "@/lib/integrations/composio/workspace-drive-connections";
import type { WorkspaceDriveKnowledgeSyncStatus } from "@/lib/pilot/knowledge/drive-sync-status";
import {
  getDriveIndexRefreshCooldownExpiresAt,
  isDriveIndexRefreshClickable,
} from "@/lib/pilot/knowledge/drive-sync-config";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import { cn } from "@/lib/utils";

const DRIVE_CONNECT_HREF = "/api/integrations/composio/connect?toolkit=googledrive";

type WorkspaceComposioDriveSectionProps = {
  driveKnowledge: WorkspaceDriveKnowledgeSyncStatus;
  /** Server-loaded connections — avoids a loading flash on first paint. */
  initialConnections?: WorkspaceComposioDriveConnection[];
  initialConfigured?: boolean;
  isWorkspaceAdmin?: boolean;
  monthlyAmountCents?: number;
  yearlyDiscountPercent?: number;
  currency?: string;
};

function accountLabel(row: WorkspaceComposioDriveConnection): string {
  return (
    row.accountEmail ?? row.accountLabel ?? row.composioConnectedAccountId
  );
}

function indexPhaseLabel(
  knowledge: WorkspaceDriveKnowledgeSyncStatus,
  t: ReturnType<typeof useTranslations<"configure.integrationsSection.googleDrive">>,
): string {
  if (knowledge.phase === "running") return t("indexPhaseRunning");
  if (knowledge.phase === "error") return t("indexPhaseError");
  if (knowledge.phase === "never") return t("indexPhaseNever");
  return t("indexPhaseReady");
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

function DriveAccountDetailsDialog({
  account,
  onClose,
}: {
  account: WorkspaceComposioDriveConnection | null;
  onClose: () => void;
}) {
  const t = useTranslations("configure.integrationsSection.composio");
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
              label={t("detailStatus")}
              value={<IntegrationConnectionStatus status="connected" />}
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

export function WorkspaceComposioDriveSection({
  driveKnowledge,
  initialConnections = [],
  initialConfigured = false,
  isWorkspaceAdmin = true,
  monthlyAmountCents = 0,
  yearlyDiscountPercent,
  currency = "eur",
}: WorkspaceComposioDriveSectionProps) {
  const t = useTranslations("configure.integrationsSection.composio");
  const tDrive = useTranslations("configure.integrationsSection.googleDrive");
  const tCommon = useTranslations("common");
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const nextRouter = useNextRouter();
  const router = useRouter();
  const { tourActive, activeStep, refreshLiveFacts } = useSetupGuide();
  const guideDrive = tourActive && activeStep?.id === "google-drive";
  const { openGate, modal: proModal } = useSubscribeProGate({
    isWorkspaceAdmin,
    monthlyAmountCents,
    yearlyDiscountPercent,
    currency,
    returnPath: "/dashboard/integrations/google",
  });

  const [configured, setConfigured] = React.useState(initialConfigured);
  const [loading, setLoading] = React.useState(false);
  const [connections, setConnections] = React.useState<
    WorkspaceComposioDriveConnection[]
  >(initialConnections);
  const [pendingId, setPendingId] = React.useState<string | null>(null);
  const [indexPending, setIndexPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [banner, setBanner] = React.useState<string | null>(null);
  const [disconnectId, setDisconnectId] = React.useState<string | null>(null);
  const [detailAccount, setDetailAccount] =
    React.useState<WorkspaceComposioDriveConnection | null>(null);
  const [knowledge, setKnowledge] = React.useState(driveKnowledge);
  const hasHydratedRef = React.useRef(false);
  const handledQueryRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    setKnowledge(driveKnowledge);
  }, [driveKnowledge]);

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
    nextRouter.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }, [pathname, nextRouter, searchParams]);

  const load = React.useCallback(async (opts?: { showSpinner?: boolean }) => {
    if (opts?.showSpinner) {
      setLoading(true);
    }
    try {
      const [isConfigured, rows] = await Promise.all([
        getComposioConfiguredAction(),
        listWorkspaceComposioDriveConnectionsAction(),
      ]);
      setConfigured(isConfigured);
      setConnections(rows);
    } catch {
      /* ignore */
    } finally {
      if (opts?.showSpinner) {
        setLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    if (hasHydratedRef.current) return;
    hasHydratedRef.current = true;
    // Soft refresh after paint — keep SSR content visible (no spinner).
    queueMicrotask(() => {
      void load();
    });
  }, [load]);

  const connectedToolkit = searchParams.get("composio_connected");
  const composioError = searchParams.get("composio_error");
  const proReasonParam = searchParams.get("pro_reason");
  const queryFingerprint = `${connectedToolkit ?? ""}|${composioError ?? ""}|${proReasonParam ?? ""}`;

  React.useEffect(() => {
    if (!connectedToolkit && !composioError) return;
    if (handledQueryRef.current === queryFingerprint) return;
    handledQueryRef.current = queryFingerprint;

    if (connectedToolkit === "googledrive") {
      setBanner(t("driveConnectedBanner"));
      void load();
      if (guideDrive) {
        refreshLiveFacts();
      }
      clearComposioQueryParams();
      return;
    }
    if (composioError === "needs_pro") {
      openGate(parseProGateReason(proReasonParam) ?? "second_drive");
      clearComposioQueryParams();
      return;
    }
    if (composioError) {
      setBanner(
        t.has(`errors.${composioError}` as "errors.generic")
          ? t(`errors.${composioError}` as "errors.generic")
          : t("errors.generic"),
      );
      clearComposioQueryParams();
    }
  }, [
    connectedToolkit,
    composioError,
    proReasonParam,
    queryFingerprint,
    load,
    t,
    guideDrive,
    refreshLiveFacts,
    openGate,
    clearComposioQueryParams,
  ]);

  const connected = connections.length > 0;
  const canClickRefreshIndex =
    connected &&
    !indexPending &&
    isDriveIndexRefreshClickable({
      phase: knowledge.phase,
      lastSyncFinishedAt: knowledge.lastSyncFinishedAt,
    });

  async function handleDisconnect() {
    if (!disconnectId) return;
    setPendingId(disconnectId);
    setError(null);
    const result = await disconnectWorkspaceComposioDriveAction(disconnectId);
    setPendingId(null);
    setDisconnectId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setBanner(t("driveDisconnectedBanner"));
    setDetailAccount(null);
    await load();
    router.refresh();
  }

  async function handleRefreshIndex() {
    setIndexPending(true);
    setError(null);
    const result = await refreshDriveKnowledgeIndexAction();
    setIndexPending(false);
    if (!result.ok) {
      setError(
        tDrive.has(`errors.${result.error}` as "errors.generic")
          ? tDrive(`errors.${result.error}` as "errors.generic")
          : result.error,
      );
      return;
    }
    setBanner(tDrive("indexRefreshStarted"));
    setKnowledge((prev) => ({ ...prev, phase: "running" }));
    router.refresh();
  }

  const cooldownExpiresAt = getDriveIndexRefreshCooldownExpiresAt(
    knowledge.lastSyncFinishedAt,
  );

  return (
    <>
    {proModal}
    <section
      className="grid min-w-0 gap-[length:var(--space-4)] overflow-hidden rounded-[length:var(--radius-3)] border border-[var(--border-1)] p-[length:var(--space-5)]"
      data-setup-guide={guideDrive ? "google-drive" : undefined}
    >
      <div className="flex min-w-0 items-start gap-[length:var(--space-3)]">
        <span className="flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-2">
          <Image
            src="/integrations/google-drive.svg?v=2"
            alt=""
            width={28}
            height={28}
            className="size-7 object-contain"
          />
        </span>
        <div className="min-w-0 flex-1 grid gap-[length:var(--space-1)]">
          <h2 className="text-[length:var(--text-lg)] font-medium text-[var(--fg-1)]">
            {t("driveTitle")}
          </h2>
          <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {t("driveDescription")}
          </p>
        </div>
      </div>

      {loading ? (
        <div
          className="flex min-h-16 items-center justify-center py-[length:var(--space-6)]"
          role="status"
          aria-label={tCommon("loading")}
        >
          <span className="flex size-10 items-center justify-center rounded-full bg-[var(--accent-soft)] ring-1 ring-[color-mix(in_oklch,var(--accent)_28%,transparent)]">
            <Loader2
              className="size-5 animate-spin text-[var(--accent)]"
              strokeWidth={2.25}
              aria-hidden
            />
          </span>
        </div>
      ) : null}

      {banner ? (
        <p className="text-[length:var(--text-sm)] text-[var(--fg-2)]">{banner}</p>
      ) : null}
      {error ? (
        <p className="text-[length:var(--text-sm)] text-[var(--danger)]">{error}</p>
      ) : null}

      {!loading ? (
        <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-2)]">
          <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {connected
              ? t("accountsConnected", { count: connections.length })
              : t("noDrives")}
          </p>
          {configured &&
          connections.length < MAX_WORKSPACE_DRIVE_CONNECTIONS ? (
            <Button asChild size="sm">
              <a href={DRIVE_CONNECT_HREF}>
                {connections.length ? t("addDrive") : t("connectDrive")}
              </a>
            </Button>
          ) : null}
        </div>
      ) : null}

      {!loading && connections.length > 0 ? (
        <ul className="grid min-w-0 gap-[length:var(--space-1)]">
          {connections.map((row) => {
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
                  menuHeight={48}
                  disabled={pendingId === row.id}
                >
                  {(closeMenu) => (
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
                  )}
                </RowActionsMenu>
              </li>
            );
          })}
        </ul>
      ) : null}

      {!loading && connected ? (
        <div className="grid gap-[length:var(--space-2)] rounded-[length:var(--radius-2)] border border-[var(--border-1)] p-[length:var(--space-4)]">
          <div className="flex flex-wrap items-center justify-between gap-[length:var(--space-2)]">
            <div>
              <p className="text-[length:var(--text-sm)] font-medium text-[var(--fg-1)]">
                {tDrive("indexStatus")}
              </p>
              <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                {indexPhaseLabel(knowledge, tDrive)}
                {knowledge.lastIndexedAt
                  ? ` · ${tDrive("indexLastAt")}: ${formatSchemaDate(knowledge.lastIndexedAt)}`
                  : null}
              </p>
              <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
                {tDrive("indexDocumentCountValue", {
                  count: knowledge.indexedDocumentCount,
                })}
              </p>
              {knowledge.lastError ? (
                <p className="text-[length:var(--text-sm)] text-[var(--danger)]">
                  {tDrive("indexLastError")}: {knowledge.lastError}
                </p>
              ) : null}
            </div>
            <div className="flex items-center gap-[length:var(--space-2)]">
              <InfoHint label={tDrive("indexRefreshHintLabel")}>
                <p className="font-medium text-[var(--fg-1)]">
                  {tDrive("indexRefreshHintTitle")}
                </p>
                <p className="mt-[length:var(--space-2)]">
                  {knowledge.phase === "running"
                    ? tDrive("indexRefreshTooltipRunning")
                    : knowledge.phase === "error"
                      ? tDrive("indexRefreshTooltipError")
                      : knowledge.phase === "never"
                        ? tDrive("indexRefreshTooltipNever")
                        : cooldownExpiresAt
                          ? tDrive("indexRefreshTooltipCooldown", {
                              expiresAt: formatSchemaDate(
                                cooldownExpiresAt.toISOString(),
                              ),
                            })
                          : tDrive("indexRefreshTooltipReady")}
                </p>
              </InfoHint>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={!canClickRefreshIndex}
                onClick={() => void handleRefreshIndex()}
              >
                {indexPending
                  ? tDrive("indexRefreshing")
                  : knowledge.phase === "running"
                    ? tDrive("indexRunning")
                    : tDrive("indexRefresh")}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      <DriveAccountDetailsDialog
        account={detailAccount}
        onClose={() => setDetailAccount(null)}
      />

      <ConfirmDialog
        open={Boolean(disconnectId)}
        title={t("disconnectConfirm")}
        description={t("disconnectConfirmDescription")}
        confirmLabel={t("disconnect")}
        cancelLabel={tCommon("cancel")}
        pending={Boolean(pendingId)}
        onClose={() => {
          if (!pendingId) setDisconnectId(null);
        }}
        onConfirm={() => void handleDisconnect()}
      />
    </section>
    </>
  );
}
