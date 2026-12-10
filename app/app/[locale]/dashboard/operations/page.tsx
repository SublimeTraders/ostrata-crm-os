import { Suspense } from "react";

import { getTranslations } from "next-intl/server";

import { OperationsWorkspace } from "@/components/operations/operations-workspace";
import { GuestOperationsLockBanner } from "@/components/operations/guest-operations-lock";
import { getAppLocale } from "@/lib/i18n/locale";
import { ensureDefaultPilotThreadForUser } from "@/lib/operations/pilot-threads-db";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { buildPilotRecordPermissions } from "@/lib/operations/member-record-permissions";
import { getMemberPermissionCapabilities } from "@/lib/workspace/member-permissions";
import {
  isWorkspaceAdminRole,
  requireWorkspaceMembership,
} from "@/lib/workspace/membership";
import { filterVisibleSchemas } from "@/lib/workspace/permission-resolution";
import { GUEST_PERMISSION_CAPABILITIES } from "@/lib/workspace/permission-profiles";
import { getWorkspaceBranding } from "@/lib/workspace/workspace-branding";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";
import { firstNameFromMemberFields } from "@/lib/operations/pilot-message-author";
import { resolveMemberAvatarUrl } from "@/lib/workspace/member-avatar";
import { hasPilotAiConfigured } from "@/lib/ai/model-router";
import { resolveSeatAccessGate } from "@/lib/workspace/seat-access-gate";
import { isUsersSchema } from "@/lib/workspace/users-schema";

import "@/app/admin-platform.css";
import "@/app/operations.css";

export async function generateMetadata() {
  const t = await getTranslations("operations");
  return { title: t("title") };
}

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function OperationsPage() {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return null;
  }

  const locale = await getAppLocale();

  await ensureDefaultPilotThreadForUser(
    createServiceRoleClient(),
    membership.organizationId,
    membership.userId,
    locale,
  );

  const branding = await getWorkspaceBranding(supabase, membership.organizationId);

  const capabilities = await getMemberPermissionCapabilities(
    supabase,
    membership.organizationId,
    membership.userId,
  );

  const seatGate = await resolveSeatAccessGate(membership);
  const isGuest = seatGate.locked;
  const canClaimSeat = seatGate.canClaimSeat;
  const canPurchaseSeats = seatGate.canPurchaseSeats;

  const { data: allSchemas, error: schemasError } =
    await listCustomObjectSchemasEnsuringDefaults(supabase, membership.organizationId);

  const initialSchemas = filterVisibleSchemas(allSchemas ?? [], capabilities, {
    guestStandardOnly: isGuest,
  }).filter((schema) => !isUsersSchema(schema));
  const recordPermissions = buildPilotRecordPermissions(
    isGuest ? GUEST_PERMISSION_CAPABILITIES : capabilities,
    initialSchemas,
  );

  const workspaceDefaultCurrency = await getWorkspaceDefaultCurrency(
    supabase,
    membership.organizationId,
  );

  const { data: memberProfile } = await supabase
    .from("organization_members")
    .select("first_name, last_name, username, avatar_path")
    .eq("organization_id", membership.organizationId)
    .eq("user_id", membership.userId)
    .maybeSingle();

  const currentUserFirstName = firstNameFromMemberFields(memberProfile ?? {});
  const currentUserAvatarUrl = resolveMemberAvatarUrl({
    avatarPath: memberProfile?.avatar_path,
    userMetadata: user.user_metadata,
  });

  return (
    <Suspense fallback={null}>
      <div className="relative min-h-[50vh]">
        <div className={isGuest ? "pointer-events-none select-none" : undefined}>
          <OperationsWorkspace
            key={membership.organizationId}
            organizationId={membership.organizationId}
            currentUserId={membership.userId}
            currentUserFirstName={currentUserFirstName}
            currentUserAvatarUrl={currentUserAvatarUrl}
            workspaceName={branding.workspaceName}
            pilotName={branding.pilotName}
            workspaceAvatarUrl={branding.avatarUrl}
            workspaceDefaultCurrency={workspaceDefaultCurrency}
            recordPermissions={recordPermissions}
            initialSchemas={initialSchemas}
            initialSchemasError={schemasError}
            aiConfigured={hasPilotAiConfigured()}
            viewerIsWorkspaceAdmin={!isGuest && isWorkspaceAdminRole(membership.role)}
          />
        </div>
        {isGuest ? (
          <GuestOperationsLockBanner
            canClaimSeat={canClaimSeat}
            canPurchaseSeats={canPurchaseSeats}
            canStartSubscription={seatGate.canStartSubscription}
            trialEnded={seatGate.trialEnded}
            seatsLapsed={seatGate.seatsLapsed}
          />
        ) : null}
      </div>
    </Suspense>
  );
}
