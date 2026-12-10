import { getComposioReconnectNoticeStateAction } from "@/app/[locale]/dashboard/composio-reconnect-actions";
import { BillingAccessBanner } from "@/components/billing/billing-access-banner";
import { ComposioReconnectNoticeModal } from "@/components/workspace/composio-reconnect-notice-modal";
import { getOrganizationBillingState } from "@/lib/billing/organization-billing";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const membership = await requireWorkspaceMembership();
  const [billing, reconnectNotice] = await Promise.all([
    getOrganizationBillingState(
      createServiceRoleClient(),
      membership.organizationId,
    ),
    getComposioReconnectNoticeStateAction(),
  ]);
  const isWorkspaceAdmin =
    membership.role === "owner" || membership.role === "admin";

  return (
    <>
      {billing ? (
        <BillingAccessBanner
          billingStatus={billing.billingStatus}
          isWorkspaceAdmin={isWorkspaceAdmin}
        />
      ) : null}
      <ComposioReconnectNoticeModal initial={reconnectNotice} />
      {children}
    </>
  );
}
