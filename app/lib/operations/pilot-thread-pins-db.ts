import type { SupabaseClient } from "@supabase/supabase-js";

import type { PilotThreadListItem } from "@/lib/operations/pilot-threads-db";

type PinRow = {
  thread_id: string;
  pinned_at: string;
};

export async function batchPilotThreadPinsByThreadId(
  service: SupabaseClient,
  userId: string,
  threadIds: string[],
): Promise<Map<string, string>> {
  const pinnedAtByThreadId = new Map<string, string>();
  if (threadIds.length === 0) {
    return pinnedAtByThreadId;
  }

  const { data, error } = await service
    .from("pilot_thread_pins")
    .select("thread_id, pinned_at")
    .eq("user_id", userId)
    .in("thread_id", threadIds);

  if (error) {
    console.error("[pilot-threads] batchPins", error);
    return pinnedAtByThreadId;
  }

  for (const row of (data ?? []) as PinRow[]) {
    pinnedAtByThreadId.set(row.thread_id, row.pinned_at);
  }

  return pinnedAtByThreadId;
}

export function sortPilotThreadListItems(items: PilotThreadListItem[]): PilotThreadListItem[] {
  return [...items].sort((a, b) => {
    const aPinned = Boolean(a.isPinned);
    const bPinned = Boolean(b.isPinned);
    if (aPinned !== bPinned) {
      return aPinned ? -1 : 1;
    }
    if (aPinned && bPinned && a.pinnedAt && b.pinnedAt) {
      const pinDiff = Date.parse(b.pinnedAt) - Date.parse(a.pinnedAt);
      if (pinDiff !== 0) {
        return pinDiff;
      }
    }
    return b.updatedAt - a.updatedAt;
  });
}

export async function pinPilotThreadForUser(
  service: SupabaseClient,
  threadId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await service.from("pilot_thread_pins").upsert(
    { user_id: userId, thread_id: threadId, pinned_at: new Date().toISOString() },
    { onConflict: "user_id,thread_id" },
  );

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function unpinPilotThreadForUser(
  service: SupabaseClient,
  threadId: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await service
    .from("pilot_thread_pins")
    .delete()
    .eq("user_id", userId)
    .eq("thread_id", threadId);

  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}
