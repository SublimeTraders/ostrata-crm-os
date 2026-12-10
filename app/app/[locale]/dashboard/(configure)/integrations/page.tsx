import { getTranslations } from "next-intl/server";

import { IntegrationsGrid } from "@/components/workspace/integrations-grid";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { loadIntegrationCardSnapshots } from "@/lib/integrations/integration-registry";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const metadata = {
  title: "Integrations — Setup",
};

export const dynamic = "force-dynamic";

export default async function WorkspaceIntegrationsPage() {
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.integrations"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const integrations = await loadIntegrationCardSnapshots(membership.organizationId);

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("setup")}
        title={t("title")}
        description={t("description")}
      />
      <IntegrationsGrid integrations={integrations} />
    </WorkspaceSettingsPageShell>
  );
}
