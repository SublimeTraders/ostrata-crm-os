"use server";

import { revalidatePath } from "next/cache";

import { createClient } from "@/lib/supabase/server";
import type { PermissionCapabilities } from "@/lib/workspace/permission-profiles";
import {
  createCustomPermissionProfile,
  deleteCustomPermissionProfile,
  getPermissionProfileDetail,
  listPermissionProfilesForOrg,
  loadSchemasForPermissionMatrix,
  updatePermissionProfile,
} from "@/lib/workspace/permission-profile-service";
import { requireWorkspaceAdmin } from "@/lib/workspace/require-workspace-admin";

export async function listPermissionProfilesAction() {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  try {
    const profiles = await listPermissionProfilesForOrg(supabase, membership.organizationId);
    return { ok: true as const, profiles };
  } catch (error) {
    console.error("[permissions] list", error);
    return { ok: false as const, error: "load_failed" as const };
  }
}

export async function getPermissionProfileEditorDataAction(profileId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  try {
    const [profile, { schemas, error: schemaError }] = await Promise.all([
      getPermissionProfileDetail(supabase, membership.organizationId, profileId),
      loadSchemasForPermissionMatrix(supabase, membership.organizationId),
    ]);

    if (!profile) {
      return { ok: false as const, error: "not_found" as const };
    }

    return {
      ok: true as const,
      profile,
      schemas,
      schemaError,
    };
  } catch (error) {
    console.error("[permissions] detail", error);
    return { ok: false as const, error: "load_failed" as const };
  }
}

export async function createPermissionProfileAction(input: {
  name: string;
  description?: string;
  apiName?: string;
}) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const result = await createCustomPermissionProfile(supabase, membership.organizationId, input);

  if (!result.ok) {
    return result;
  }

  revalidatePath("/dashboard/permissions");
  return result;
}

export async function updatePermissionProfileAction(input: {
  profileId: string;
  name?: string;
  description?: string | null;
  permissions?: PermissionCapabilities;
}) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const result = await updatePermissionProfile(
    supabase,
    membership.organizationId,
    input.profileId,
    {
      name: input.name,
      description: input.description,
      permissions: input.permissions,
    },
  );

  if (!result.ok) {
    return result;
  }

  revalidatePath("/dashboard/permissions");
  revalidatePath(`/dashboard/permissions/${input.profileId}`);
  return result;
}

export async function deletePermissionProfileAction(profileId: string) {
  const membership = await requireWorkspaceAdmin();
  const supabase = await createClient();

  const result = await deleteCustomPermissionProfile(
    supabase,
    membership.organizationId,
    profileId,
  );

  if (!result.ok) {
    return result;
  }

  revalidatePath("/dashboard/permissions");
  return result;
}
