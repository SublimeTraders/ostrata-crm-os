import type { SupabaseClient } from "@supabase/supabase-js";

import { resolveMemberDisplayNames } from "@/lib/operations/pilot-threads-db";
import {
  liveViewPreviewCacheBustUrl,
} from "@/lib/live-views/live-view-preview-storage";
import type {
  LiveViewContext,
  LiveViewListItem,
  LiveViewProfileShare,
  LiveViewRecord,
  LiveViewShareMember,
  LiveViewThread,
} from "@/lib/live-views/types";
import type { PilotMessage } from "@/lib/operations/types";

type LiveViewRow = {
  id: string;
  organization_id: string;
  owner_user_id: string;
  title: string;
  description: string;
  prompt: string;
  html: string;
  html_version: number;
  preview_storage_path: string | null;
  context: LiveViewContext | null;
  source_thread_id: string | null;
  created_at: string;
  updated_at: string;
};

function mapRow(
  row: LiveViewRow,
  extras?: { isOwner?: boolean; ownerDisplayName?: string; sharedWithCount?: number },
): LiveViewRecord {
  return {
    id: row.id,
    organizationId: row.organization_id,
    ownerUserId: row.owner_user_id,
    title: row.title,
    description: row.description ?? "",
    prompt: row.prompt,
    html: row.html,
    htmlVersion: row.html_version,
    context: row.context ?? { schemaIds: [], schemaNames: [] },
    sourceThreadId: row.source_thread_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    previewStoragePath: row.preview_storage_path,
    isOwner: extras?.isOwner ?? false,
    ownerDisplayName: extras?.ownerDisplayName,
    sharedWithCount: extras?.sharedWithCount,
  };
}

export async function insertLiveView(
  client: SupabaseClient,
  input: {
    organizationId: string;
    ownerUserId: string;
    title: string;
    prompt: string;
    html: string;
    context: LiveViewContext;
    sourceThreadId?: string | null;
  },
): Promise<{ ok: true; view: LiveViewRecord } | { ok: false; error: string }> {
  const { data, error } = await client
    .from("live_views")
    .insert({
      organization_id: input.organizationId,
      owner_user_id: input.ownerUserId,
      title: input.title,
      prompt: input.prompt,
      html: input.html,
      context: input.context,
      source_thread_id: input.sourceThreadId ?? null,
    })
    .select("*")
    .single();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "Failed to create view" };
  }

  const { error: threadError } = await client.from("live_view_threads").insert({
    view_id: data.id,
    organization_id: input.organizationId,
    owner_user_id: input.ownerUserId,
    messages: [],
  });

  if (threadError) {
    await client.from("live_views").delete().eq("id", data.id);
    return { ok: false, error: threadError.message };
  }

  return { ok: true, view: mapRow(data as LiveViewRow, { isOwner: true }) };
}

export async function updateLiveViewTitle(
  client: SupabaseClient,
  viewId: string,
  title: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmed = title.trim();
  if (!trimmed) {
    return { ok: false, error: "Title is required." };
  }
  if (trimmed.length > 120) {
    return { ok: false, error: "Title must be 120 characters or fewer." };
  }

  const { error } = await client
    .from("live_views")
    .update({
      title: trimmed,
      updated_at: new Date().toISOString(),
    })
    .eq("id", viewId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function updateLiveViewDescription(
  client: SupabaseClient,
  viewId: string,
  description: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const trimmed = description.trim();
  if (trimmed.length > 280) {
    return { ok: false, error: "Description must be 280 characters or fewer." };
  }

  const { error } = await client
    .from("live_views")
    .update({
      description: trimmed,
      updated_at: new Date().toISOString(),
    })
    .eq("id", viewId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function updateLiveViewHtml(
  client: SupabaseClient,
  viewId: string,
  input: {
    html: string;
    htmlVersion: number;
    title?: string;
    context?: LiveViewContext;
  },
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await client
    .from("live_views")
    .update({
      html: input.html,
      html_version: input.htmlVersion,
      preview_storage_path: null,
      ...(input.title ? { title: input.title } : {}),
      ...(input.context ? { context: input.context } : {}),
      updated_at: new Date().toISOString(),
    })
    .eq("id", viewId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function updateLiveViewPreviewPath(
  client: SupabaseClient,
  viewId: string,
  previewStoragePath: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await client
    .from("live_views")
    .update({
      preview_storage_path: previewStoragePath,
      updated_at: new Date().toISOString(),
    })
    .eq("id", viewId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function getLiveViewById(
  client: SupabaseClient,
  viewId: string,
  currentUserId: string,
): Promise<{ ok: true; view: LiveViewRecord } | { ok: false; error: string }> {
  const { data, error } = await client
    .from("live_views")
    .select("*")
    .eq("id", viewId)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: error?.message ?? "View not found" };
  }

  const row = data as LiveViewRow;
  const sharedWithCount = await countLiveViewShareTargets(client, viewId);

  return {
    ok: true,
    view: mapRow(row, {
      isOwner: row.owner_user_id === currentUserId,
      sharedWithCount,
    }),
  };
}

async function countLiveViewShareTargets(
  client: SupabaseClient,
  viewId: string,
): Promise<number> {
  const [userShares, profileShares] = await Promise.all([
    client
      .from("live_view_shares")
      .select("*", { count: "exact", head: true })
      .eq("view_id", viewId),
    client
      .from("live_view_profile_shares")
      .select("*", { count: "exact", head: true })
      .eq("view_id", viewId),
  ]);

  return (userShares.count ?? 0) + (profileShares.count ?? 0);
}

export async function listLiveViewsForUser(
  client: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<LiveViewListItem[]> {
  const { data, error } = await client
    .from("live_views")
    .select("id, title, description, html_version, preview_storage_path, updated_at, owner_user_id")
    .eq("organization_id", organizationId)
    .order("updated_at", { ascending: false });

  if (error || !data?.length) {
    if (error) {
      console.error("[live-views] list accessible", error);
    }
    return [];
  }

  const viewIds = data.map((row) => row.id as string);
  const ownerIds = [
    ...new Set(
      data
        .filter((row) => row.owner_user_id !== userId)
        .map((row) => row.owner_user_id as string),
    ),
  ];

  const ownedIds = data.filter((row) => row.owner_user_id === userId).map((row) => row.id as string);

  const [shareCounts, pinnedRows, ownerNames] = await Promise.all([
    Promise.all(
      ownedIds.map(async (viewId) => [viewId, await countLiveViewShareTargets(client, viewId)] as const),
    ),
    client.from("live_view_pins").select("view_id, pinned_at").eq("user_id", userId).in("view_id", viewIds),
    resolveMemberDisplayNames(client, organizationId, ownerIds),
  ]);

  const shareCountByViewId = new Map(shareCounts);
  const pinnedViewIds = new Set((pinnedRows.data ?? []).map((row) => row.view_id as string));
  const pinnedAtByViewId = new Map(
    (pinnedRows.data ?? []).map((row) => [row.view_id as string, row.pinned_at as string]),
  );

  const items = data.map((row) => ({
    id: row.id as string,
    title: row.title as string,
    description: (row.description as string | null) ?? "",
    previewUrl: liveViewPreviewCacheBustUrl(
      row.preview_storage_path as string | null,
      Date.parse(row.updated_at as string),
    ),
    htmlVersion: row.html_version as number,
    updatedAt: row.updated_at as string,
    isOwner: row.owner_user_id === userId,
    isPinned: pinnedViewIds.has(row.id as string),
    ownerDisplayName:
      row.owner_user_id === userId
        ? "You"
        : (ownerNames.get(row.owner_user_id as string) ?? "Shared"),
    sharedWithCount: shareCountByViewId.get(row.id as string) ?? 0,
    pinnedAt: pinnedAtByViewId.get(row.id as string) ?? null,
  }));

  return items
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) {
        return a.isPinned ? -1 : 1;
      }
      if (a.isPinned && b.isPinned && a.pinnedAt && b.pinnedAt) {
        const pinDiff = Date.parse(b.pinnedAt) - Date.parse(a.pinnedAt);
        if (pinDiff !== 0) {
          return pinDiff;
        }
      }
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    })
    .map(({ pinnedAt, ...item }) => {
      void pinnedAt;
      return item;
    });
}

export async function pinLiveViewForUser(
  client: SupabaseClient,
  viewId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await client.from("live_view_pins").upsert(
    { user_id: userId, view_id: viewId, pinned_at: new Date().toISOString() },
    { onConflict: "user_id,view_id" },
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function unpinLiveViewForUser(
  client: SupabaseClient,
  viewId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await client
    .from("live_view_pins")
    .delete()
    .eq("user_id", userId)
    .eq("view_id", viewId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function deleteLiveView(
  client: SupabaseClient,
  viewId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await client.from("live_views").delete().eq("id", viewId);
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function shareLiveViewWithUsers(
  client: SupabaseClient,
  viewId: string,
  userIds: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (userIds.length === 0) return { ok: true };
  const rows = userIds.map((userId) => ({ view_id: viewId, user_id: userId }));
  const { error } = await client.from("live_view_shares").upsert(rows, {
    onConflict: "view_id,user_id",
    ignoreDuplicates: true,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function unshareLiveViewUser(
  client: SupabaseClient,
  viewId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await client
    .from("live_view_shares")
    .delete()
    .eq("view_id", viewId)
    .eq("user_id", userId);
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function listLiveViewShares(
  client: SupabaseClient,
  organizationId: string,
  viewId: string,
): Promise<LiveViewShareMember[]> {
  const { data, error } = await client
    .from("live_view_shares")
    .select("user_id")
    .eq("view_id", viewId);

  if (error || !data?.length) {
    if (error) {
      console.error("[live-views] list user shares", error);
    }
    return [];
  }

  const userIds = data.map((row) => row.user_id as string);
  const names = await resolveMemberDisplayNames(client, organizationId, userIds);

  return userIds.map((userId) => ({
    userId,
    displayName: names.get(userId) ?? "User",
  }));
}

export async function shareLiveViewWithProfiles(
  client: SupabaseClient,
  viewId: string,
  profileIds: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (profileIds.length === 0) return { ok: true };
  const rows = profileIds.map((permissionProfileId) => ({
    view_id: viewId,
    permission_profile_id: permissionProfileId,
  }));
  const { error } = await client.from("live_view_profile_shares").upsert(rows, {
    onConflict: "view_id,permission_profile_id",
    ignoreDuplicates: true,
  });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function unshareLiveViewProfile(
  client: SupabaseClient,
  viewId: string,
  permissionProfileId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await client
    .from("live_view_profile_shares")
    .delete()
    .eq("view_id", viewId)
    .eq("permission_profile_id", permissionProfileId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function listLiveViewProfileShares(
  client: SupabaseClient,
  viewId: string,
): Promise<LiveViewProfileShare[]> {
  const { data, error } = await client
    .from("live_view_profile_shares")
    .select("permission_profile_id, permission_profiles ( name )")
    .eq("view_id", viewId);

  if (error || !data?.length) {
    if (error) {
      console.error("[live-views] list profile shares", error);
    }
    return [];
  }

  return data.map((row) => {
    const profileJoin = row.permission_profiles as
      | { name: string }
      | { name: string }[]
      | null;
    const profileName = Array.isArray(profileJoin)
      ? (profileJoin[0]?.name ?? "Profile")
      : (profileJoin?.name ?? "Profile");
    return {
      permissionProfileId: row.permission_profile_id as string,
      profileName,
    };
  });
}

export async function getLiveViewThread(
  client: SupabaseClient,
  viewId: string,
): Promise<LiveViewThread | null> {
  const { data, error } = await client
    .from("live_view_threads")
    .select("id, view_id, messages, updated_at")
    .eq("view_id", viewId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  return {
    id: data.id,
    viewId: data.view_id,
    messages: Array.isArray(data.messages) ? (data.messages as PilotMessage[]) : [],
    updatedAt: data.updated_at,
  };
}

export async function saveLiveViewThreadMessages(
  client: SupabaseClient,
  viewId: string,
  messages: PilotMessage[],
): Promise<void> {
  await client
    .from("live_view_threads")
    .update({ messages, updated_at: new Date().toISOString() })
    .eq("view_id", viewId);
}
