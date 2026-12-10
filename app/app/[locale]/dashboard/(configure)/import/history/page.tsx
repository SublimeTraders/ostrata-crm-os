import { getTranslations } from "next-intl/server";

import { ImportHistorySection } from "@/components/import/import-history-section";
import { WorkspaceNotificationsBanner } from "@/components/import/workspace-notifications-banner";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { deleteStaleImportDraftsForOrg, listImportJobsForOrg } from "@/lib/import/import-jobs";
import { IMPORT_STALE_DRAFT_MAX_AGE_MS } from "@/lib/import/types";
import {
  listUnreadNotificationsForUser,
  WORKSPACE_NOTIFICATION_TYPE,
} from "@/lib/notifications/workspace-notifications";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const metadata = { title: "Import history — Setup" };
export const dynamic = "force-dynamic";

export default async function WorkspaceImportHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ job?: string }>;
}) {
  const membership = await requireWorkspaceAdmin();
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.importHistory"),
    getTranslations("configure.eyebrows"),
  ]);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const params = await searchParams;

  await deleteStaleImportDraftsForOrg(
    supabase,
    membership.organizationId,
    IMPORT_STALE_DRAFT_MAX_AGE_MS,
  );

  const [jobs, notifications] = await Promise.all([
    listImportJobsForOrg(supabase, membership.organizationId),
    user
      ? listUnreadNotificationsForUser(supabase, user.id, {
          types: [WORKSPACE_NOTIFICATION_TYPE.importJob],
        })
      : Promise.resolve([]),
  ]);

  const draftCount = jobs.filter((job) => job.status === "draft").length;

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("data")}
        title={t("title")}
        description={t("description")}
      />
      <WorkspaceNotificationsBanner notifications={notifications} />
      <ImportHistorySection jobs={jobs} highlightJobId={params.job ?? null} draftCount={draftCount} />
    </WorkspaceSettingsPageShell>
  );
}
