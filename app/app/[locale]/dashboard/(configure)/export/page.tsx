import { getTranslations } from "next-intl/server";

import { ExportNotificationsBanner } from "@/components/workspace/data-export/export-notifications-banner";
import { DataExportSection } from "@/components/workspace/data-export/data-export-section";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { loadExportPageData } from "@/app/[locale]/dashboard/(configure)/export/actions";
import {
  listUnreadNotificationsForUser,
  WORKSPACE_NOTIFICATION_TYPE,
} from "@/lib/notifications/workspace-notifications";
import { createClient } from "@/lib/supabase/server";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const metadata = { title: "Data export — Setup" };
export const dynamic = "force-dynamic";

export default async function WorkspaceExportPage({
  searchParams,
}: {
  searchParams: Promise<{ job?: string; page?: string }>;
}) {
  const membership = await requireWorkspaceAdmin();
  const [t, tEyebrow, params] = await Promise.all([
    getTranslations("configure.pages.dataExport"),
    getTranslations("configure.eyebrows"),
    searchParams,
  ]);
  const historyPage = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const [schemasResult, pageData, notifications] = await Promise.all([
    listCustomObjectSchemasEnsuringDefaults(supabase, membership.organizationId),
    loadExportPageData(historyPage),
    user
      ? listUnreadNotificationsForUser(supabase, user.id, {
          types: [WORKSPACE_NOTIFICATION_TYPE.exportJob],
        })
      : Promise.resolve([]),
  ]);
  const schemas = schemasResult.data ?? [];

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("data")}
        title={t("title")}
        description={t("description")}
      />
      <ExportNotificationsBanner notifications={notifications} />
      <DataExportSection
        schemas={schemas}
        schedule={pageData.schedule}
        history={pageData.history}
        timezone={pageData.timezone}
        highlightJobId={params.job ?? null}
      />
    </WorkspaceSettingsPageShell>
  );
}
