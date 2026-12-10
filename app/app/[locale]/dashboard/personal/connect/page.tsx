import { getTranslations } from "next-intl/server";
import * as React from "react";

import { PersonalComposioConnectionsSection } from "@/components/workspace/personal-composio-connections-section";
import { PersonalTelegramConnectSection } from "@/components/workspace/personal-telegram-connect-section";
import { PersonalSettingsPageShell } from "@/components/workspace/personal-settings-page-shell";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { getTelegramBotUsername, isTelegramIntegrationConfigured } from "@/lib/integrations/telegram/env";
import { getOrganizationTelegramSettings } from "@/lib/integrations/telegram/organization-telegram-settings";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export async function generateMetadata() {
  const t = await getTranslations("configure.pages.personalConnect");
  return {
    title: t("title"),
  };
}

export const dynamic = "force-dynamic";

export default async function PersonalConnectPage() {
  const [t, tEyebrow, tSeats] = await Promise.all([
    getTranslations("configure.pages.personalConnect"),
    getTranslations("configure.eyebrows"),
    getTranslations("configure.seats"),
  ]);
  const membership = await requireWorkspaceMembership();

  if (membership.role === "guest") {
    return (
      <PersonalSettingsPageShell>
        <WorkspaceSettingsPageHeader
          eyebrow={tEyebrow("personalSpace")}
          title={t("title")}
          description={t("description")}
        />
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{tSeats("connectBlocked")}</p>
      </PersonalSettingsPageShell>
    );
  }

  const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
  const { memberHasActiveSeat } = await import("@/lib/workspace/seats");
  const hasSeat = await memberHasActiveSeat(
    createServiceRoleClient(),
    membership.organizationId,
    membership.userId,
  );
  if (!hasSeat) {
    return (
      <PersonalSettingsPageShell>
        <WorkspaceSettingsPageHeader
          eyebrow={tEyebrow("personalSpace")}
          title={t("title")}
          description={t("description")}
        />
        <p className="text-[length:var(--text-sm)] text-[var(--fg-3)]">{tSeats("connectBlocked")}</p>
      </PersonalSettingsPageShell>
    );
  }

  const telegramSettings = await getOrganizationTelegramSettings(membership.organizationId);
  const { getPlatformBillingPlan } = await import("@/lib/billing/platform-billing-plan");
  const { isWorkspaceAdminRole } = await import("@/lib/workspace/membership");
  const plan = await getPlatformBillingPlan();

  return (
    <PersonalSettingsPageShell wide>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("personalSpace")}
        title={t("title")}
        description={t("description")}
      />
      <div className="grid min-w-0 grid-cols-1 items-start gap-[length:var(--space-4)] sm:grid-cols-2">
        <React.Suspense fallback={null}>
          <PersonalComposioConnectionsSection
            isWorkspaceAdmin={isWorkspaceAdminRole(membership.role)}
            monthlyAmountCents={plan.monthlyAmountCents}
            yearlyDiscountPercent={plan.yearlyDiscountPercent}
            currency={plan.currency}
          />
        </React.Suspense>
        <PersonalTelegramConnectSection
          configured={isTelegramIntegrationConfigured()}
          botUsername={getTelegramBotUsername()}
          workspaceEnabled={telegramSettings.enabled}
        />
      </div>
    </PersonalSettingsPageShell>
  );
}
