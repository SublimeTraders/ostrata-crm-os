import { getTranslations } from "next-intl/server";

import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { InviteMemberForm } from "@/components/workspace/invite-member-form";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { listAssignablePermissionProfiles } from "@/lib/workspace/workspace-users";
import { AdminServerError } from "@/components/admin/admin-server-error";

export async function generateMetadata() {
  const t = await getTranslations("configure.metadata");
  return { title: t("membersNew") };
}

export const dynamic = "force-dynamic";

export default async function AddWorkspaceMemberPage() {
  const [t, tEyebrow, tMembers, tServerError] = await Promise.all([
    getTranslations("configure.pages.membersNew"),
    getTranslations("configure.eyebrows"),
    getTranslations("configure.pages.members"),
    getTranslations("configure.serverError.configurationRequired"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const serviceResult = tryCreateServiceRoleClient();

  if (!serviceResult.ok) {
    return (
      <WorkspaceSettingsPageShell>
        <ConfigureBackLink href="/dashboard/members" label={tMembers("title")} />
        <AdminServerError title={tServerError("title")} message={serviceResult.message} />
      </WorkspaceSettingsPageShell>
    );
  }

  const profiles = await listAssignablePermissionProfiles(
    serviceResult.client,
    membership.organizationId,
  );

  return (
    <WorkspaceSettingsPageShell>
      <ConfigureBackLink href="/dashboard/members" label={tMembers("title")} />
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("access")}
        title={t("title")}
        description={t("description")}
      />
      <InviteMemberForm profiles={profiles} />
    </WorkspaceSettingsPageShell>
  );
}
