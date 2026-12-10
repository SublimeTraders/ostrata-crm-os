"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";
import {
  createWorkspaceApiKey,
  revokeWorkspaceApiKey,
} from "@/lib/workspace/workspace-api-keys";

const API_CONFIGURE_PATHS = ["/dashboard/api"] as const;

function revalidateApiConfigure() {
  for (const path of API_CONFIGURE_PATHS) {
    revalidatePath(path);
  }
}

export type CreateApiKeyActionResult =
  | { ok: true; id: string; secret: string; keyPrefix: string }
  | {
      ok: false;
      error:
        | "invalid_name"
        | "invalid_profile"
        | "unauthorized"
        | "needs_pro"
        | "unknown";
      message?: string;
    };

export async function createApiKeyAction(
  name: string,
  permissionProfileId: string,
): Promise<CreateApiKeyActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const { memberHasProSeat } = await import("@/lib/billing/plan-entitlements");
  const { createServiceRoleClient } = await import(
    "@/lib/supabase/service-role"
  );
  if (
    !(await memberHasProSeat(
      createServiceRoleClient(),
      membership.organizationId,
      user.id,
    ))
  ) {
    return { ok: false, error: "needs_pro" };
  }

  const result = await createWorkspaceApiKey(supabase, {
    organizationId: membership.organizationId,
    name,
    permissionProfileId,
    createdBy: user.id,
  });

  if (!result.ok) {
    return result;
  }

  revalidateApiConfigure();
  return result;
}

export type RevokeApiKeyActionResult =
  | { ok: true }
  | {
      ok: false;
      error: "not_found" | "already_revoked" | "unauthorized" | "unknown";
    };

export async function revokeApiKeyAction(keyId: string): Promise<RevokeApiKeyActionResult> {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { ok: false, error: "unauthorized" };
  }

  const result = await revokeWorkspaceApiKey(
    supabase,
    membership.organizationId,
    keyId,
  );

  if (result.ok) {
    revalidateApiConfigure();
  }

  return result;
}