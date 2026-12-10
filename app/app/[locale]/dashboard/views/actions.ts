"use server";

import { revalidatePath } from "next/cache";
import { unstable_noStore } from "next/cache";

import { executeModifyLiveViewTool } from "@/lib/ai/execute-modify-live-view";
import { getAppLocale } from "@/lib/i18n/locale";
import {
  deleteLiveView,
  getLiveViewById,
  getLiveViewThread,
  listLiveViewProfileShares,
  listLiveViewShares,
  listLiveViewsForUser,
  pinLiveViewForUser,
  saveLiveViewThreadMessages,
  shareLiveViewWithProfiles,
  shareLiveViewWithUsers,
  unpinLiveViewForUser,
  unshareLiveViewProfile,
  unshareLiveViewUser,
  updateLiveViewDescription,
  updateLiveViewPreviewPath,
  updateLiveViewTitle,
} from "@/lib/live-views/live-views-db";
import {
  LIVE_VIEW_PREVIEWS_BUCKET,
  liveViewPreviewCacheBustUrl,
  liveViewPreviewPublicUrl,
  liveViewPreviewStoragePath,
} from "@/lib/live-views/live-view-preview-storage";
import { loadLiveViewRuntimeSeed } from "@/lib/live-views/live-view-service";
import type {
  LiveViewProfileShare,
  LiveViewRuntimeSeed,
  LiveViewShareMember,
  LiveViewShareProfileCandidate,
} from "@/lib/live-views/types";
import { listActiveWorkspaceMembersForSharing } from "@/lib/operations/shareable-workspace-members";
import type { PilotMessage } from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { listPermissionProfilesForOrg } from "@/lib/workspace/permission-profile-service";
import { loadPilotSchemas } from "@/lib/workspace/pilot-records";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";

export type LiveViewShareCandidateMember = {
  userId: string;
  displayName: string;
  email: string | null;
};

async function loadOrgLiveViewSettings(organizationId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("organizations")
    .select("ai_model, live_view_model, live_view_model_mode")
    .eq("id", organizationId)
    .maybeSingle();
  return {
    pilotModel: data?.ai_model ?? null,
    liveViewModel: data?.live_view_model ?? null,
    liveViewModelMode: data?.live_view_model_mode ?? "auto",
  };
}

export async function listLiveViewsAction(): Promise<
  | { ok: true; items: Awaited<ReturnType<typeof listLiveViewsForUser>> }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const items = await listLiveViewsForUser(
    supabase,
    membership.organizationId,
    membership.userId,
  );
  return { ok: true, items };
}

export async function getLiveViewAction(viewId: string) {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  return getLiveViewById(supabase, viewId, membership.userId);
}

export async function getLiveViewSeedAction(
  viewId: string,
): Promise<{ ok: true; seed: LiveViewRuntimeSeed } | { ok: false; error: string }> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const { schemas, error } = await loadPilotSchemas(supabase, membership.organizationId);
  if (error || !schemas) {
    return { ok: false, error: error ?? "Could not load schemas" };
  }
  const seed = await loadLiveViewRuntimeSeed(viewId, schemas);
  if (!seed) {
    return { ok: false, error: "View not found" };
  }
  return { ok: true, seed };
}

export async function renameLiveViewAction(
  viewId: string,
  title: string,
): Promise<{ ok: true; title: string } | { ok: false; error: string }> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const view = await getLiveViewById(supabase, viewId, membership.userId);
  if (!view.ok) {
    return { ok: false, error: view.error };
  }
  if (!view.view.isOwner) {
    return { ok: false, error: "Only the owner can rename this view." };
  }

  const result = await updateLiveViewTitle(supabase, viewId, title);
  if (!result.ok) {
    return result;
  }

  const trimmed = title.trim();
  revalidatePath("/dashboard/views");
  revalidatePath(`/dashboard/views/${viewId}`);

  return { ok: true, title: trimmed };
}

export async function updateLiveViewDescriptionAction(
  viewId: string,
  description: string,
): Promise<{ ok: true; description: string } | { ok: false; error: string }> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const view = await getLiveViewById(supabase, viewId, membership.userId);
  if (!view.ok) {
    return { ok: false, error: view.error };
  }
  if (!view.view.isOwner) {
    return { ok: false, error: "Only the owner can edit this view." };
  }

  const result = await updateLiveViewDescription(supabase, viewId, description);
  if (!result.ok) {
    return result;
  }

  const trimmed = description.trim();
  revalidatePath("/dashboard/views");
  revalidatePath(`/dashboard/views/${viewId}`);

  return { ok: true, description: trimmed };
}

export async function togglePinLiveViewAction(
  viewId: string,
  pinned: boolean,
): Promise<{ ok: true; pinned: boolean } | { ok: false; error: string }> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const view = await getLiveViewById(supabase, viewId, membership.userId);
  if (!view.ok) {
    return { ok: false, error: view.error };
  }

  const result = pinned
    ? await pinLiveViewForUser(supabase, viewId, membership.userId)
    : await unpinLiveViewForUser(supabase, viewId, membership.userId);

  if (!result.ok) {
    return result;
  }

  revalidatePath("/dashboard/views");
  return { ok: true, pinned };
}

export async function saveLiveViewPreviewAction(
  viewId: string,
  formData: FormData,
): Promise<{ ok: true; previewUrl: string } | { ok: false; error: string }> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const view = await getLiveViewById(supabase, viewId, membership.userId);
  if (!view.ok) {
    return { ok: false, error: view.error };
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { ok: false, error: "Preview image is required." };
  }

  if (file.size > 1024 * 1024) {
    return { ok: false, error: "Preview image is too large." };
  }

  const storagePath = (() => {
    const name = file.name.toLowerCase();
    const extension = name.endsWith(".webp") ? "webp" : "png";
    return liveViewPreviewStoragePath(membership.organizationId, viewId, extension);
  })();
  const previousPath = view.view.previewStoragePath;

  const { error: uploadError } = await supabase.storage
    .from(LIVE_VIEW_PREVIEWS_BUCKET)
    .upload(storagePath, file, {
      upsert: true,
      contentType: file.type || "image/webp",
      cacheControl: "3600",
    });

  if (uploadError) {
    return { ok: false, error: uploadError.message };
  }

  const update = await updateLiveViewPreviewPath(supabase, viewId, storagePath);
  if (!update.ok) {
    return update;
  }

  if (previousPath && previousPath !== storagePath) {
    await supabase.storage.from(LIVE_VIEW_PREVIEWS_BUCKET).remove([previousPath]);
  }

  revalidatePath("/dashboard/views");
  revalidatePath(`/dashboard/views/${viewId}`);

  const previewUrl = liveViewPreviewCacheBustUrl(storagePath, Date.now());
  return {
    ok: true,
    previewUrl: previewUrl ?? liveViewPreviewPublicUrl(storagePath) ?? "",
  };
}

export async function deleteLiveViewAction(
  viewId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const view = await getLiveViewById(supabase, viewId, membership.userId);
  if (!view.ok) {
    return { ok: false, error: view.error };
  }
  if (!view.view.isOwner) {
    return { ok: false, error: "Only the owner can delete this view." };
  }
  const result = await deleteLiveView(supabase, viewId);
  if (result.ok) {
    revalidatePath("/dashboard/views");
  }
  return result;
}

export async function listLiveViewShareCandidatesAction(viewId: string): Promise<
  | {
      ok: true;
      members: LiveViewShareCandidateMember[];
      sharedUsers: LiveViewShareMember[];
      profiles: LiveViewShareProfileCandidate[];
      sharedProfiles: LiveViewProfileShare[];
    }
  | { ok: false; error: string }
> {
  unstable_noStore();
  try {
    const membership = await requireWorkspaceMembership();
    const supabase = await createClient();
    const service = createServiceRoleClient();
    const view = await getLiveViewById(supabase, viewId, membership.userId);
    if (!view.ok) {
      return { ok: false, error: view.error };
    }
    if (!view.view.isOwner) {
      return { ok: false, error: "Only the owner can manage sharing." };
    }

    const [members, sharedUsers, profileRows, sharedProfiles] = await Promise.all([
      listActiveWorkspaceMembersForSharing(
        service,
        membership.organizationId,
        membership.userId,
      ),
      listLiveViewShares(supabase, membership.organizationId, viewId),
      listPermissionProfilesForOrg(supabase, membership.organizationId),
      listLiveViewProfileShares(supabase, viewId),
    ]);

    const sharedUserIds = new Set(sharedUsers.map((share) => share.userId));
    const sharedProfileIds = new Set(
      sharedProfiles.map((share) => share.permissionProfileId),
    );

    const { SYSTEM_PERMISSION_PROFILE_IDS } = await import(
      "@/lib/workspace/permission-profiles"
    );

    return {
      ok: true,
      members: members.filter((member) => !sharedUserIds.has(member.userId)),
      sharedUsers,
      profiles: profileRows
        .filter(
          (profile) =>
            !sharedProfileIds.has(profile.id) &&
            profile.id !== SYSTEM_PERMISSION_PROFILE_IDS.GUEST,
        )
        .map((profile) => ({
          id: profile.id,
          name: profile.name,
          description: profile.description,
          memberCount: profile.memberCount,
        })),
      sharedProfiles,
    };
  } catch (error) {
    console.error("[live-views] list share candidates", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not load sharing options.",
    };
  }
}

export async function shareLiveViewAction(
  viewId: string,
  userIds: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const membership = await requireWorkspaceMembership();
    if (membership.role === "guest") {
      return { ok: false, error: "Guests cannot share live views." };
    }
    const supabase = await createClient();
    // Seat rows for other members are not visible under user RLS — use service role.
    const seatClient = createServiceRoleClient();
    const { memberHasActiveSeat } = await import("@/lib/workspace/seats");
    if (
      !(await memberHasActiveSeat(
        seatClient,
        membership.organizationId,
        membership.userId,
      ))
    ) {
      return { ok: false, error: "Guests cannot share live views." };
    }
    // Guests cannot be share targets either.
    const seatedTargets: string[] = [];
    for (const uid of userIds) {
      if (await memberHasActiveSeat(seatClient, membership.organizationId, uid)) {
        seatedTargets.push(uid);
      }
    }
    if (seatedTargets.length === 0) {
      return { ok: false, error: "Cannot share with guests (no seat)." };
    }
    const view = await getLiveViewById(supabase, viewId, membership.userId);
    if (!view.ok) {
      return { ok: false, error: view.error };
    }
    if (!view.view.isOwner) {
      return { ok: false, error: "Only the owner can share this view." };
    }
    const result = await shareLiveViewWithUsers(supabase, viewId, seatedTargets);
    if (result.ok) {
      revalidatePath("/dashboard/views");
      revalidatePath(`/dashboard/views/${viewId}`);
    }
    return result;
  } catch (error) {
    console.error("[live-views] share users", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not share this view.",
    };
  }
}

export async function shareLiveViewWithProfilesAction(
  viewId: string,
  profileIds: string[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const membership = await requireWorkspaceMembership();
    if (membership.role === "guest") {
      return { ok: false, error: "Guests cannot share live views." };
    }
    const supabase = await createClient();
    const seatClient = createServiceRoleClient();
    const { memberHasActiveSeat } = await import("@/lib/workspace/seats");
    const { SYSTEM_PERMISSION_PROFILE_IDS } = await import(
      "@/lib/workspace/permission-profiles"
    );
    if (
      !(await memberHasActiveSeat(
        seatClient,
        membership.organizationId,
        membership.userId,
      ))
    ) {
      return { ok: false, error: "Guests cannot share live views." };
    }
    const allowedProfileIds = profileIds.filter(
      (id) => id !== SYSTEM_PERMISSION_PROFILE_IDS.GUEST,
    );
    if (allowedProfileIds.length === 0) {
      return { ok: false, error: "Cannot share with the Guest profile." };
    }
    const view = await getLiveViewById(supabase, viewId, membership.userId);
    if (!view.ok) {
      return { ok: false, error: view.error };
    }
    if (!view.view.isOwner) {
      return { ok: false, error: "Only the owner can share this view." };
    }
    const result = await shareLiveViewWithProfiles(supabase, viewId, allowedProfileIds);
    if (result.ok) {
      revalidatePath("/dashboard/views");
      revalidatePath(`/dashboard/views/${viewId}`);
    }
    return result;
  } catch (error) {
    console.error("[live-views] share profiles", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not share with profile.",
    };
  }
}

export async function unshareLiveViewAction(
  viewId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const membership = await requireWorkspaceMembership();
    const supabase = await createClient();
    const view = await getLiveViewById(supabase, viewId, membership.userId);
    if (!view.ok) {
      return { ok: false, error: view.error };
    }
    if (!view.view.isOwner) {
      return { ok: false, error: "Only the owner can manage sharing." };
    }
    const result = await unshareLiveViewUser(supabase, viewId, userId);
    if (result.ok) {
      revalidatePath("/dashboard/views");
      revalidatePath(`/dashboard/views/${viewId}`);
    }
    return result;
  } catch (error) {
    console.error("[live-views] unshare user", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not remove share.",
    };
  }
}

export async function unshareLiveViewProfileAction(
  viewId: string,
  permissionProfileId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const membership = await requireWorkspaceMembership();
    const supabase = await createClient();
    const view = await getLiveViewById(supabase, viewId, membership.userId);
    if (!view.ok) {
      return { ok: false, error: view.error };
    }
    if (!view.view.isOwner) {
      return { ok: false, error: "Only the owner can manage sharing." };
    }
    const result = await unshareLiveViewProfile(supabase, viewId, permissionProfileId);
    if (result.ok) {
      revalidatePath("/dashboard/views");
      revalidatePath(`/dashboard/views/${viewId}`);
    }
    return result;
  } catch (error) {
    console.error("[live-views] unshare profile", error);
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Could not remove profile share.",
    };
  }
}

export async function runLiveViewChatTurnAction(input: {
  viewId: string;
  userText: string;
}): Promise<
  | {
      ok: true;
      assistantMessage: PilotMessage;
      htmlVersion: number;
    }
  | { ok: false; error: string }
> {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const settings = await loadOrgLiveViewSettings(membership.organizationId);

  const view = await getLiveViewById(supabase, input.viewId, membership.userId);
  if (!view.ok) {
    return { ok: false, error: view.error };
  }
  if (!view.view.isOwner) {
    return { ok: false, error: "Only the owner can modify this view." };
  }

  const thread = await getLiveViewThread(supabase, input.viewId);
  const messages = thread?.messages ?? [];

  const userMessage: PilotMessage = {
    id: crypto.randomUUID(),
    role: "user",
    content: input.userText.trim(),
    createdAt: Date.now(),
  };

  const regenerate =
    /\b(start over|regenerate from scratch|rebuild)\b/i.test(input.userText);

  const modified = await executeModifyLiveViewTool(
    {
      view_id: input.viewId,
      change_request: input.userText.trim(),
      regenerate_from_prompt: regenerate,
    },
    {
      organizationId: membership.organizationId,
      userId: membership.userId,
      pilotModel: settings.pilotModel,
      liveViewModel: settings.liveViewModel,
      liveViewModelMode: settings.liveViewModelMode,
      locale: await getAppLocale(),
    },
  );

  if (!modified.ok) {
    return { ok: false, error: modified.error };
  }

  const assistantMessage: PilotMessage = {
    id: crypto.randomUUID(),
    role: "assistant",
    content: modified.message,
    createdAt: Date.now(),
    toolCalls: [{ name: "modify_live_view", status: "done" }],
  };

  await saveLiveViewThreadMessages(supabase, input.viewId, [
    ...messages,
    userMessage,
    assistantMessage,
  ]);

  const { emitLiveViewChatTurnLog } = await import("@/lib/workspace/emit-workspace-activity");
  emitLiveViewChatTurnLog({
    organizationId: membership.organizationId,
    userId: membership.userId,
    viewId: input.viewId,
    toolName: "modify_live_view",
  });

  revalidatePath(`/dashboard/views/${input.viewId}`);

  return {
    ok: true,
    assistantMessage,
    htmlVersion: modified.htmlVersion,
  };
}

export async function getLiveViewThreadAction(viewId: string) {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const view = await getLiveViewById(supabase, viewId, membership.userId);
  if (!view.ok) {
    return { ok: false as const, error: view.error };
  }
  const thread = await getLiveViewThread(supabase, viewId);
  return { ok: true as const, messages: thread?.messages ?? [] };
}
