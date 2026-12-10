import type { SupabaseClient } from "@supabase/supabase-js";

import { isValidApiName, toApiName } from "@/lib/workspace/api-name";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { listCustomObjectSchemasEnsuringDefaults } from "@/lib/workspace/custom-object-schemas";
import { tryCreateServiceRoleClient } from "@/lib/supabase/try-service-role-client";
import {
  FULL_PERMISSION_CAPABILITIES,
  GUEST_PERMISSION_CAPABILITIES,
  isGuestProfile,
  isPermissionProfileLocked,
  isStandardUserProfile,
  isWorkspaceAdminProfile,
  parsePermissionProfileRow,
  parsePermissionProfileWithCapabilities,
  serializePermissionCapabilities,
  STANDARD_USER_TEMPLATE_CAPABILITIES,
  type PermissionCapabilities,
  type PermissionProfileRow,
} from "@/lib/workspace/permission-profiles";

export type PermissionProfileListItem = PermissionProfileRow & {
  memberCount: number;
  pendingInviteCount: number;
};

export type PermissionProfileDetail = PermissionProfileRow & {
  permissions: PermissionCapabilities;
  memberCount: number;
  pendingInviteCount: number;
  isLocked: boolean;
};

async function countMembersByProfile(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .from("organization_members")
    .select("permission_profile_id")
    .eq("organization_id", organizationId);

  if (error) {
    console.error("[permission-profile-service] member counts", error);
    return new Map();
  }

  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    const id = row.permission_profile_id as string;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

async function countPendingInvitesByProfile(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<Map<string, number>> {
  const { data, error } = await supabase
    .from("workspace_member_invites")
    .select("permission_profile_id")
    .eq("organization_id", organizationId)
    .eq("status", "pending");

  if (error) {
    console.error("[permission-profile-service] invite counts", error);
    return new Map();
  }

  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    const id = row.permission_profile_id as string;
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

export async function listPermissionProfilesForOrg(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<PermissionProfileListItem[]> {
  const [profilesResult, memberCounts, inviteCounts] = await Promise.all([
    supabase
      .from("permission_profiles")
      .select("id, organization_id, api_name, name, description, is_system")
      .or(`organization_id.is.null,organization_id.eq.${organizationId}`)
      .order("is_system", { ascending: false })
      .order("name", { ascending: true }),
    countMembersByProfile(supabase, organizationId),
    countPendingInvitesByProfile(supabase, organizationId),
  ]);

  if (profilesResult.error) {
    throw profilesResult.error;
  }

  return (profilesResult.data ?? []).map((row) => {
    const profile = parsePermissionProfileRow(row);
    return {
      ...profile,
      memberCount: memberCounts.get(profile.id) ?? 0,
      pendingInviteCount: inviteCounts.get(profile.id) ?? 0,
    };
  });
}

export async function getPermissionProfileDetail(
  supabase: SupabaseClient,
  organizationId: string,
  profileId: string,
): Promise<PermissionProfileDetail | null> {
  const { data, error } = await supabase
    .from("permission_profiles")
    .select("id, organization_id, api_name, name, description, is_system, permissions")
    .eq("id", profileId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return null;
  }

  const profile = parsePermissionProfileWithCapabilities(data);
  if (profile.organizationId !== null && profile.organizationId !== organizationId) {
    return null;
  }

  const [memberCounts, inviteCounts] = await Promise.all([
    countMembersByProfile(supabase, organizationId),
    countPendingInvitesByProfile(supabase, organizationId),
  ]);

  const isLocked = isPermissionProfileLocked(profile);
  const permissions = isWorkspaceAdminProfile(profile)
    ? { ...FULL_PERMISSION_CAPABILITIES }
    : isGuestProfile(profile)
      ? { ...GUEST_PERMISSION_CAPABILITIES }
      : profile.permissions;

  return {
    ...profile,
    permissions,
    memberCount: memberCounts.get(profile.id) ?? 0,
    pendingInviteCount: inviteCounts.get(profile.id) ?? 0,
    isLocked,
  };
}

export async function loadSchemasForPermissionMatrix(
  supabase: SupabaseClient,
  organizationId: string,
): Promise<{ schemas: CustomObjectSchemaListItem[]; error: string | null }> {
  const { data: schemas, error } = await listCustomObjectSchemasEnsuringDefaults(
    supabase,
    organizationId,
  );
  return { schemas: schemas ?? [], error: error ?? null };
}

function uniqueApiName(base: string, existing: Set<string>): string {
  let candidate = base;
  let n = 2;
  while (existing.has(candidate)) {
    candidate = `${base}_${n}`;
    n += 1;
  }
  return candidate;
}

export async function createCustomPermissionProfile(
  supabase: SupabaseClient,
  organizationId: string,
  input: { name: string; description?: string; apiName?: string },
): Promise<
  | { ok: true; profileId: string }
  | { ok: false; error: "invalid_name" | "invalid_api_name" | "api_name_taken" | "insert_failed" }
> {
  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: "invalid_name" };
  }

  const { data: existing } = await supabase
    .from("permission_profiles")
    .select("api_name")
    .or(`organization_id.is.null,organization_id.eq.${organizationId}`);

  const existingNames = new Set((existing ?? []).map((r) => r.api_name as string));

  let apiName = input.apiName?.trim() ? input.apiName.trim().toLowerCase() : toApiName(name);
  if (!apiName) {
    return { ok: false, error: "invalid_api_name" };
  }
  if (!isValidApiName(apiName)) {
    return { ok: false, error: "invalid_api_name" };
  }
  if (existingNames.has(apiName)) {
    apiName = uniqueApiName(apiName, existingNames);
  }

  const permissions = serializePermissionCapabilities({
    ...STANDARD_USER_TEMPLATE_CAPABILITIES,
  });

  const { data, error } = await supabase
    .from("permission_profiles")
    .insert({
      organization_id: organizationId,
      api_name: apiName,
      name,
      description: input.description?.trim() || null,
      is_system: false,
      permissions,
    })
    .select("id")
    .single();

  if (error) {
    console.error("[permission-profile-service] create", error);
    if (error.code === "23505") {
      return { ok: false, error: "api_name_taken" };
    }
    return { ok: false, error: "insert_failed" };
  }

  return { ok: true, profileId: data.id };
}

export async function updatePermissionProfile(
  supabase: SupabaseClient,
  organizationId: string,
  profileId: string,
  input: {
    name?: string;
    description?: string | null;
    permissions?: PermissionCapabilities;
  },
): Promise<
  | { ok: true }
  | {
      ok: false;
      error:
        | "not_found"
        | "locked"
        | "invalid_name"
        | "update_failed";
    }
> {
  const detail = await getPermissionProfileDetail(supabase, organizationId, profileId);
  if (!detail) {
    return { ok: false, error: "not_found" };
  }
  if (detail.isLocked) {
    return { ok: false, error: "locked" };
  }

  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };

  if (input.name !== undefined) {
    const name = input.name.trim();
    if (!name) {
      return { ok: false, error: "invalid_name" };
    }
    patch.name = name;
  }

  if (input.description !== undefined) {
    patch.description = input.description?.trim() || null;
  }

  if (input.permissions !== undefined) {
    patch.permissions = serializePermissionCapabilities(input.permissions);
  }

  let updateClient: SupabaseClient = supabase;
  if (detail.organizationId === null && isStandardUserProfile(detail)) {
    const service = tryCreateServiceRoleClient();
    if (!service.ok) {
      console.error("[permission-profile-service] update service client", service.message);
      return { ok: false, error: "update_failed" };
    }
    updateClient = service.client;
  }

  let query = updateClient.from("permission_profiles").update(patch).eq("id", profileId);

  if (detail.organizationId === null) {
    query = query.is("organization_id", null);
  } else {
    query = query.eq("organization_id", organizationId);
  }

  const { error } = await query;

  if (error) {
    console.error("[permission-profile-service] update", error);
    return { ok: false, error: "update_failed" };
  }

  return { ok: true };
}

export async function deleteCustomPermissionProfile(
  supabase: SupabaseClient,
  organizationId: string,
  profileId: string,
): Promise<
  | { ok: true }
  | {
      ok: false;
      error:
        | "not_found"
        | "system_profile"
        | "in_use"
        | "delete_failed";
      memberCount?: number;
      pendingInviteCount?: number;
    }
> {
  const detail = await getPermissionProfileDetail(supabase, organizationId, profileId);
  if (!detail) {
    return { ok: false, error: "not_found" };
  }

  if (detail.isSystem && detail.organizationId === null) {
    return { ok: false, error: "system_profile" };
  }

  if (detail.organizationId === null) {
    return { ok: false, error: "system_profile" };
  }

  const inUse = detail.memberCount + detail.pendingInviteCount;
  if (inUse > 0) {
    return {
      ok: false,
      error: "in_use",
      memberCount: detail.memberCount,
      pendingInviteCount: detail.pendingInviteCount,
    };
  }

  const { error } = await supabase
    .from("permission_profiles")
    .delete()
    .eq("id", profileId)
    .eq("organization_id", organizationId)
    .eq("is_system", false);

  if (error) {
    console.error("[permission-profile-service] delete", error);
    return { ok: false, error: "delete_failed" };
  }

  return { ok: true };
}

export function canDeleteProfile(profile: PermissionProfileListItem): boolean {
  return !profile.isSystem && profile.organizationId !== null;
}
