import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { WorkspaceApiSection } from "@/components/workspace/workspace-api-section";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { listPermissionProfilesForOrg } from "@/lib/workspace/permission-profile-service";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { listWorkspaceApiKeysForOrg } from "@/lib/workspace/workspace-api-keys";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "API — Setup",
};

export const dynamic = "force-dynamic";

export default async function WorkspaceApiPage() {
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.api"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const [keysResult, profiles] = await Promise.all([
    listWorkspaceApiKeysForOrg(supabase, membership.organizationId),
    listPermissionProfilesForOrg(supabase, membership.organizationId),
  ]);

  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const protocol = headerStore.get("x-forwarded-proto") ?? "https";
  const baseUrl = host ? `${protocol}://${host}` : "";

  const { getPlatformBillingPlan } = await import("@/lib/billing/platform-billing-plan");
  const plan = await getPlatformBillingPlan();

  return (
    <WorkspaceSettingsPageShell>
      <WorkspaceSettingsPageHeader
        eyebrow={tEyebrow("integrations")}
        title={t("title")}
        description={t("description")}
      />
      {keysResult.ok ? (
        <WorkspaceApiSection
          keys={keysResult.rows}
          profiles={profiles}
          baseUrl={baseUrl}
          isWorkspaceAdmin
          monthlyAmountCents={plan.monthlyAmountCents}
          yearlyDiscountPercent={plan.yearlyDiscountPercent}
          currency={plan.currency}
        />
      ) : (
        <AdminServerError
          title="Could not load API keys"
          message={keysResult.error}
          hint="Confirm workspace_api_keys exists in Supabase."
        />
      )}
    </WorkspaceSettingsPageShell>
  );
}
