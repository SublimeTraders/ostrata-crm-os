import { firstAllowedPlatformAdminPath } from "@/lib/admin/platform-admin-permissions";
import { getPlatformAdminSession } from "@/lib/admin/require-platform-admin";
import { redirect } from "next/navigation";

export default async function AdminIndexPage() {
  const { permissions } = await getPlatformAdminSession();
  const destination = firstAllowedPlatformAdminPath(permissions);
  if (!destination) {
    redirect("/dashboard/operations");
  }
  redirect(destination);
}
