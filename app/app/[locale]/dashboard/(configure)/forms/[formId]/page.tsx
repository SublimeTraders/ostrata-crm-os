import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";

import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { WebFormEditorShell } from "@/components/workspace/web-form-editor-shell";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { createClient } from "@/lib/supabase/server";
import { loadWebFormBuilderContext } from "@/lib/workspace/web-forms";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ formId: string }>;
};

export async function generateMetadata({ params }: Props) {
  const { formId } = await params;
  const [t, membership] = await Promise.all([
    getTranslations("configure.metadata"),
    requireWorkspaceAdmin(),
  ]);
  const supabase = await createClient();
  const context = await loadWebFormBuilderContext(
    supabase,
    membership.organizationId,
    formId,
  );

  if (!context.ok) {
    return { title: t("formDetailFallback") };
  }

  return { title: t("formDetail", { name: context.form.name }) };
}

export default async function WebFormEditorPage({ params }: Props) {
  const { formId } = await params;
  const [tForms, membership] = await Promise.all([
    getTranslations("configure.pages.forms"),
    requireWorkspaceAdmin(),
  ]);
  const supabase = await createClient();
  const [context, siteOrigin] = await Promise.all([
    loadWebFormBuilderContext(supabase, membership.organizationId, formId),
    getAuthRedirectOrigin(),
  ]);

  if (!context.ok) {
    notFound();
  }

  return (
    <WorkspaceSettingsPageShell>
      <ConfigureBackLink href="/dashboard/forms" label={tForms("title")} />
      <WebFormEditorShell
        form={context.form}
        schema={context.schema}
        siteOrigin={siteOrigin ?? ""}
      />
    </WorkspaceSettingsPageShell>
  );
}
