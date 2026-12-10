import { getTranslations } from "next-intl/server";

import { Link } from "@/i18n/navigation";
import { ImportWizard } from "@/components/import/import-wizard";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { createClient } from "@/lib/supabase/server";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export const metadata = { title: "Data import — Setup" };
export const dynamic = "force-dynamic";

export default async function WorkspaceImportPage() {
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.import"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const { data: schemas } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    membership.organizationId,
  );

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("data")}
        title={t("title")}
        description={t("description")}
      />
      <p className="-mt-[length:var(--space-4)] text-[length:var(--text-sm)]">
        <Link href="/dashboard/import/history" className="text-[var(--accent)] hover:underline">
          {t("viewHistory")}
        </Link>
      </p>
      <ImportWizard schemas={schemas} />
    </WorkspaceSettingsPageShell>
  );
}
