import { getTranslations } from "next-intl/server";

import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { TelegramIntegrationSection } from "@/components/workspace/telegram-integration-section";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { getTelegramBotUsername, isTelegramIntegrationConfigured } from "@/lib/integrations/telegram/env";
import {
  getOrganizationTelegramSettings,
  listTelegramLinkedMembers,
} from "@/lib/integrations/telegram/organization-telegram-settings";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const metadata = {
  title: "Telegram — Integrations",
};

export const dynamic = "force-dynamic";

export default async function TelegramIntegrationPage() {
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.integrationsTelegram"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const { getPlatformBillingPlan } = await import("@/lib/billing/platform-billing-plan");
  const [settings, linkedMembers, plan] = await Promise.all([
    getOrganizationTelegramSettings(membership.organizationId),
    listTelegramLinkedMembers(membership.organizationId),
    getPlatformBillingPlan(),
  ]);

  return (
    <WorkspaceSettingsPageShell>
      <ConfigureBackLink href="/dashboard/integrations" label="Integrations" />
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("integrations")}
        title={t("title")}
        description={t("description")}
      />
      <TelegramIntegrationSection
        configured={isTelegramIntegrationConfigured()}
        botUsername={getTelegramBotUsername()}
        enabled={settings.enabled}
        linkedMembers={linkedMembers}
        isWorkspaceAdmin
        monthlyAmountCents={plan.monthlyAmountCents}
        yearlyDiscountPercent={plan.yearlyDiscountPercent}
        currency={plan.currency}
      />
    </WorkspaceSettingsPageShell>
  );
}
