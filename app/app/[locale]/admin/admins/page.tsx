import { Suspense } from "react";

import { AdminTableSkeleton } from "@/components/admin/admin-table-skeleton";
import { InvitePlatformAdminForm } from "@/components/admin/invite-platform-admin-form";
import { PlatformAdminInvitesSection } from "@/components/admin/platform-admin-invites-section";
import { PlatformAdminsSection } from "@/components/admin/platform-admins-section";
import { PlatformAdminPageHeader } from "@/components/admin/platform-admin-page-header";
import { PlatformAdminPageShell } from "@/components/admin/platform-admin-page-shell";
import { requirePlatformAdminPage } from "@/lib/admin/require-platform-admin";

export const metadata = {
  title: "Platform admins — Platform",
};

export const dynamic = "force-dynamic";

export default async function PlatformAdminsPage() {
  const { userId, permissions } = await requirePlatformAdminPage("admins");

  return (
    <PlatformAdminPageShell>
      <PlatformAdminPageHeader
        eyebrow="Team"
        title="Platform admins"
        description="Invite-only onboarding with page-level access. Require MFA per admin when they should use an authenticator for platform access. At least one active admin must keep full permissions."
      />

      <section aria-labelledby="invite-platform-admin-heading" className="platform-admin-section">
        <h2
          id="invite-platform-admin-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          Invite platform admin
        </h2>
        <InvitePlatformAdminForm grantorPermissions={permissions} />
      </section>

      <section aria-labelledby="active-platform-admins-heading" className="platform-admin-section">
        <h2
          id="active-platform-admins-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          Active platform admins
        </h2>
        <Suspense fallback={<AdminTableSkeleton rows={3} columns={5} />}>
          <PlatformAdminsSection
            currentUserId={userId}
            grantorPermissions={permissions}
          />
        </Suspense>
      </section>

      <section aria-labelledby="pending-platform-admin-invites-heading" className="platform-admin-section">
        <h2
          id="pending-platform-admin-invites-heading"
          className="text-[length:var(--text-2xs)] font-semibold uppercase tracking-[length:var(--tracking-caps)] text-[var(--fg-3)]"
        >
          Pending invites
        </h2>
        <Suspense fallback={<AdminTableSkeleton rows={2} columns={5} />}>
          <PlatformAdminInvitesSection />
        </Suspense>
      </section>
    </PlatformAdminPageShell>
  );
}
