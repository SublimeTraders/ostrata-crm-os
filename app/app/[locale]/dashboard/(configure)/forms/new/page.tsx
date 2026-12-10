import { getTranslations } from "next-intl/server";

import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { CreateWebFormForm } from "@/components/workspace/create-web-form-form";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { createClient } from "@/lib/supabase/server";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export async function generateMetadata() {
  const t = await getTranslations("configure.metadata");
  return { title: t("formsNew") };
}

export const dynamic = "force-dynamic";

export default async function NewWebFormPage() {
  const [t, tEyebrow, tForms] = await Promise.all([
    getTranslations("configure.pages.formsNew"),
    getTranslations("configure.eyebrows"),
    getTranslations("configure.pages.forms"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );

  return (
    <WorkspaceSettingsPageShell>
      <ConfigureBackLink href="/dashboard/forms" label={tForms("title")} />
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("capture")}
        title={t("title")}
        description={t("description")}
      />
      <CreateWebFormForm
        objects={schemas.map((schema) => ({
          id: schema.id,
          name: schema.name,
          apiName: schema.apiName,
        }))}
      />
    </WorkspaceSettingsPageShell>
  );
}
