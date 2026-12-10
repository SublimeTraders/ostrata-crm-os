import type { SupabaseClient } from "@supabase/supabase-js";

import {
  batchPilotThreadPinsByThreadId,
  sortPilotThreadListItems,
} from "@/lib/operations/pilot-thread-pins-db";
import { resolveMemberDisplayNames } from "@/lib/operations/pilot-threads-db";
import type { PilotThreadListItem } from "@/lib/operations/pilot-threads-db";

type ThreadSummaryRow = {
  id: string;
  title: string;
  owner_user_id: string;
  updated_at: string;
  message_count: number | null;
};

async function batchShareCountsByThreadId(
  service: SupabaseClient,
  threadIds: string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (threadIds.length === 0) {
    return counts;
  }

  const { data, error } = await service
    .from("pilot_thread_shares")
    .select("thread_id")
    .in("thread_id", threadIds);

  if (error) {
    console.error("[pilot-threads] batchShareCounts", error);
    return counts;
  }

  for (const row of data ?? []) {
    counts.set(row.thread_id, (counts.get(row.thread_id) ?? 0) + 1);
  }

  return counts;
}

function messageCountFromRow(row: ThreadSummaryRow): number {
  if (typeof row.message_count === "number" && Number.isFinite(row.message_count)) {
    return row.message_count;
  }
  return 0;
}

function attachPinsToSummaries(
  items: PilotThreadListItem[],
  pinnedAtByThreadId: Map<string, string>,
): PilotThreadListItem[] {
  return items.map((item) => {
    const pinnedAt = pinnedAtByThreadId.get(item.id) ?? null;
    return {
      ...item,
      isPinned: Boolean(pinnedAt),
      pinnedAt,
    };
  });
}

export async function listPersonalThreadSummariesFast(
  service: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<PilotThreadListItem[]> {
  const { data, error } = await service
    .from("pilot_threads")
    .select("id, title, owner_user_id, updated_at, message_count")
    .eq("organization_id", organizationId)
    .eq("owner_user_id", userId)
    .order("updated_at", { ascending: false });

  if (error || !data) {
    console.error("[pilot-threads] listPersonal", error);
    return [];
  }

  const rows = data as ThreadSummaryRow[];
  const threadIds = rows.map((row) => row.id);
  const [shareCounts, pinnedAtByThreadId] = await Promise.all([
    batchShareCountsByThreadId(service, threadIds),
    batchPilotThreadPinsByThreadId(service, userId, threadIds),
  ]);

  const items = rows.map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: Date.parse(row.updated_at),
    messageCount: messageCountFromRow(row),
    isOwner: true,
    ownerUserId: row.owner_user_id,
    ownerDisplayName: "You",
    sharedWithCount: shareCounts.get(row.id) ?? 0,
  }));

  return sortPilotThreadListItems(attachPinsToSummaries(items, pinnedAtByThreadId));
}

type ShareListRow = {
  thread_id: string;
  opened_at: string | null;
};

export async function listSharedThreadSummariesFast(
  service: SupabaseClient,
  organizationId: string,
  userId: string,
): Promise<PilotThreadListItem[]> {
  const { data: shareRows, error: shareError } = await service
    .from("pilot_thread_shares")
    .select("thread_id, opened_at")
    .eq("user_id", userId);

  if (shareError || !shareRows?.length) {
    if (shareError) {
      console.error("[pilot-threads] listShared shares", shareError);
    }
    return [];
  }

  const shares = shareRows as ShareListRow[];
  const openedAtByThreadId = new Map(
    shares.map((row) => [
      row.thread_id,
      row.opened_at ? Date.parse(row.opened_at) : null,
    ]),
  );
  const threadIds = shares.map((row) => row.thread_id);

  const { data, error } = await service
    .from("pilot_threads")
    .select("id, title, owner_user_id, updated_at, message_count")
    .eq("organization_id", organizationId)
    .in("id", threadIds)
    .order("updated_at", { ascending: false });

  if (error || !data) {
    console.error("[pilot-threads] listShared threads", error);
    return [];
  }

  const threads = data as ThreadSummaryRow[];
  const ownerIds = [...new Set(threads.map((row) => row.owner_user_id))];
  const [names, shareCounts, pinnedAtByThreadId] = await Promise.all([
    resolveMemberDisplayNames(service, organizationId, ownerIds),
    batchShareCountsByThreadId(
      service,
      threads.map((row) => row.id),
    ),
    batchPilotThreadPinsByThreadId(
      service,
      userId,
      threads.map((row) => row.id),
    ),
  ]);

  const items = threads.map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: Date.parse(row.updated_at),
    messageCount: messageCountFromRow(row),
    isOwner: false,
    ownerUserId: row.owner_user_id,
    ownerDisplayName: names.get(row.owner_user_id) ?? "User",
    sharedWithCount: shareCounts.get(row.id) ?? 0,
    shareOpenedAt: openedAtByThreadId.get(row.id) ?? null,
  }));

  return sortPilotThreadListItems(attachPinsToSummaries(items, pinnedAtByThreadId));
}
