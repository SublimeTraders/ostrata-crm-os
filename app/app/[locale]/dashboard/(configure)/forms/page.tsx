import { getTranslations } from "next-intl/server";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { FormsSection } from "@/components/workspace/forms-section";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { createClient } from "@/lib/supabase/server";
import { listWebFormsForOrg } from "@/lib/workspace/web-forms";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export async function generateMetadata() {
  const t = await getTranslations("configure.metadata");
  return { title: t("forms") };
}
export const dynamic = "force-dynamic";

export default async function WorkspaceFormsPage() {
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.forms"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  let forms;
  try {
    forms = await listWebFormsForOrg(supabase, membership.organizationId);
  } catch (error) {
    console.error("[dashboard/forms]", error);
    const tErr = await getTranslations("configure.serverError.loadForms");
    return (
      <WorkspaceSettingsPageShell>
        <AdminServerError
          title={tErr("title")}
          message={tErr("message")}
          hint={tErr("hint")}
        />
      </WorkspaceSettingsPageShell>
    );
  }

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("capture")}
        title={t("title")}
        description={t("description")}
      />
      <FormsSection forms={forms} />
    </WorkspaceSettingsPageShell>
  );
}
