import type { SupabaseClient, User } from "@supabase/supabase-js";

import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { readAvatarFromUserMetadata } from "@/lib/workspace/organization-member-profile";
import {
  WORKSPACE_AVATARS_BUCKET,
  workspaceAvatarPublicUrl,
} from "@/lib/workspace/workspace-branding";

export function memberAvatarStoragePath(
  organizationId: string,
  userId: string,
  mimeType: string,
  uploadedAtMs: number = Date.now(),
): string | null {
  const ext =
    mimeType === "image/jpeg"
      ? "jpg"
      : mimeType === "image/png"
        ? "png"
        : mimeType === "image/webp"
          ? "webp"
          : mimeType === "image/gif"
            ? "gif"
            : null;
  if (!ext) {
    return null;
  }
  return `${organizationId}/members/${userId}/avatar-${uploadedAtMs}.${ext}`;
}

export function resolveMemberAvatarUrl(input: {
  avatarPath?: string | null;
  userMetadata?: User["user_metadata"];
}): string | null {
  const uploaded = workspaceAvatarPublicUrl(input.avatarPath);
  if (uploaded) {
    return uploaded;
  }
  const oauth = readAvatarFromUserMetadata(input.userMetadata);
  return oauth || null;
}

export async function resolveMemberAvatarUrls(
  organizationId: string,
  userIds: string[],
): Promise<Map<string, string | null>> {
  const map = new Map<string, string | null>();
  const unique = [...new Set(userIds)];
  if (unique.length === 0) {
    return map;
  }

  const service = createServiceRoleClient();
  const { data: rows, error } = await service
    .from("organization_members")
    .select("user_id, avatar_path")
    .eq("organization_id", organizationId)
    .in("user_id", unique);

  if (error) {
    console.error("[member-avatar] resolve paths", error);
  }

  const pathByUser = new Map(
    (rows ?? []).map((row) => [row.user_id, row.avatar_path as string | null]),
  );

  const needsOAuth = unique.filter((userId) => !pathByUser.get(userId)?.trim());
  const oauthByUser = new Map<string, string | null>();

  await Promise.all(
    needsOAuth.map(async (userId) => {
      const { data, error: userError } = await service.auth.admin.getUserById(userId);
      if (userError || !data.user) {
        oauthByUser.set(userId, null);
        return;
      }
      oauthByUser.set(userId, readAvatarFromUserMetadata(data.user.user_metadata) || null);
    }),
  );

  for (const userId of unique) {
    const path = pathByUser.get(userId);
    map.set(
      userId,
      path?.trim()
        ? workspaceAvatarPublicUrl(path)
        : (oauthByUser.get(userId) ?? null),
    );
  }

  return map;
}

export type SetMemberAvatarPathResult =
  | { ok: true; avatarPath: string; avatarUrl: string }
  | { ok: false; error: "not_found" | "unknown" };

export async function setMemberAvatarPath(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
  avatarPath: string,
): Promise<SetMemberAvatarPathResult> {
  const { data, error } = await supabase
    .from("organization_members")
    .update({ avatar_path: avatarPath })
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .select("user_id")
    .maybeSingle();

  if (error) {
    console.error("[member-avatar] set path", error);
    return { ok: false, error: "unknown" };
  }
  if (!data) {
    return { ok: false, error: "not_found" };
  }

  return {
    ok: true,
    avatarPath,
    avatarUrl: workspaceAvatarPublicUrl(avatarPath) ?? "",
  };
}

export type ClearMemberAvatarResult =
  | { ok: true }
  | { ok: false; error: "not_found" | "unknown" };

export async function clearMemberAvatarPath(
  supabase: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<ClearMemberAvatarResult> {
  const { data, error } = await supabase
    .from("organization_members")
    .update({ avatar_path: null })
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .select("user_id")
    .maybeSingle();

  if (error) {
    console.error("[member-avatar] clear path", error);
    return { ok: false, error: "unknown" };
  }
  if (!data) {
    return { ok: false, error: "not_found" };
  }
  return { ok: true };
}

export { WORKSPACE_AVATARS_BUCKET };
