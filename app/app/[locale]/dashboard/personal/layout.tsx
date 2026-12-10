import "@/app/admin-platform.css";

import { AdminShellMain } from "@/components/layout/admin-shell-main";
import { CollapsibleSidebarShell } from "@/components/layout/collapsible-sidebar";
import { PersonalServerActionRegistry } from "@/components/workspace/personal-server-action-registry";
import { PersonalSpaceSidebar } from "@/components/workspace/personal-space-sidebar";
import { createClient } from "@/lib/supabase/server";
import { resolvePersonalProfileFields } from "@/lib/workspace/organization-member-profile";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export const dynamic = "force-dynamic";

export default async function PersonalSpaceLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const { data: memberRow } = await supabase
    .from("organization_members")
    .select("first_name, last_name, username, phone, timezone, avatar_path")
    .eq("organization_id", membership.organizationId)
    .eq("user_id", membership.userId)
    .maybeSingle();

  const profile = resolvePersonalProfileFields({
    email: user?.email,
    userMetadata: user?.user_metadata,
    membership: memberRow,
  });

  const displayName =
    [profile.firstName, profile.lastName].filter(Boolean).join(" ").trim() ||
    memberRow?.username?.trim() ||
    "You";

  return (
    <CollapsibleSidebarShell
      storageKey="ostrata-sidebar-personal"
      sidebarLabel="Personal space navigation"
      layoutClassName="platform-admin-layout"
      sidebarClassName="platform-admin-sidebar"
      mainClassName="platform-admin-main"
      expandInMainHeader
      sidebar={
        <PersonalSpaceSidebar
          displayName={displayName}
          email={user?.email}
          avatarUrl={profile.avatarUrl}
        />
      }
    >
      <PersonalServerActionRegistry />
      <AdminShellMain expandLabel="Show personal menu">{children}</AdminShellMain>
    </CollapsibleSidebarShell>
  );
}
