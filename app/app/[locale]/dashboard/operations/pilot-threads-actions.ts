"use server";

import { unstable_noStore } from "next/cache";

import { getAppLocale } from "@/lib/i18n/locale";
import { requirePilotActor } from "@/lib/operations/pilot-thread-auth";
import {
  userCanAccessPilotThread,
} from "@/lib/operations/pilot-thread-access";
import {
  createPilotThreadForActor,
  getPilotThreadForActor,
  listPilotThreadsForActor,
  prefetchPilotThreadListsForActor,
  savePilotThreadForActor,
} from "@/lib/operations/pilot-threads-service";
import {
  resolveMemberDisplayNames,
  type PilotThreadListItem,
} from "@/lib/operations/pilot-threads-db";
import type {
  PilotChatThread,
  PilotCreateDraft,
  PilotMessage,
  PilotThreadListMode,
  PilotThreadShareMember,
} from "@/lib/operations/types";
import { listActiveWorkspaceMembersForSharing } from "@/lib/operations/shareable-workspace-members";
import {
  pinPilotThreadForUser,
  unpinPilotThreadForUser,
} from "@/lib/operations/pilot-thread-pins-db";

export type ShareableWorkspaceMember = {
  userId: string;
  displayName: string;
  email: string | null;
  isShared: boolean;
};

export async function listPilotThreadsAction(mode: PilotThreadListMode): Promise<{
  ok: true;
  threads: PilotThreadListItem[];
} | { ok: false; error: string }> {
  unstable_noStore();

  const actor = await requirePilotActor();
  if (!actor) {
    return { ok: false, error: "not_authenticated" };
  }

  const threads = await listPilotThreadsForActor(actor, mode);
  return { ok: true, threads };
}

export async function prefetchPilotThreadListsAction(): Promise<
  | { ok: true; personal: PilotThreadListItem[]; shared: PilotThreadListItem[] }
  | { ok: false; error: string }
> {
  unstable_noStore();

  const actor = await requirePilotActor();
  if (!actor) {
    return { ok: false, error: "not_authenticated" };
  }

  const lists = await prefetchPilotThreadListsForActor(actor);
  return { ok: true, ...lists };
}

export async function getPilotThreadAction(threadId: string): Promise<
  | { ok: true; thread: PilotChatThread }
  | { ok: false; error: string }
> {
  unstable_noStore();

  const actor = await requirePilotActor();
  if (!actor) {
    return { ok: false, error: "not_authenticated" };
  }

  const thread = await getPilotThreadForActor(actor, threadId);
  if (!thread) {
    return { ok: false, error: "not_found" };
  }

  return { ok: true, thread };
}

export async function createPilotThreadAction(): Promise<
  | { ok: true; thread: PilotChatThread }
  | { ok: false; error: string }
> {
  const actor = await requirePilotActor();
  if (!actor) {
    return { ok: false, error: "not_authenticated" };
  }

  const locale = await getAppLocale();
  const thread = await createPilotThreadForActor(actor, locale);
  if (!thread) {
    return { ok: false, error: "create_failed" };
  }

  return { ok: true, thread };
}

export async function savePilotThreadAction(input: {
  threadId: string;
  title: string;
  titleManuallySet: boolean;
  messages: PilotMessage[];
  createDraft: PilotCreateDraft | null;
}): Promise<{ ok: true; thread: PilotChatThread } | { ok: false; error: string }> {
  const actor = await requirePilotActor();
  if (!actor) {
    return { ok: false, error: "not_authenticated" };
  }

  const thread = await savePilotThreadForActor(actor, input);
  if (!thread) {
    return { ok: false, error: "save_failed" };
  }

  return { ok: true, thread };
}

export async function deletePilotThreadAction(
  threadId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requirePilotActor();
  if (!actor) {
    return { ok: false, error: "not_authenticated" };
  }

  const { data: row } = await actor.service
    .from("pilot_threads")
    .select("owner_user_id")
    .eq("id", threadId)
    .eq("organization_id", actor.membership.organizationId)
    .maybeSingle();

  if (!row || row.owner_user_id !== actor.user.id) {
    return { ok: false, error: "forbidden" };
  }

  const { error } = await actor.service
    .from("pilot_threads")
    .delete()
    .eq("id", threadId)
    .eq("organization_id", actor.membership.organizationId);

  if (error) {
    console.error("[pilot-threads] delete", error);
    return { ok: false, error: "delete_failed" };
  }

  return { ok: true };
}

export async function listShareableWorkspaceMembersAction(): Promise<
  | { ok: true; members: ShareableWorkspaceMember[] }
  | { ok: false; error: string }
> {
  unstable_noStore();

  const actor = await requirePilotActor();
  if (!actor) {
    return { ok: false, error: "not_authenticated" };
  }

  const rows = await listActiveWorkspaceMembersForSharing(
    actor.service,
    actor.membership.organizationId,
    actor.user.id,
  );

  return {
    ok: true,
    members: rows.map((row) => ({
      userId: row.userId,
      displayName: row.displayName,
      email: row.email,
      isShared: false,
    })),
  };
}

export async function setPilotThreadSharesAction(input: {
  threadId: string;
  sharedUserIds: string[];
}): Promise<
  | { ok: true; sharedWith: PilotThreadShareMember[] }
  | { ok: false; error: string }
> {
  const actor = await requirePilotActor();
  if (!actor) {
    return { ok: false, error: "not_authenticated" };
  }

  const { data: row, error: ownerError } = await actor.service
    .from("pilot_threads")
    .select("owner_user_id")
    .eq("id", input.threadId)
    .eq("organization_id", actor.membership.organizationId)
    .maybeSingle();

  if (ownerError || !row) {
    return { ok: false, error: "not_found" };
  }

  if (row.owner_user_id !== actor.user.id) {
    return { ok: false, error: "forbidden" };
  }

  const uniqueIds = [...new Set(input.sharedUserIds)].filter((id) => id !== actor.user.id);

  const { error: deleteError } = await actor.service
    .from("pilot_thread_shares")
    .delete()
    .eq("thread_id", input.threadId);

  if (deleteError) {
    console.error("[pilot-threads] clear shares", deleteError);
    return { ok: false, error: "share_failed" };
  }

  if (uniqueIds.length > 0) {
    const { error: insertError } = await actor.service.from("pilot_thread_shares").insert(
      uniqueIds.map((userId) => ({
        thread_id: input.threadId,
        user_id: userId,
      })),
    );

    if (insertError) {
      console.error("[pilot-threads] insert shares", insertError);
      return { ok: false, error: "share_failed" };
    }
  }

  const names = await resolveMemberDisplayNames(
    actor.service,
    actor.membership.organizationId,
    uniqueIds,
  );

  const sharedWith: PilotThreadShareMember[] = uniqueIds.map((userId) => ({
    userId,
    displayName: names.get(userId) ?? "User",
  }));

  return { ok: true, sharedWith };
}

/** Marks a shared thread as opened for the current recipient (not message updates). */
export async function markPilotThreadShareOpenedAction(
  threadId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requirePilotActor();
  if (!actor) {
    return { ok: false, error: "not_authenticated" };
  }

  const { data: share, error: fetchError } = await actor.service
    .from("pilot_thread_shares")
    .select("opened_at")
    .eq("thread_id", threadId)
    .eq("user_id", actor.user.id)
    .maybeSingle();

  if (fetchError || !share) {
    return { ok: false, error: "not_found" };
  }

  if (share.opened_at) {
    return { ok: true };
  }

  const now = new Date().toISOString();
  const { error } = await actor.service
    .from("pilot_thread_shares")
    .update({ opened_at: now })
    .eq("thread_id", threadId)
    .eq("user_id", actor.user.id)
    .is("opened_at", null);

  if (error) {
    console.error("[pilot-threads] mark share opened", error);
    return { ok: false, error: "update_failed" };
  }

  return { ok: true };
}

export async function togglePilotThreadPinAction(
  threadId: string,
  shouldPin: boolean,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const actor = await requirePilotActor();
  if (!actor) {
    return { ok: false, error: "not_authenticated" };
  }

  const allowed = await userCanAccessPilotThread(
    actor.service,
    actor.membership.organizationId,
    threadId,
    actor.user.id,
  );

  if (!allowed) {
    return { ok: false, error: "not_found" };
  }

  if (shouldPin) {
    return pinPilotThreadForUser(actor.service, threadId, actor.user.id);
  }

  return unpinPilotThreadForUser(actor.service, threadId, actor.user.id);
}
