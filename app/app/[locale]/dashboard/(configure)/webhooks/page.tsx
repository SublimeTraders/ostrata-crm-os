import { headers } from "next/headers";
import { getTranslations } from "next-intl/server";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { SetupHelpHeaderCompact } from "@/components/help/setup-help-header-compact";
import { WebhooksSection } from "@/components/workspace/webhooks/webhooks-section";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { listInboundWebhooksForOrg } from "@/lib/workspace/inbound-webhooks";
import { listOutboundWebhooksForOrg } from "@/lib/workspace/outbound-webhooks";
import { listPermissionProfilesForOrg } from "@/lib/workspace/permission-profile-service";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { listWebhookDeliveryLogs } from "@/lib/workspace/webhook-logs";
import { createClient } from "@/lib/supabase/server";

export const metadata = {
  title: "Webhooks — Setup",
};

export const dynamic = "force-dynamic";

export default async function WorkspaceWebhooksPage() {
  const [t, tEyebrow] = await Promise.all([
    getTranslations("configure.pages.webhooks"),
    getTranslations("configure.eyebrows"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

  const [outboundResult, inboundResult, schemas, profiles, logsResult] = await Promise.all([
    listOutboundWebhooksForOrg(supabase, membership.organizationId),
    listInboundWebhooksForOrg(supabase, membership.organizationId),
    listCustomObjectSchemasEnsuringDefaults(supabase, membership.organizationId),
    listPermissionProfilesForOrg(supabase, membership.organizationId),
    listWebhookDeliveryLogs(supabase, membership.organizationId, {
      dateFrom: sevenDaysAgo.toISOString(),
      limit: 50,
    }),
  ]);

  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const protocol = headerStore.get("x-forwarded-proto") ?? "https";
  const baseUrl = host ? `${protocol}://${host}` : "";
  const { getPlatformBillingPlan } = await import("@/lib/billing/platform-billing-plan");
  const plan = await getPlatformBillingPlan();

  return (
    <WorkspaceSettingsPageShell>
      <div className="flex flex-col gap-[length:var(--space-6)] lg:flex-row lg:items-start lg:justify-between">
        <WorkspaceSettingsPageHeader
          eyebrow={tEyebrow("integrations")}
          title={t("title")}
          description={t("description")}
        />
        <SetupHelpHeaderCompact
          sectionId="setup-webhooks"
          className="shrink-0 lg:mt-[length:var(--space-2)]"
        />
      </div>
      {outboundResult.ok && inboundResult.ok && logsResult.ok ? (
        <WebhooksSection
          organizationId={membership.organizationId}
          baseUrl={baseUrl}
          outbound={outboundResult.rows}
          inbound={inboundResult.rows}
          schemas={schemas.data}
          profiles={profiles}
          initialLogs={logsResult.rows}
          initialLogsTotal={logsResult.total}
          isWorkspaceAdmin
          monthlyAmountCents={plan.monthlyAmountCents}
          yearlyDiscountPercent={plan.yearlyDiscountPercent}
          currency={plan.currency}
        />
      ) : (
        <AdminServerError
          title={t("title")}
          message={
            !outboundResult.ok
              ? outboundResult.error
              : !inboundResult.ok
                ? inboundResult.error
                : logsResult.ok
                  ? "Unknown error"
                  : logsResult.error
          }
        />
      )}
    </WorkspaceSettingsPageShell>
  );
}
