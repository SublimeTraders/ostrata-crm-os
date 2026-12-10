import { getTranslations } from "next-intl/server";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { PermissionProfilesSection } from "@/components/workspace/permission-profiles-section";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { createClient } from "@/lib/supabase/server";
import { listPermissionProfilesForOrg } from "@/lib/workspace/permission-profile-service";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const metadata = { title: "Permissions — Setup" };
export const dynamic = "force-dynamic";

export default async function WorkspacePermissionsPage() {
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.permissions"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  let profiles;
  try {
    profiles = await listPermissionProfilesForOrg(supabase, membership.organizationId);
  } catch (error) {
    console.error("[dashboard/permissions]", error);
    const tErr = await getTranslations("configure.serverError.loadPermissions");
    return (
      <WorkspaceSettingsPageShell>
        <AdminServerError
          title={tErr("title")}
          message={tErr("message")}
        />
      </WorkspaceSettingsPageShell>
    );
  }

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("access")}
        title={t("title")}
        description={t("description")}
      />
      <PermissionProfilesSection profiles={profiles} />
    </WorkspaceSettingsPageShell>
  );
}
