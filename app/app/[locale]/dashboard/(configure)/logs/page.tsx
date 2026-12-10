import { getTranslations } from "next-intl/server";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { SetupHelpHeaderCompact } from "@/components/help/setup-help-header-compact";
import { WorkspaceLogsSection } from "@/components/workspace/logs/workspace-logs-section";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { listMcpInteractionLogs, listWorkspaceActivityLogs } from "@/lib/workspace/workspace-logs";
import { listWorkspaceMembersForOrg } from "@/lib/workspace/workspace-users";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Logs — Setup",
};

export const dynamic = "force-dynamic";

export default async function WorkspaceLogsPage() {
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.logs"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const [activityResult, mcpResult, membersResult] = await Promise.all([
    listWorkspaceActivityLogs(supabase, membership.organizationId, {
      dateFrom: sevenDaysAgo.toISOString(),
      limit: 50,
    }),
    listMcpInteractionLogs(supabase, membership.organizationId, {
      dateFrom: sevenDaysAgo.toISOString(),
      limit: 50,
    }),
    listWorkspaceMembersForOrg(membership.organizationId),
  ]);

  const members =
    membersResult.ok
      ? membersResult.rows
          .filter(
            (row): row is Extract<(typeof membersResult.rows)[number], { kind: "member" }> =>
              row.kind === "member" && Boolean(row.userId),
          )
          .map((row) => ({
            userId: row.userId,
            displayName: row.displayName,
          }))
      : [];

  return (
    <WorkspaceSettingsPageShell>
      <div className="flex flex-col gap-[length:var(--space-6)] lg:flex-row lg:items-start lg:justify-between">
        <WorkspaceSettingsPageHeader
          eyebrow={tEyebrow("access")}
          title={t("title")}
          description={t("description")}
        />
        <SetupHelpHeaderCompact
          sectionId="setup-logs"
          className="shrink-0 lg:mt-[length:var(--space-2)]"
        />
      </div>
      {activityResult.ok && mcpResult.ok ? (
        <WorkspaceLogsSection
          initialActivityLogs={activityResult.rows}
          initialActivityTotal={activityResult.total}
          initialMcpLogs={mcpResult.rows}
          initialMcpTotal={mcpResult.total}
          members={members}
        />
      ) : (
        <AdminServerError
          title={t("title")}
          message={
            !activityResult.ok
              ? activityResult.error
              : !mcpResult.ok
                ? mcpResult.error
                : "Could not load logs."
          }
        />
      )}
    </WorkspaceSettingsPageShell>
  );
}
