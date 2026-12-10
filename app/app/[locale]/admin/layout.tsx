import "@/app/admin-platform.css";

import { PlatformAdminSidebar } from "@/components/admin/platform-admin-sidebar";
import { AdminShellMain } from "@/components/layout/admin-shell-main";
import { CollapsibleSidebarShell } from "@/components/layout/collapsible-sidebar";
import { loadPlatformAdminShell } from "@/lib/admin/require-platform-admin";

export const dynamic = "force-dynamic";

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const { newFeedbackCount, permissions } = await loadPlatformAdminShell();

  return (
    <CollapsibleSidebarShell
      storageKey="ostrata-sidebar-platform"
      sidebarLabel="Platform navigation"
      layoutClassName="platform-admin-layout"
      sidebarClassName="platform-admin-sidebar"
      mainClassName="platform-admin-main"
      expandInMainHeader
      sidebar={
        <PlatformAdminSidebar
          newFeedbackCount={newFeedbackCount}
          permissions={permissions}
        />
      }
    >
      <AdminShellMain expandLabel="Show platform menu">{children}</AdminShellMain>
    </CollapsibleSidebarShell>
  );
}
