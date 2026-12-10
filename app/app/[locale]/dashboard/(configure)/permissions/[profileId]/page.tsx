import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { PermissionProfileEditor } from "@/components/workspace/permission-profile-editor";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { createClient } from "@/lib/supabase/server";
import {
  getPermissionProfileDetail,
  loadSchemasForPermissionMatrix,
} from "@/lib/workspace/permission-profile-service";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ profileId: string }> };

export async function generateMetadata({ params }: PageProps) {
  const { profileId } = await params;
  const [t, membership] = await Promise.all([
    getTranslations("configure.metadata"),
    requireWorkspaceAdmin(),
  ]);
  const supabase = await createClient();
  const profile = await getPermissionProfileDetail(
    supabase,
    membership.organizationId,
    profileId,
  );
  return {
    title: profile
      ? t("permissionProfileDetail", { name: profile.name })
      : t("permissionProfileDetailFallback"),
  };
}

export default async function PermissionProfileDetailPage({ params }: PageProps) {
  const { profileId } = await params;
  const [tPages, tEyebrow, tPermissions, tServerError] = await Promise.all([
    getTranslations("configure.pages"),
    getTranslations("configure.eyebrows"),
    getTranslations("configure.pages.permissions"),
    getTranslations("configure.serverError.loadObjects"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const [profile, { schemas, error: schemaError }] = await Promise.all([
    getPermissionProfileDetail(supabase, membership.organizationId, profileId),
    loadSchemasForPermissionMatrix(supabase, membership.organizationId),
  ]);

  if (!profile) {
    notFound();
  }

  return (
    <WorkspaceSettingsPageShell>
      <div className="perm-editor-page">
        <ConfigureBackLink href="/dashboard/permissions" label={tPermissions("title")} />
        <WorkspaceSettingsPageHeader
          eyebrow={tEyebrow("access")}
          title={profile.name}
          description={
            profile.description ??
            (profile.isLocked
              ? tPages("permissionProfileLocked.description")
              : tPages("permissionProfileDefault.description"))
          }
        />
        {schemaError ? (
          <AdminServerError
            title={tServerError("title")}
            message={schemaError}
            hint={tServerError("hint")}
          />
        ) : (
          <PermissionProfileEditor profile={profile} schemas={schemas} />
        )}
      </div>
    </WorkspaceSettingsPageShell>
  );
}
