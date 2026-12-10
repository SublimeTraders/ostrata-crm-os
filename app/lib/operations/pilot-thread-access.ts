import type { SupabaseClient } from "@supabase/supabase-js";

import {
  listPersonalThreadSummariesFast,
  listSharedThreadSummariesFast,
} from "@/lib/operations/pilot-thread-list-db";
import { fetchPilotThreadById } from "@/lib/operations/pilot-threads-db";
import type { PilotChatThread } from "@/lib/operations/types";

export async function userCanAccessPilotThread(
  service: SupabaseClient,
  organizationId: string,
  threadId: string,
  userId: string,
): Promise<boolean> {
  const { data, error } = await service
    .from("pilot_threads")
    .select("id, owner_user_id")
    .eq("id", threadId)
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error || !data) {
    return false;
  }

  if (data.owner_user_id === userId) {
    return true;
  }

  const { data: share } = await service
    .from("pilot_thread_shares")
    .select("user_id")
    .eq("thread_id", threadId)
    .eq("user_id", userId)
    .maybeSingle();

  return Boolean(share);
}

export async function fetchPilotThreadForUser(
  service: SupabaseClient,
  organizationId: string,
  threadId: string,
  userId: string,
): Promise<PilotChatThread | null> {
  const allowed = await userCanAccessPilotThread(service, organizationId, threadId, userId);
  if (!allowed) {
    return null;
  }

  return fetchPilotThreadById(service, organizationId, threadId, userId);
}

export async function listPersonalThreadsForUser(
  service: SupabaseClient,
  organizationId: string,
  userId: string,
) {
  return listPersonalThreadSummariesFast(service, organizationId, userId);
}

export async function listSharedThreadsForUser(
  service: SupabaseClient,
  organizationId: string,
  userId: string,
) {
  return listSharedThreadSummariesFast(service, organizationId, userId);
}
