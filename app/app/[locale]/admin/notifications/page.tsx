import { PlatformAdminPageHeader } from "@/components/admin/platform-admin-page-header";
import { PlatformAdminPageShell } from "@/components/admin/platform-admin-page-shell";
import { PlatformNotificationCenterPanel } from "@/components/admin/platform-notification-center-panel";
import { requirePlatformAdminPage } from "@/lib/admin/require-platform-admin";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

export const metadata = {
  title: "Notification Center — Platform",
};

export const dynamic = "force-dynamic";

export default async function PlatformNotificationCenterPage() {
  await requirePlatformAdminPage("communications");

  const supabase = createServiceRoleClient();
  const { data: orgs } = await supabase
    .from("organizations")
    .select("id, name")
    .eq("is_active", true)
    .order("name", { ascending: true });

  return (
    <PlatformAdminPageShell>
      <PlatformAdminPageHeader
        eyebrow="In-app"
        title="Notification Center"
        description="Send an in-app notification to every member of all workspaces, or a selected subset. Delivered to the workspace notification bell."
      />
      <PlatformNotificationCenterPanel
        organizations={(orgs ?? []).map((org) => ({
          id: org.id as string,
          name: (org.name as string) || "Workspace",
        }))}
      />
    </PlatformAdminPageShell>
  );
}
