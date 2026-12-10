"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import * as React from "react";

import {
  revokeTelegramMemberLinkAction,
  setTelegramEnabledAction,
} from "@/app/[locale]/dashboard/(configure)/integrations/actions";
import { useSubscribeProGate } from "@/components/billing/use-subscribe-pro-gate";
import { useSetupGuide } from "@/components/setup-guide/setup-guide-provider";
import { IntegrationConnectionStatus } from "@/components/workspace/integration-connection-status";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { formatSchemaDate } from "@/lib/workspace/format-schema-date";
import type { TelegramLinkedMember } from "@/lib/integrations/telegram/organization-telegram-settings";

type TelegramIntegrationSectionProps = {
  configured: boolean;
  botUsername: string | null;
  enabled: boolean;
  linkedMembers: TelegramLinkedMember[];
  isWorkspaceAdmin?: boolean;
  monthlyAmountCents?: number;
  yearlyDiscountPercent?: number;
  currency?: string;
};

export function TelegramIntegrationSection({
  configured,
  botUsername,
  enabled: initialEnabled,
  linkedMembers: initialMembers,
  isWorkspaceAdmin = true,
  monthlyAmountCents = 0,
  yearlyDiscountPercent,
  currency = "eur",
}: TelegramIntegrationSectionProps) {
  const t = useTranslations("configure.telegramSection.workspace");
  const tMembers = useTranslations("configure.telegramSection.linkedMembers");
  const tCommon = useTranslations("common");
  const { tourActive, activeStep, setTourPhase, refreshLiveFacts } =
    useSetupGuide();
  const guideTelegram = tourActive && activeStep?.id === "telegram-workspace";
  const { openGate, modal: proModal } = useSubscribeProGate({
    isWorkspaceAdmin,
    monthlyAmountCents,
    yearlyDiscountPercent,
    currency,
    returnPath: "/dashboard/integrations/telegram",
  });
  const [enabled, setEnabled] = React.useState(initialEnabled);
  const [members, setMembers] = React.useState(initialMembers);
  const [banner, setBanner] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [pending, setPending] = React.useState(false);
  const [revokeLinkId, setRevokeLinkId] = React.useState<string | null>(null);

  async function handleToggleEnabled() {
    setPending(true);
    setError(null);
    const nextEnabled = !enabled;
    const result = await setTelegramEnabledAction(nextEnabled);
    setPending(false);
    if (!result.ok) {
      if (result.error === "needs_pro") {
        openGate("telegram");
        return;
      }
      setError(result.error);
      return;
    }
    setEnabled(nextEnabled);
    setBanner(nextEnabled ? t("enabledBanner") : t("disabledBanner"));
    if (guideTelegram) {
      setTourPhase(nextEnabled ? "disable" : "enable");
      refreshLiveFacts();
    }
  }

  async function handleRevokeMember(linkId: string) {
    setPending(true);
    setError(null);
    const result = await revokeTelegramMemberLinkAction(linkId);
    setPending(false);
    setRevokeLinkId(null);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMembers((current) => current.filter((member) => member.id !== linkId));
    setBanner(tMembers("revokedBanner"));
  }

  return (
    <div className="flex flex-col gap-[length:var(--space-6)]">
      {proModal}
      {banner ? (
        <p className="rounded-[length:var(--radius-sm)] border border-[var(--border-1)] bg-[var(--surface-2)] px-[length:var(--space-4)] py-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-2)]">
          {banner}
        </p>
      ) : null}

      {error ? (
        <p className="text-[length:var(--text-sm)] text-[var(--danger)]">{error}</p>
      ) : null}

      <section
        className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-6)]"
      >
        <h2 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
          {t("title")}
        </h2>
        <p className="mt-[length:var(--space-2)] max-w-2xl text-[length:var(--text-sm)] text-[var(--fg-3)]">
          {t("descriptionBefore")}{" "}
          <Link
            href="/dashboard/personal/connect"
            className="font-medium text-[var(--fg-2)] underline decoration-[var(--border-2)] underline-offset-2"
          >
            {t("personalConnectPath")}
          </Link>
          {t("descriptionAfter")}
        </p>

        <dl className="mt-[length:var(--space-5)] grid gap-[length:var(--space-3)] text-[length:var(--text-sm)]">
          <div className="flex flex-wrap items-center gap-x-[length:var(--space-2)]">
            <dt className="font-medium text-[var(--fg-2)]">{t("status")}</dt>
            <dd>
              <IntegrationConnectionStatus status={enabled ? "connected" : "disconnected"} />
            </dd>
          </div>
          {botUsername ? (
            <div className="flex flex-wrap gap-x-[length:var(--space-2)]">
              <dt className="font-medium text-[var(--fg-2)]">{t("bot")}</dt>
              <dd className="text-[var(--fg-1)]">@{botUsername}</dd>
            </div>
          ) : null}
        </dl>

        <div className="mt-[length:var(--space-5)] flex flex-wrap gap-[length:var(--space-3)]">
          {configured ? (
            <Button
              type="button"
              variant={enabled ? "outline" : "default"}
              disabled={pending}
              data-setup-guide={
                enabled ? "telegram-workspace--disable" : "telegram-workspace--enable"
              }
              onClick={() => void handleToggleEnabled()}
            >
              {pending ? tCommon("saving") : enabled ? t("disable") : t("enable")}
            </Button>
          ) : (
            <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">
              {t("notConfiguredHint")}
            </p>
          )}
          {botUsername ? (
            <Button asChild variant="outline">
              <a href={`https://t.me/${botUsername}`} target="_blank" rel="noopener noreferrer">
                {t("openInTelegram")}
              </a>
            </Button>
          ) : null}
        </div>
      </section>

      <section className="rounded-[length:var(--radius-md)] border border-[var(--border-1)] bg-[var(--surface-1)] p-[length:var(--space-6)]">
        <h3 className="text-[length:var(--text-base)] font-semibold text-[var(--fg-1)]">
          {tMembers("heading")}
        </h3>
        {members.length === 0 ? (
          <p className="mt-[length:var(--space-3)] text-[length:var(--text-sm)] text-[var(--fg-3)]">
            {tMembers("empty")}
          </p>
        ) : (
          <div className="mt-[length:var(--space-4)] overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-[length:var(--text-sm)]">
              <thead>
                <tr className="border-b border-[var(--border-1)] text-[var(--fg-3)]">
                  <th className="py-2 pr-4 font-medium">{tMembers("columns.member")}</th>
                  <th className="py-2 pr-4 font-medium">{tMembers("columns.telegram")}</th>
                  <th className="py-2 pr-4 font-medium">{tMembers("columns.linked")}</th>
                  <th className="py-2 pr-4 font-medium">{tMembers("columns.lastActivity")}</th>
                  <th className="py-2 font-medium">{tMembers("columns.actions")}</th>
                </tr>
              </thead>
              <tbody>
                {members.map((member) => (
                  <tr key={member.id} className="border-b border-[var(--border-1)]">
                    <td className="py-3 pr-4">
                      <div className="font-medium text-[var(--fg-1)]">{member.displayName}</div>
                      {member.email ? (
                        <div className="text-[var(--fg-3)]">{member.email}</div>
                      ) : null}
                    </td>
                    <td className="py-3 pr-4 text-[var(--fg-2)]">
                      {member.telegramUsername
                        ? `@${member.telegramUsername}`
                        : member.telegramUserId}
                    </td>
                    <td className="py-3 pr-4 text-[var(--fg-2)]">
                      {formatSchemaDate(member.linkedAt)}
                    </td>
                    <td className="py-3 pr-4 text-[var(--fg-2)]">
                      {member.lastMessageAt ? formatSchemaDate(member.lastMessageAt) : "—"}
                    </td>
                    <td className="py-3">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={pending}
                        onClick={() => setRevokeLinkId(member.id)}
                      >
                        {tMembers("revoke")}
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={revokeLinkId !== null}
        title={tMembers("revokeConfirm")}
        description={tMembers("revokeConfirmDescription")}
        confirmLabel={tMembers("revoke")}
        pending={pending}
        onClose={() => {
          if (!pending) setRevokeLinkId(null);
        }}
        onConfirm={() => {
          if (revokeLinkId) void handleRevokeMember(revokeLinkId);
        }}
      />
    </div>
  );
}
