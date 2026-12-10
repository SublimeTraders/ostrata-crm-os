import { getTranslations } from "next-intl/server";

import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { RegistryIntegrationSection } from "@/components/workspace/registry-integration-section";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { getWorkspaceRegistrySettings } from "@/lib/integrations/registry/workspace-settings";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const metadata = {
  title: "French registry — Integrations",
};

export const dynamic = "force-dynamic";

export default async function RegistryIntegrationPage() {
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.integrationsRegistry"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const settings = await getWorkspaceRegistrySettings(membership.organizationId);

  return (
    <WorkspaceSettingsPageShell>
      <ConfigureBackLink href="/dashboard/integrations" label="Integrations" />
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("integrations")}
        title={t("title")}
        description={t("description")}
      />
      <RegistryIntegrationSection enabled={settings.enabled} />
    </WorkspaceSettingsPageShell>
  );
}
