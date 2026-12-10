"use client";

import { BookOpen, Copy, Plug } from "lucide-react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import * as React from "react";

import {
  createMemberMcpConnectionAction,
  revokeMemberMcpConnectionAction,
} from "@/app/[locale]/dashboard/personal/mcp/actions";
import { useSubscribeProGate } from "@/components/billing/use-subscribe-pro-gate";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import {
  buildMcpClientPresets,
  localizeClaudeConnectorFields,
  type McpClientPresetField,
} from "@/lib/mcp/client-config";
import {
  isMcpConnectionNameTaken,
  normalizeMcpConnectionName,
  suggestMcpConnectionName,
} from "@/lib/mcp/connection-names";
import { MCP_DOCS_PUBLIC_PATH } from "@/lib/mcp/docs-content";
import type { MemberMcpConnectionListItem } from "@/lib/mcp/member-connections";
import { cn } from "@/lib/utils";

type PersonalMcpConnectSectionProps = {
  baseUrl: string;
  connections: MemberMcpConnectionListItem[];
  isWorkspaceAdmin?: boolean;
  monthlyAmountCents?: number;
  yearlyDiscountPercent?: number;
  currency?: string;
};

type ClientTab = "claude" | "claude_code" | "cursor";

type RevealedCredentials = {
  connectionId: string;
  connectionName: string;
  omkSecret: string;
  oauthClientId: string;
  oauthClientSecret: string;
};

function CopyBlock({ value, label }: { value: string; label: string }) {
  const tCommon = useTranslations("common");
  const [copied, setCopied] = React.useState(false);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[length:var(--text-xs)] font-medium uppercase tracking-wide text-[var(--fg-3)]">
          {label}
        </span>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="h-8 gap-1.5"
          onClick={async () => {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
          }}
        >
          <Copy className="size-3.5" aria-hidden />
          {copied ? tCommon("copied") : tCommon("copy")}
        </Button>
      </div>
      <pre className="max-h-48 overflow-auto rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-3 text-[length:var(--text-xs)] leading-relaxed text-[var(--fg-2)]">
        {value}
      </pre>
    </div>
  );
}

function ClientSetupPanel({
  revealSecrets,
  credentials,
  connection,
  baseUrl,
  activeTab,
  onTabChange,
}: {
  revealSecrets: boolean;
  credentials: RevealedCredentials | null;
  connection: MemberMcpConnectionListItem | undefined;
  baseUrl: string;
  activeTab: ClientTab;
  onTabChange: (tab: ClientTab) => void;
}) {
  const locale = useLocale() as "en" | "fr";
  const t = useTranslations("configure.pages.personalMcp");

  const connectionName = credentials?.connectionName ?? connection?.name ?? "";
  const presets = buildMcpClientPresets({
    baseUrl,
    connectionName,
    revealSecrets,
    token: credentials?.omkSecret,
    oauthClientId: credentials?.oauthClientId ?? connection?.oauthClientId,
    oauthClientSecret: credentials?.oauthClientSecret,
  });
  const activePreset = presets.find((preset) => preset.id === activeTab) ?? presets[0]!;
  const claudeFields =
    activePreset.fields && activePreset.id === "claude"
      ? localizeClaudeConnectorFields(activePreset.fields, locale)
      : null;

  function renderField(field: McpClientPresetField) {
    if (field.kind === "info") {
      return (
        <p
          key={field.label}
          className="rounded-[length:var(--radius-sm)] border border-dashed border-[var(--border-1)] bg-[var(--surface-2)] px-3 py-2 text-[length:var(--text-sm)] text-[var(--fg-3)]"
        >
          {t("oauthSecretHidden")}
        </p>
      );
    }
    return <CopyBlock key={field.label} value={field.value} label={field.label} />;
  }

  const tabHint =
    activeTab === "claude"
      ? revealSecrets
        ? t("claudeRevealHint")
        : t("claudeReferenceHint")
      : activeTab === "claude_code"
        ? revealSecrets
          ? t("claudeCodeRevealHint")
          : t("claudeCodeReferenceHint")
        : revealSecrets
          ? t("cursorRevealHint")
          : t("cursorReferenceHint");

  const referenceNote =
    !revealSecrets && activePreset.referenceNote
      ? activePreset.referenceNote === "oauthSecretHidden"
        ? null
        : t("bearerKeyHidden")
      : null;

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["claude", t("tabs.claude")],
            ["claude_code", t("tabs.claudeCode")],
            ["cursor", t("tabs.cursor")],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={cn(
              "rounded-full border px-3 py-1 text-[length:var(--text-sm)] transition-colors",
              activeTab === id
                ? "border-[var(--accent-border)] bg-[var(--accent-muted)] text-[var(--fg-1)]"
                : "border-[var(--border-1)] text-[var(--fg-3)] hover:text-[var(--fg-2)]",
            )}
            onClick={() => onTabChange(id)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-3 text-[length:var(--text-sm)] text-[var(--fg-3)]">{tabHint}</p>
      {referenceNote ? (
        <p className="mt-2 text-[length:var(--text-xs)] text-[var(--fg-3)]">{referenceNote}</p>
      ) : null}
      <div className="mt-3 flex flex-col gap-3">
        {claudeFields ? (
          claudeFields.map((field) => renderField(field))
        ) : activePreset.content ? (
          <CopyBlock value={activePreset.content} label={activePreset.label} />
        ) : referenceNote ? null : (
          <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("bearerKeyHidden")}</p>
        )}
      </div>
    </>
  );
}

export function PersonalMcpConnectSection({
  baseUrl,
  connections,
  isWorkspaceAdmin = false,
  monthlyAmountCents = 0,
  yearlyDiscountPercent,
  currency = "eur",
}: PersonalMcpConnectSectionProps) {
  const t = useTranslations("configure.pages.personalMcp");
  const tCommon = useTranslations("common");
  const {
    tourActive,
    activeStep,
    setTourPhase,
    refreshLiveFacts,
  } = useSetupGuide();
  const guideMcp = tourActive && activeStep?.id === "mcp";
  const { openGate, modal: proModal } = useSubscribeProGate({
    isWorkspaceAdmin,
    monthlyAmountCents,
    yearlyDiscountPercent,
    currency,
    returnPath: "/dashboard/personal/mcp",
  });
  const [activeTab, setActiveTab] = React.useState<ClientTab>("claude");
  const [pending, setPending] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [localConnections, setLocalConnections] = React.useState(connections);
  const [connectionName, setConnectionName] = React.useState(() =>
    suggestMcpConnectionName(connections),
  );
  const [selectedConnectionId, setSelectedConnectionId] = React.useState<string | null>(
    connections.find((row) => !row.revokedAt)?.id ?? null,
  );
  const [revealedCredentials, setRevealedCredentials] = React.useState<RevealedCredentials | null>(
    null,
  );
  const [revokingId, setRevokingId] = React.useState<string | null>(null);
  const [revokeTargetId, setRevokeTargetId] = React.useState<string | null>(null);

  const activeConnections = localConnections.filter((row) => !row.revokedAt);
  const isRevealing = revealedCredentials !== null;
  const selectedConnection =
    activeConnections.find((row) => row.id === selectedConnectionId) ?? activeConnections[0];
  const trimmedDraftName = normalizeMcpConnectionName(connectionName);
  const nameTakenLocally =
    trimmedDraftName.length > 0 && isMcpConnectionNameTaken(trimmedDraftName, activeConnections);

  React.useEffect(() => {
    if (selectedConnectionId && activeConnections.some((row) => row.id === selectedConnectionId)) {
      return;
    }
    setSelectedConnectionId(activeConnections[0]?.id ?? null);
  }, [activeConnections, selectedConnectionId]);

  async function handleCreate() {
    if (!trimmedDraftName) {
      setError(t("errors.invalid_name"));
      return;
    }
    if (nameTakenLocally) {
      setError(t("errors.duplicate_name"));
      return;
    }

    setPending(true);
    setError(null);
    try {
      const result = await createMemberMcpConnectionAction(trimmedDraftName);
      if (!result.ok) {
        if (result.error === "needs_pro") {
          openGate("mcp");
          return;
        }
        setError(t(`errors.${result.error}` as "errors.unknown"));
        return;
      }

      const nextConnections = [
        {
          id: result.id,
          name: result.name,
          keyPrefix: `${result.keyPrefix}…`,
          oauthClientId: result.oauthClientId,
          lastUsedAt: null,
          revokedAt: null,
          createdAt: new Date().toISOString(),
        },
        ...localConnections,
      ];

      setRevealedCredentials({
        connectionId: result.id,
        connectionName: result.name,
        omkSecret: result.secret,
        oauthClientId: result.oauthClientId,
        oauthClientSecret: result.oauthClientSecret,
      });
      setSelectedConnectionId(result.id);
      setActiveTab("claude");
      setLocalConnections(nextConnections);
      setConnectionName(
        suggestMcpConnectionName(nextConnections.filter((row) => !row.revokedAt)),
      );
      if (guideMcp) {
        setTourPhase("reference");
        refreshLiveFacts();
      }
    } catch {
      setError(t("errors.unknown"));
    } finally {
      setPending(false);
    }
  }

  function handleFinishReveal() {
    setRevealedCredentials(null);
    setConnectionName(suggestMcpConnectionName(localConnections.filter((row) => !row.revokedAt)));
  }

  async function handleRevokeConfirmed() {
    if (!revokeTargetId) return;
    const connectionId = revokeTargetId;
    setRevokingId(connectionId);
    setError(null);
    try {
      const result = await revokeMemberMcpConnectionAction(connectionId);
      if (!result.ok) {
        setError(t(`errors.${result.error}` as "errors.unknown"));
        return;
      }
      setRevokeTargetId(null);
      if (revealedCredentials?.connectionId === connectionId) {
        setRevealedCredentials(null);
      }
      const nextRows = localConnections.map((row) =>
        row.id === connectionId ? { ...row, revokedAt: new Date().toISOString() } : row,
      );
      setLocalConnections(nextRows);
      setConnectionName(
        suggestMcpConnectionName(nextRows.filter((row) => !row.revokedAt)),
      );
    } catch {
      setError(t("errors.unknown"));
    } finally {
      setRevokingId(null);
    }
  }

  if (isRevealing) {
    return (
      <div className="flex flex-col gap-[length:var(--space-6)]">
        {proModal}
        <section
          className="rounded-[length:var(--radius-md)] border border-[var(--accent-border)] bg-[var(--surface-1)] p-[length:var(--space-5)]"
          aria-labelledby="mcp-reveal-heading"
          data-setup-guide={guideMcp ? "mcp--reference" : undefined}
        >
          <h2
            id="mcp-reveal-heading"
            className="text-[length:var(--text-md)] font-semibold text-[var(--fg-1)]"
          >
            {t("revealTitle", { name: revealedCredentials.connectionName })}
          </h2>
          <p className="mt-2 text-[length:var(--text-sm)] leading-relaxed text-[var(--fg-3)]">
            {t("revealBody")}
          </p>
          <div className="mt-[length:var(--space-5)]">
            <ClientSetupPanel
              revealSecrets
              credentials={revealedCredentials}
              connection={undefined}
              baseUrl={baseUrl}
              activeTab={activeTab}
              onTabChange={setActiveTab}
            />
          </div>
          <Button type="button" className="mt-[length:var(--space-5)]" onClick={handleFinishReveal}>
            {t("finishReveal")}
          </Button>
        </section>
        {error ? (
          <p className="text-[length:var(--text-sm)] text-[var(--danger-fg)]">{error}</p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[length:var(--space-6)]">
      {proModal}
      {activeConnections.length === 0 ? (
        <section className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-4">
          <h2 className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
            {t("createTitle")}
          </h2>
          <p className="mt-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">{t("createBody")}</p>
          <div className="mt-4 flex flex-col gap-1.5">
            <label
              htmlFor="mcp-connection-name"
              className="text-[length:var(--text-xs)] font-medium uppercase tracking-wide text-[var(--fg-3)]"
            >
              {t("connectionNameLabel")}
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <Input
                id="mcp-connection-name"
                className="min-w-0 flex-1"
                value={connectionName}
                onChange={(event) => {
                  setConnectionName(event.target.value);
                  if (guideMcp && event.target.value.trim()) {
                    setTourPhase("create");
                  }
                }}
                placeholder={t("connectionNamePlaceholder")}
                maxLength={120}
                disabled={pending}
                aria-invalid={nameTakenLocally}
                data-setup-guide={guideMcp ? "mcp--name" : undefined}
              />
              <Button
                type="button"
                className="shrink-0"
                onClick={() => void handleCreate()}
                disabled={pending || nameTakenLocally || !trimmedDraftName}
                data-setup-guide={guideMcp ? "mcp--create" : undefined}
              >
                <Plug className="mr-2 size-4" aria-hidden />
                {pending ? t("creating") : t("createConnection")}
              </Button>
            </div>
            {nameTakenLocally ? (
              <p className="text-[length:var(--text-xs)] text-[var(--danger-fg)]">
                {t("errors.duplicate_name")}
              </p>
            ) : (
              <p className="text-[length:var(--text-xs)] text-[var(--fg-3)]">
                {t("connectionNameHint")}
              </p>
            )}
          </div>
        </section>
      ) : (
        <>
          <section className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-4">
            <h2 className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
              {t("connectionsTitle")}
            </h2>
            <ul className="mt-3 flex flex-col gap-2">
              {activeConnections.map((row) => (
                <li key={row.id}>
                  <div
                    className={cn(
                      "flex flex-wrap items-center justify-between gap-2 rounded-[length:var(--radius-sm)] border px-3 py-2 text-[length:var(--text-sm)]",
                      row.id === selectedConnection?.id
                        ? "border-[var(--accent-border)] bg-[var(--surface-1)]"
                        : "border-[var(--border-1)] bg-[var(--surface-1)]",
                    )}
                  >
                    <button
                      type="button"
                      className="min-w-0 flex-1 text-left"
                      onClick={() => setSelectedConnectionId(row.id)}
                    >
                      <span className="font-medium text-[var(--fg-1)]">{row.name}</span>
                      <span className="ml-2 text-[var(--fg-3)]">{row.keyPrefix}</span>
                    </button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={revokingId === row.id}
                      onClick={() => setRevokeTargetId(row.id)}
                    >
                      {revokingId === row.id ? t("revoking") : t("revoke")}
                    </Button>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mt-4 flex flex-col gap-1.5 border-t border-[var(--border-1)] pt-4">
              <label
                htmlFor="mcp-connection-name-add"
                className="text-[length:var(--text-xs)] font-medium uppercase tracking-wide text-[var(--fg-3)]"
              >
                {t("addConnectionLabel")}
              </label>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Input
                  id="mcp-connection-name-add"
                  className="min-w-0 flex-1"
                  value={connectionName}
                  onChange={(event) => {
                    setConnectionName(event.target.value);
                    if (guideMcp && event.target.value.trim()) {
                      setTourPhase("create");
                    }
                  }}
                  placeholder={t("connectionNamePlaceholder")}
                  maxLength={120}
                  disabled={pending}
                  aria-invalid={nameTakenLocally}
                  data-setup-guide={guideMcp ? "mcp--name" : undefined}
                />
                <Button
                  type="button"
                  variant="outline"
                  className="shrink-0"
                  onClick={() => void handleCreate()}
                  disabled={pending || nameTakenLocally || !trimmedDraftName}
                  data-setup-guide={guideMcp ? "mcp--create" : undefined}
                >
                  {pending ? t("creating") : t("addConnection")}
                </Button>
              </div>
              {nameTakenLocally ? (
                <p className="text-[length:var(--text-xs)] text-[var(--danger-fg)]">
                  {t("errors.duplicate_name")}
                </p>
              ) : null}
            </div>
          </section>

          {selectedConnection ? (
            <section
              className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] p-4"
              data-setup-guide={guideMcp ? "mcp--reference" : undefined}
            >
              <h2 className="text-[length:var(--text-sm)] font-semibold text-[var(--fg-1)]">
                {t("setupTitle")}
              </h2>
              <p className="mt-1 text-[length:var(--text-sm)] text-[var(--fg-3)]">
                {t("setupReferenceBody", { name: selectedConnection.name })}
              </p>
              <div className="mt-4">
                <ClientSetupPanel
                  revealSecrets={false}
                  credentials={null}
                  connection={selectedConnection}
                  baseUrl={baseUrl}
                  activeTab={activeTab}
                  onTabChange={setActiveTab}
                />
              </div>
              <p className="mt-3 text-[length:var(--text-xs)] text-[var(--fg-3)]">
                {t("lostCredentialsHint")}
              </p>
            </section>
          ) : null}
        </>
      )}

      {error ? (
        <p className="text-[length:var(--text-sm)] text-[var(--danger-fg)]">{error}</p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={MCP_DOCS_PUBLIC_PATH}
          className="inline-flex items-center gap-1.5 text-[length:var(--text-sm)] text-[var(--accent-fg)] hover:underline"
        >
          <BookOpen className="size-4" aria-hidden />
          {t("openDocs")}
        </Link>
      </div>

      <ConfirmDialog
        open={revokeTargetId !== null}
        title={t("revokeConfirmTitle")}
        description={t("revokeConfirmDescription")}
        confirmLabel={t("revoke")}
        cancelLabel={tCommon("cancel")}
        pending={revokingId !== null}
        onClose={() => {
          if (!revokingId) {
            setRevokeTargetId(null);
          }
        }}
        onConfirm={() => void handleRevokeConfirmed()}
      />
    </div>
  );
}
