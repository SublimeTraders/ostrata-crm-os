import { getTranslations } from "next-intl/server";

import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { CreatePermissionProfileForm } from "@/components/workspace/create-permission-profile-form";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export async function generateMetadata() {
  const t = await getTranslations("configure.metadata");
  return { title: t("permissionsNew") };
}

export const dynamic = "force-dynamic";

export default async function NewPermissionProfilePage() {
  const [t, tEyebrow, tPermissions] = await Promise.all([
    getTranslations("configure.pages.permissionsNew"),
    getTranslations("configure.eyebrows"),
    getTranslations("configure.pages.permissions"),
  ]);
  await requireWorkspaceAdmin();

  return (
    <WorkspaceSettingsPageShell>
      <ConfigureBackLink href="/dashboard/permissions" label={tPermissions("title")} />
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("access")}
        title={t("title")}
        description={t("description")}
      />
      <CreatePermissionProfileForm />
    </WorkspaceSettingsPageShell>
  );
}
