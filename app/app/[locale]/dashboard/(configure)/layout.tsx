import "@/app/admin-platform.css";

import { getTranslations } from "next-intl/server";

import { GuestOperationsLockBanner } from "@/components/operations/guest-operations-lock";
import { AdminShellMain } from "@/components/layout/admin-shell-main";
import { CollapsibleSidebarShell } from "@/components/layout/collapsible-sidebar";
import { SeatRequiredGate } from "@/components/workspace/seat-required-gate";
import { WorkspaceSettingsSidebar } from "@/components/workspace/workspace-settings-sidebar";
import { createClient } from "@/lib/supabase/server";
import { getWorkspaceRoleLabelKey } from "@/lib/workspace/role-label";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import { countPendingJoinRequestsForOrg } from "@/lib/workspace/join-requests";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getWorkspaceBranding } from "@/lib/workspace/workspace-branding";
import { resolveSeatAccessGate } from "@/lib/workspace/seat-access-gate";

export const dynamic = "force-dynamic";

export default async function WorkspaceConfigureLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();
  const service = createServiceRoleClient();
  const [branding, pendingApprovalsCount, tShell, tRoles, seatGate] =
    await Promise.all([
      getWorkspaceBranding(supabase, membership.organizationId),
      countPendingJoinRequestsForOrg(service, membership.organizationId),
      getTranslations("configure.shell"),
      getTranslations("configure.roles"),
      resolveSeatAccessGate(membership),
    ]);

  return (
    <CollapsibleSidebarShell
      storageKey="ostrata-sidebar-setup"
      sidebarLabel={tShell("sidebarLabel")}
      layoutClassName="platform-admin-layout"
      sidebarClassName="platform-admin-sidebar"
      mainClassName="platform-admin-main"
      expandInMainHeader
      sidebar={
        <WorkspaceSettingsSidebar
          organizationName={branding.workspaceName}
          avatarUrl={branding.avatarUrl}
          roleLabel={tRoles(getWorkspaceRoleLabelKey(membership.role))}
          pendingApprovalsCount={pendingApprovalsCount}
        />
      }
    >
      <AdminShellMain expandLabel={tShell("expandLabel")}>
        <SeatRequiredGate
          locked={seatGate.locked}
          lockBanner={
            <GuestOperationsLockBanner
              canClaimSeat={seatGate.canClaimSeat}
              canPurchaseSeats={seatGate.canPurchaseSeats}
              canStartSubscription={seatGate.canStartSubscription}
              trialEnded={seatGate.trialEnded}
              seatsLapsed={seatGate.seatsLapsed}
            />
          }
        >
          {children}
        </SeatRequiredGate>
      </AdminShellMain>
    </CollapsibleSidebarShell>
  );
}
