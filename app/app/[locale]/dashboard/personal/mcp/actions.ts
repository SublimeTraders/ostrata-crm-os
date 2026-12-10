"use server";

import { revalidatePath } from "next/cache";
import { isRedirectError } from "next/dist/client/components/redirect-error";

import {
  createMemberMcpConnection,
  listMemberMcpConnectionsForUser,
  revokeMemberMcpConnection,
} from "@/lib/mcp/member-connections";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { createClient } from "@/lib/supabase/server";

const MCP_PATHS = ["/dashboard/personal/mcp"] as const;

function revalidateMcpPage() {
  for (const path of MCP_PATHS) {
    revalidatePath(path);
  }
}

export async function createMemberMcpConnectionAction(name?: string) {
  try {
    const membership = await requireWorkspaceMembership();
    const { memberHasProSeat } = await import("@/lib/billing/plan-entitlements");
    const { createServiceRoleClient } = await import(
      "@/lib/supabase/service-role"
    );
    const hasPro = await memberHasProSeat(
      createServiceRoleClient(),
      membership.organizationId,
      membership.userId,
    );
    if (!hasPro) {
      return { ok: false as const, error: "needs_pro" as const };
    }

    const supabase = await createClient();

    return await createMemberMcpConnection(supabase, {
      organizationId: membership.organizationId,
      userId: membership.userId,
      name,
    });
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    console.error("[member-mcp-action] create", error);
    return { ok: false as const, error: "unknown" as const };
  }
}

export async function revokeMemberMcpConnectionAction(connectionId: string) {
  try {
    const membership = await requireWorkspaceMembership();
    const supabase = await createClient();

    const result = await revokeMemberMcpConnection(
      supabase,
      membership.organizationId,
      membership.userId,
      connectionId,
    );

    if (result.ok) {
      revalidateMcpPage();
    }

    return result;
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    console.error("[member-mcp-action] revoke", error);
    return { ok: false as const, error: "unknown" as const };
  }
}

export async function listMemberMcpConnectionsAction() {
  try {
    const membership = await requireWorkspaceMembership();
    const supabase = await createClient();
    return await listMemberMcpConnectionsForUser(
      supabase,
      membership.organizationId,
      membership.userId,
    );
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }
    console.error("[member-mcp-action] list", error);
    return { ok: false as const, error: "unknown" };
  }
}
