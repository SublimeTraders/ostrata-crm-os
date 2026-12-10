import { getTranslations } from "next-intl/server";

import { AdminServerError } from "@/components/admin/admin-server-error";
import { SeatsUsageBar } from "@/components/workspace/seats-usage-bar";
import { WorkspaceSettingsPageHeader } from "@/components/workspace/workspace-settings-page-header";
import { WorkspaceSettingsPageShell } from "@/components/workspace/workspace-settings-page-shell";
import { WorkspaceMembersSection } from "@/components/workspace/workspace-members-section";
import { getPlatformBillingPlan } from "@/lib/billing/platform-billing-plan";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { getWorkspaceSeatSummary } from "@/lib/workspace/seats";
import { listWorkspaceMembersForOrg } from "@/lib/workspace/workspace-users";

export const metadata = { title: "Members — Setup" };
export const dynamic = "force-dynamic";

export default async function WorkspaceMembersPage() {
  const [t, tEyebrow, tSeats] = await Promise.all([
    getTranslations("configure.pages.members"),
    getTranslations("configure.eyebrows"),
    getTranslations("configure.seats"),
  ]);
  const membership = await requireWorkspaceAdmin();
  const [result, seatSummary, plan] = await Promise.all([
    listWorkspaceMembersForOrg(membership.organizationId),
    getWorkspaceSeatSummary(
      createServiceRoleClient(),
      membership.organizationId,
    ),
    getPlatformBillingPlan(),
  ]);

  return (
    <WorkspaceSettingsPageShell>
      <div className="flex flex-col gap-[length:var(--space-8)] lg:flex-row lg:items-start lg:justify-between lg:gap-[length:var(--space-10)]">
        <WorkspaceSettingsPageHeader
          eyebrow={tEyebrow("access")}
          title={t("title")}
          description={t("description")}
        />
        <SeatsUsageBar
          variant="inline"
          className="w-full max-w-xs shrink-0 lg:pt-[length:var(--space-6)]"
          consumed={seatSummary.consumed}
          total={seatSummary.total}
          label={tSeats("title")}
          consumedLabel={tSeats("consumed")}
          availableLabel={tSeats("available")}
        />
      </div>
      {result.ok ? (
        <WorkspaceMembersSection
          members={result.rows}
          currentUserId={membership.userId}
          availableSeats={seatSummary.available}
          monthlyAmountCents={plan.monthlyAmountCents}
          yearlyDiscountPercent={plan.yearlyDiscountPercent}
          currency={plan.currency}
        />
      ) : (
        <AdminServerError
          title={
            result.error === "service_role_unconfigured"
              ? "Configuration required"
              : "Could not load members"
          }
          message={result.message}
          hint={
            result.error === "service_role_unconfigured"
              ? "Add SUPABASE_SERVICE_ROLE_KEY to your environment."
              : "Confirm workspace_member_invites exists in Supabase."
          }
        />
      )}
    </WorkspaceSettingsPageShell>
  );
}
