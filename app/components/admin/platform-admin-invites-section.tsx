import {
  PlatformAdminInvitesTable,
  type PlatformAdminInviteTableRow,
} from "@/components/admin/platform-admin-invites-table";
import { buildPlatformAdminInviteUrl } from "@/lib/admin/build-platform-admin-invite-url";
import { listPlatformAdminInvites } from "@/lib/admin/platform-admin-invite-row";
import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";

export async function PlatformAdminInvitesSection() {
  const serviceResult = tryCreateServiceRoleClient();
  if (!serviceResult.ok) {
    return (
      <p className="text-[length:var(--text-sm)] text-[var(--danger)]">
        Could not load pending invites.
      </p>
    );
  }

  const [invites, origin] = await Promise.all([
    listPlatformAdminInvites(serviceResult.client),
    getAuthRedirectOrigin(),
  ]);

  const inviteRows: PlatformAdminInviteTableRow[] = invites.map((invite) => ({
    ...invite,
    inviteUrl: origin ? buildPlatformAdminInviteUrl(origin, invite.token, invite.locale) : "",
  }));

  return <PlatformAdminInvitesTable rows={inviteRows} />;
}
