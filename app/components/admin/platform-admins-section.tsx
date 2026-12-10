import { PlatformAdminsTable } from "@/components/admin/platform-admins-table";
import { listPlatformAdminDirectory } from "@/lib/admin/platform-admin-directory";
import type { PlatformAdminPermissions } from "@/lib/admin/platform-admin-permissions";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";

export async function PlatformAdminsSection({
  currentUserId,
  grantorPermissions,
}: {
  currentUserId: string;
  grantorPermissions: PlatformAdminPermissions;
}) {
  const serviceResult = tryCreateServiceRoleClient();
  if (!serviceResult.ok) {
    return (
      <p className="text-[length:var(--text-sm)] text-[var(--danger)]">
        Could not load platform admins.
      </p>
    );
  }

  const admins = await listPlatformAdminDirectory(serviceResult.client);

  return (
    <PlatformAdminsTable
      rows={admins}
      currentUserId={currentUserId}
      grantorPermissions={grantorPermissions}
    />
  );
}
