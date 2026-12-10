import type { AppLocale } from "@/i18n/config";
import { getAppLocale } from "@/lib/i18n/locale";
import { getDefaultPilotThreadTitle } from "@/lib/operations/pilot-thread-default-title";
import {
  fetchPilotThreadForUser,
  listPersonalThreadsForUser,
  listSharedThreadsForUser,
  userCanAccessPilotThread,
} from "@/lib/operations/pilot-thread-access";
import type { PilotActor } from "@/lib/operations/pilot-thread-auth";
import {
  isSharedPilotThread,
  mergeMessagesPreservingAuthors,
  normalizeThreadUserMessages,
} from "@/lib/operations/pilot-message-author";
import {
  fetchPilotThreadById,
  parsePilotMessages,
  resolveThreadParticipants,
  rowToPilotChatThread,
  type PilotThreadListItem,
} from "@/lib/operations/pilot-threads-db";
import type {
  PilotChatThread,
  PilotCreateDraft,
  PilotMessage,
  PilotThreadListMode,
  PilotThreadShareMember,
} from "@/lib/operations/types";

export async function listPilotThreadsForActor(
  actor: PilotActor,
  mode: PilotThreadListMode,
): Promise<PilotThreadListItem[]> {
  return mode === "personal"
    ? listPersonalThreadsForUser(
        actor.service,
        actor.membership.organizationId,
        actor.user.id,
      )
    : listSharedThreadsForUser(
        actor.service,
        actor.membership.organizationId,
        actor.user.id,
      );
}

export async function prefetchPilotThreadListsForActor(actor: PilotActor): Promise<{
  personal: PilotThreadListItem[];
  shared: PilotThreadListItem[];
}> {
  const [personal, shared] = await Promise.all([
    listPersonalThreadsForUser(
      actor.service,
      actor.membership.organizationId,
      actor.user.id,
    ),
    listSharedThreadsForUser(
      actor.service,
      actor.membership.organizationId,
      actor.user.id,
    ),
  ]);
  return { personal, shared };
}

export async function getPilotThreadForActor(
  actor: PilotActor,
  threadId: string,
): Promise<PilotChatThread | null> {
  return fetchPilotThreadForUser(
    actor.service,
    actor.membership.organizationId,
    threadId,
    actor.user.id,
  );
}

export async function createPilotThreadForActor(
  actor: PilotActor,
  locale?: AppLocale,
): Promise<PilotChatThread | null> {
  const resolvedLocale = locale ?? (await getAppLocale());
  const defaultTitle = getDefaultPilotThreadTitle(resolvedLocale);
  const now = new Date().toISOString();
  const { data, error } = await actor.service
    .from("pilot_threads")
    .insert({
      organization_id: actor.membership.organizationId,
      owner_user_id: actor.user.id,
      title: defaultTitle,
      title_manually_set: false,
      create_draft: null,
      messages: [],
      created_at: now,
      updated_at: now,
    })
    .select(
      "id, organization_id, owner_user_id, title, title_manually_set, create_draft, messages, created_at, updated_at",
    )
    .single();

  if (error || !data) {
    console.error("[pilot-threads] create", error);
    return null;
  }

  const fetched = await fetchPilotThreadById(
    actor.service,
    actor.membership.organizationId,
    data.id,
    actor.user.id,
  );

  if (fetched) {
    return fetched;
  }

  const sharedWith: PilotThreadShareMember[] = [];
  const messages = parsePilotMessages(data.messages);
  const participants = await resolveThreadParticipants(
    actor.service,
    actor.membership.organizationId,
    {
      ownerUserId: data.owner_user_id,
      sharedWith,
      messages,
    },
  );

  return rowToPilotChatThread(data, {
    currentUserId: actor.user.id,
    ownerDisplayName: "You",
    sharedWith,
    participants,
  });
}

export async function savePilotThreadForActor(
  actor: PilotActor,
  input: {
    threadId: string;
    title: string;
    titleManuallySet: boolean;
    messages: PilotMessage[];
    createDraft: PilotCreateDraft | null;
  },
): Promise<PilotChatThread | null> {
  const allowed = await userCanAccessPilotThread(
    actor.service,
    actor.membership.organizationId,
    input.threadId,
    actor.user.id,
  );

  if (!allowed) {
    return null;
  }

  const existing = await fetchPilotThreadById(
    actor.service,
    actor.membership.organizationId,
    input.threadId,
    actor.user.id,
  );
  const isShared = existing ? isSharedPilotThread(existing) : false;
  const ownerUserId = existing?.ownerUserId ?? actor.user.id;
  let messages = normalizeThreadUserMessages(input.messages, ownerUserId, isShared);
  if (existing) {
    messages = mergeMessagesPreservingAuthors(existing.messages, messages);
  }

  const now = new Date().toISOString();
  const { error } = await actor.service
    .from("pilot_threads")
    .update({
      title: input.title,
      title_manually_set: input.titleManuallySet,
      messages,
      create_draft: input.createDraft,
      updated_at: now,
    })
    .eq("id", input.threadId)
    .eq("organization_id", actor.membership.organizationId);

  if (error) {
    console.error("[pilot-threads] save", error);
    return null;
  }

  return fetchPilotThreadForUser(
    actor.service,
    actor.membership.organizationId,
    input.threadId,
    actor.user.id,
  );
}
