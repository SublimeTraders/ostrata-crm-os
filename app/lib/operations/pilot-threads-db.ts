import type { SupabaseClient } from "@supabase/supabase-js";

import type { AppLocale } from "@/i18n/config";
import {
  firstNameFromDisplayName,
  firstNameFromMemberFields,
  isSharedPilotThread,
  normalizeThreadUserMessages,
} from "@/lib/operations/pilot-message-author";
import { getDefaultPilotThreadTitle } from "@/lib/operations/pilot-thread-default-title";
import { resolveMemberAvatarUrls } from "@/lib/workspace/member-avatar";
import type {
  PilotChatThread,
  PilotCreateDraft,
  PilotMessage,
  PilotThreadParticipant,
  PilotThreadShareMember,
} from "@/lib/operations/types";

type ThreadRow = {
  id: string;
  organization_id: string;
  owner_user_id: string;
  title: string;
  title_manually_set: boolean;
  create_draft: PilotCreateDraft | null;
  messages: PilotMessage[] | null;
  created_at: string;
  updated_at: string;
};

type ShareRow = {
  user_id: string;
};

export type PilotThreadListItem = {
  id: string;
  title: string;
  updatedAt: number;
  messageCount: number;
  isOwner: boolean;
  ownerUserId: string;
  ownerDisplayName: string;
  sharedWithCount: number;
  /** Recipient share row only: null = unopened since share. */
  shareOpenedAt?: number | null;
  isPinned?: boolean;
  pinnedAt?: string | null;
};

export function countUnopenedSharedThreads(items: PilotThreadListItem[]): number {
  return items.filter((item) => !item.isOwner && item.shareOpenedAt === null).length;
}

export function parsePilotMessages(raw: unknown): PilotMessage[] {
  if (!Array.isArray(raw)) {
    return [];
  }
  return raw as PilotMessage[];
}

function parseMessages(raw: unknown): PilotMessage[] {
  return parsePilotMessages(raw);
}

function memberDisplayName(input: {
  first_name: string | null;
  last_name: string | null;
  username: string | null;
}): string {
  const full = [input.first_name, input.last_name].filter(Boolean).join(" ").trim();
  if (full) {
    return full;
  }
  if (input.username) {
    return input.username;
  }
  return "User";
}

export async function resolveMemberDisplayNames(
  service: SupabaseClient,
  organizationId: string,
  userIds: string[],
): Promise<Map<string, string>> {
  const unique = [...new Set(userIds)];
  const map = new Map<string, string>();
  if (unique.length === 0) {
    return map;
  }

  const { data, error } = await service
    .from("organization_members")
    .select("user_id, first_name, last_name, username")
    .eq("organization_id", organizationId)
    .in("user_id", unique);

  if (error) {
    console.error("[pilot-threads] resolveMemberDisplayNames", error);
    return map;
  }

  for (const row of data ?? []) {
    map.set(row.user_id, memberDisplayName(row));
  }

  return map;
}

export function rowToPilotChatThread(
  row: ThreadRow,
  context: {
    currentUserId: string;
    ownerDisplayName: string;
    sharedWith: PilotThreadShareMember[];
    participants: PilotThreadParticipant[];
  },
): PilotChatThread {
  const messages = parseMessages(row.messages);
  return {
    id: row.id,
    title: row.title,
    messages,
    createdAt: Date.parse(row.created_at),
    updatedAt: Date.parse(row.updated_at),
    titleManuallySet: row.title_manually_set,
    createDraft: row.create_draft ?? null,
    ownerUserId: row.owner_user_id,
    ownerDisplayName: context.ownerDisplayName,
    isOwner: row.owner_user_id === context.currentUserId,
    sharedWith: context.sharedWith,
    sharedWithCount: context.sharedWith.length,
    participants: context.participants,
  };
}

export async function resolveThreadParticipants(
  service: SupabaseClient,
  organizationId: string,
  input: {
    ownerUserId: string;
    sharedWith: PilotThreadShareMember[];
    messages: PilotMessage[];
  },
): Promise<PilotThreadParticipant[]> {
  const userIds = new Set<string>();
  userIds.add(input.ownerUserId);
  for (const member of input.sharedWith) {
    userIds.add(member.userId);
  }
  for (const message of input.messages) {
    if (message.role === "user" && message.authorUserId) {
      userIds.add(message.authorUserId);
    }
  }

  const ids = [...userIds];
  if (ids.length === 0) {
    return [];
  }

  const [displayNames, avatarUrls] = await Promise.all([
    resolveMemberDisplayNames(service, organizationId, ids),
    resolveMemberAvatarUrls(organizationId, ids),
  ]);
  const { data: rows, error } = await service
    .from("organization_members")
    .select("user_id, first_name, last_name, username")
    .eq("organization_id", organizationId)
    .in("user_id", ids);

  if (error) {
    console.error("[pilot-threads] resolveThreadParticipants", error);
  }

  const rowByUserId = new Map((rows ?? []).map((row) => [row.user_id, row]));

  return ids
    .map((userId) => {
      const row = rowByUserId.get(userId);
      const displayName = displayNames.get(userId) ?? "User";
      return {
        userId,
        displayName,
        firstName: row
          ? firstNameFromMemberFields(row)
          : firstNameFromDisplayName(displayName),
        avatarUrl: avatarUrls.get(userId) ?? null,
      };
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export async function listThreadShares(
  service: SupabaseClient,
  organizationId: string,
  threadId: string,
): Promise<PilotThreadShareMember[]> {
  const { data: shares, error } = await service
    .from("pilot_thread_shares")
    .select("user_id")
    .eq("thread_id", threadId);

  if (error || !shares?.length) {
    return [];
  }

  const userIds = shares.map((s: ShareRow) => s.user_id);
  const names = await resolveMemberDisplayNames(service, organizationId, userIds);

  return userIds.map((userId) => ({
    userId,
    displayName: names.get(userId) ?? "User",
  }));
}

export async function fetchPilotThreadById(
  supabase: SupabaseClient,
  organizationId: string,
  threadId: string,
  currentUserId: string,
): Promise<PilotChatThread | null> {
  const { data, error } = await supabase
    .from("pilot_threads")
    .select(
      "id, organization_id, owner_user_id, title, title_manually_set, create_draft, messages, created_at, updated_at",
    )
    .eq("id", threadId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error || !data) {
    return null;
  }

  const sharedWith = await listThreadShares(supabase, organizationId, threadId);
  const sharedThread =
    sharedWith.length > 0 || isSharedPilotThread({ sharedWith, sharedWithCount: sharedWith.length });
  const messages = normalizeThreadUserMessages(
    parseMessages(data.messages),
    data.owner_user_id,
    sharedThread,
  );
  const participants = await resolveThreadParticipants(supabase, organizationId, {
    ownerUserId: data.owner_user_id,
    sharedWith,
    messages,
  });
  const ownerNames = await resolveMemberDisplayNames(supabase, organizationId, [
    data.owner_user_id,
  ]);

  return rowToPilotChatThread(
    { ...(data as ThreadRow), messages },
    {
      currentUserId,
      ownerDisplayName: ownerNames.get(data.owner_user_id) ?? "User",
      sharedWith,
      participants,
    },
  );
}

/** Ensures every workspace member has at least one personal Operations thread. */
export async function ensureDefaultPilotThreadForUser(
  service: SupabaseClient,
  organizationId: string,
  userId: string,
  locale: AppLocale = "en",
): Promise<void> {
  const { count, error: countError } = await service
    .from("pilot_threads")
    .select("id", { count: "exact", head: true })
    .eq("organization_id", organizationId)
    .eq("owner_user_id", userId);

  if (countError) {
    console.error("[pilot-threads] ensure default count", countError);
    return;
  }

  if ((count ?? 0) > 0) {
    return;
  }

  const now = new Date().toISOString();
  const { error: insertError } = await service.from("pilot_threads").insert({
    organization_id: organizationId,
    owner_user_id: userId,
    title: getDefaultPilotThreadTitle(locale),
    title_manually_set: false,
    create_draft: null,
    messages: [],
    created_at: now,
    updated_at: now,
  });

  if (insertError) {
    console.error("[pilot-threads] ensure default insert", insertError);
  }
}
