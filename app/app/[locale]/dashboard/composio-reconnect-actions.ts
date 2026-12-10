"use server";

import { unstable_noStore } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export type ComposioReconnectNoticeState = {
  show: boolean;
  isWorkspaceAdmin: boolean;
};

export async function getComposioReconnectNoticeStateAction(): Promise<ComposioReconnectNoticeState> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const isWorkspaceAdmin =
    membership.role === "owner" || membership.role === "admin";

  const service = createServiceRoleClient();
  const { data, error } = await service
    .from("organization_members")
    .select("composio_reconnect_notice_pending")
    .eq("organization_id", membership.organizationId)
    .eq("user_id", membership.userId)
    .maybeSingle();

  if (error) {
    // Column missing / schema lag — do not block dashboard.
    if (error.code === "PGRST204" || error.code === "42703") {
      return { show: false, isWorkspaceAdmin };
    }
    console.error("[composio-reconnect] load notice", error);
    return { show: false, isWorkspaceAdmin };
  }

  return {
    show: Boolean(
      (data as { composio_reconnect_notice_pending?: boolean } | null)
        ?.composio_reconnect_notice_pending,
    ),
    isWorkspaceAdmin,
  };
}

export async function dismissComposioReconnectNoticeAction(): Promise<
  { ok: true } | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return { ok: false, error: "Not signed in." };
  }

  const service = createServiceRoleClient();
  const { error } = await service
    .from("organization_members")
    .update({ composio_reconnect_notice_pending: false })
    .eq("organization_id", membership.organizationId)
    .eq("user_id", membership.userId);

  if (error) {
    console.error("[composio-reconnect] dismiss", error);
    return { ok: false, error: "Could not save." };
  }

  return { ok: true };
}
