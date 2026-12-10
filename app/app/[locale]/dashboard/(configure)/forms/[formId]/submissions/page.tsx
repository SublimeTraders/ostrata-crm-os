import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ExternalLink, Globe } from "lucide-react";

import { Link as AppLink } from "@/i18n/navigation";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { ConfigureBackLink } from "@/components/workspace/configure-back-link";
import { WebFormSubmissionsSection } from "@/components/workspace/web-form-submissions-section";
import { Button } from "@/components/ui/button";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { createClient } from "@/lib/supabase/server";
import { getWebFormDetail, listWebFormSubmissions } from "@/lib/workspace/web-forms";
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
  const form = await getWebFormDetail(supabase, membership.organizationId, formId);

  if (!form) {
    return { title: t("formSubmissionsFallback") };
  }

  return { title: t("formSubmissions", { name: form.name }) };
}

export default async function WebFormSubmissionsPage({ params }: Props) {
  const { formId } = await params;
  const [t, tEyebrow, tServerError] = await Promise.all([
    getTranslations("configure.pages.formSubmissions"),
    getTranslations("configure.eyebrows"),
    getTranslations("configure.serverError.loadSubmissions"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  let form;
  let submissions;

  try {
    form = await getWebFormDetail(supabase, membership.organizationId, formId);
    if (form) {
      submissions = await listWebFormSubmissions(
        supabase,
        membership.organizationId,
        formId,
      );
    }
  } catch (error) {
    console.error("[dashboard/forms/submissions]", error);
    return (
      <WorkspaceSettingsPageShell>
        <AdminServerError
          title={tServerError("title")}
          message={tServerError("message")}
        />
      </WorkspaceSettingsPageShell>
    );
  }

  if (!form) {
    notFound();
  }

  return (
    <WorkspaceSettingsPageShell>
      <ConfigureBackLink
        href={{ pathname: "/dashboard/forms/[formId]", params: { formId } }}
        label={form.name}
      />
      <div className="flex flex-wrap items-start justify-between gap-[length:var(--space-4)]">
        <WorkspaceSettingsPageHeader
          eyebrow={tEyebrow("capture")}
          title={t("title")}
          description={t("description", { form: form.name })}
        />
        <div className="flex flex-wrap gap-[length:var(--space-2)]">
          {form.status === "published" ? (
            <Button asChild variant="outline">
              <Link href={`/f/${formId}`} target="_blank" rel="noreferrer">
                <Globe className="size-4" aria-hidden />
                {t("viewForm")}
                <ExternalLink className="size-3.5 opacity-60" aria-hidden />
              </Link>
            </Button>
          ) : null}
          <Button asChild variant="outline">
            <AppLink href={{ pathname: "/dashboard/forms/[formId]", params: { formId } }}>
              {t("editForm")}
            </AppLink>
          </Button>
        </div>
      </div>
      <WebFormSubmissionsSection
        formId={formId}
        schemaId={form.schemaId}
        submissions={submissions ?? []}
      />
    </WorkspaceSettingsPageShell>
  );
}
