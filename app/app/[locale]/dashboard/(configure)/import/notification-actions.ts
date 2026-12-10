"use server";

import { revalidatePath } from "next/cache";

import { markNotificationRead } from "@/lib/notifications/workspace-notifications";
import { createClient } from "@/lib/supabase/server";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export async function markImportNotificationReadAction(notificationId: string): Promise<void> {
  await requireWorkspaceAdmin();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return;
  }

  await markNotificationRead(supabase, user.id, notificationId);
  revalidatePath("/dashboard/import/history");
}
