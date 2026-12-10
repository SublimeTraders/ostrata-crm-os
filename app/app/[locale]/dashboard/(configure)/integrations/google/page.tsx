import { getTranslations } from "next-intl/server";

import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { WorkspaceComposioDriveSection } from "@/components/workspace/workspace-composio-drive-section";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { isComposioConfigured } from "@/lib/integrations/composio/env";
import { listWorkspaceComposioDriveConnections } from "@/lib/integrations/composio/workspace-drive-connections";
import { getWorkspaceDriveKnowledgeSyncStatus } from "@/lib/pilot/knowledge/drive-sync-status";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import * as React from "react";

export const metadata = {
  title: "Google — Integrations",
};

export const dynamic = "force-dynamic";

export default async function GoogleIntegrationPage() {
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.integrationsGoogle"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const { getPlatformBillingPlan } = await import("@/lib/billing/platform-billing-plan");
  const [driveKnowledge, initialConnections, plan] = await Promise.all([
    getWorkspaceDriveKnowledgeSyncStatus(membership.organizationId),
    listWorkspaceComposioDriveConnections(membership.organizationId),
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
      <div className="grid gap-[length:var(--space-6)]">
        <React.Suspense fallback={null}>
          <WorkspaceComposioDriveSection
            driveKnowledge={driveKnowledge}
            initialConnections={initialConnections}
            initialConfigured={isComposioConfigured()}
            isWorkspaceAdmin
            monthlyAmountCents={plan.monthlyAmountCents}
            yearlyDiscountPercent={plan.yearlyDiscountPercent}
            currency={plan.currency}
          />
        </React.Suspense>
      </div>
    </WorkspaceSettingsPageShell>
  );
}
