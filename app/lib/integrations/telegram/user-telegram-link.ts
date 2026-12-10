import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { ensureDefaultPilotThreadForUser } from "@/lib/operations/pilot-threads-db";

export type UserTelegramLink = {
  id: string;
  userId: string;
  organizationId: string;
  telegramUserId: string;
  telegramChatId: string;
  telegramUsername: string | null;
  status: "active" | "revoked";
  activePilotThreadId: string | null;
  linkedAt: string;
  lastMessageAt: string | null;
};

type LinkRow = {
  id: string;
  user_id: string;
  organization_id: string;
  telegram_user_id: string;
  telegram_chat_id: string;
  telegram_username: string | null;
  status: string;
  active_pilot_thread_id: string | null;
  linked_at: string;
  last_message_at: string | null;
};

function mapLinkRow(row: LinkRow): UserTelegramLink {
  return {
    id: row.id,
    userId: row.user_id,
    organizationId: row.organization_id,
    telegramUserId: String(row.telegram_user_id),
    telegramChatId: String(row.telegram_chat_id),
    telegramUsername: row.telegram_username,
    status: row.status === "active" ? "active" : "revoked",
    activePilotThreadId: row.active_pilot_thread_id,
    linkedAt: row.linked_at,
    lastMessageAt: row.last_message_at,
  };
}

export async function getUserTelegramLinkByTelegramUserId(
  telegramUserId: string | number,
): Promise<UserTelegramLink | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("user_telegram_links")
    .select(
      "id, user_id, organization_id, telegram_user_id, telegram_chat_id, telegram_username, status, active_pilot_thread_id, linked_at, last_message_at",
    )
    .eq("telegram_user_id", String(telegramUserId))
    .eq("status", "active")
    .maybeSingle();

  if (error || !data) {
    if (error) console.error("[telegram-links] by telegram user", error);
    return null;
  }

  return mapLinkRow(data as LinkRow);
}

export async function getUserTelegramLinkForUser(
  organizationId: string,
  userId: string,
): Promise<UserTelegramLink | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("user_telegram_links")
    .select(
      "id, user_id, organization_id, telegram_user_id, telegram_chat_id, telegram_username, status, active_pilot_thread_id, linked_at, last_message_at",
    )
    .eq("organization_id", organizationId)
    .eq("user_id", userId)
    .eq("status", "active")
    .maybeSingle();

  if (error || !data) {
    if (error) console.error("[telegram-links] by user", error);
    return null;
  }

  return mapLinkRow(data as LinkRow);
}

export async function upsertUserTelegramLink(input: {
  userId: string;
  organizationId: string;
  telegramUserId: string | number;
  telegramChatId: string | number;
  telegramUsername?: string | null;
}): Promise<UserTelegramLink> {
  const supabase = createServiceRoleClient();

  const { data: existingOther } = await supabase
    .from("user_telegram_links")
    .select("user_id")
    .eq("telegram_user_id", String(input.telegramUserId))
    .eq("status", "active")
    .maybeSingle();

  if (existingOther && existingOther.user_id !== input.userId) {
    throw new Error("This Telegram account is already linked to another OSTRATA user.");
  }

  await ensureDefaultPilotThreadForUser(supabase, input.organizationId, input.userId);

  const { data: defaultThread } = await supabase
    .from("pilot_threads")
    .select("id")
    .eq("organization_id", input.organizationId)
    .eq("owner_user_id", input.userId)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("user_telegram_links")
    .upsert(
      {
        user_id: input.userId,
        organization_id: input.organizationId,
        telegram_user_id: String(input.telegramUserId),
        telegram_chat_id: String(input.telegramChatId),
        telegram_username: input.telegramUsername ?? null,
        status: "active",
        active_pilot_thread_id: defaultThread?.id ?? null,
        linked_at: now,
        updated_at: now,
      },
      { onConflict: "user_id,organization_id" },
    )
    .select(
      "id, user_id, organization_id, telegram_user_id, telegram_chat_id, telegram_username, status, active_pilot_thread_id, linked_at, last_message_at",
    )
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Could not link Telegram account.");
  }

  return mapLinkRow(data as LinkRow);
}

export async function revokeUserTelegramLink(input: {
  organizationId: string;
  userId?: string;
  linkId?: string;
}): Promise<void> {
  const supabase = createServiceRoleClient();
  let query = supabase
    .from("user_telegram_links")
    .update({
      status: "revoked",
      updated_at: new Date().toISOString(),
    })
    .eq("organization_id", input.organizationId);

  if (input.linkId) {
    query = query.eq("id", input.linkId);
  } else if (input.userId) {
    query = query.eq("user_id", input.userId);
  } else {
    throw new Error("userId or linkId required.");
  }

  const { error } = await query;
  if (error) {
    throw new Error(error.message);
  }
}

export async function setActivePilotThreadForLink(
  linkId: string,
  threadId: string,
): Promise<void> {
  const supabase = createServiceRoleClient();
  const { error } = await supabase
    .from("user_telegram_links")
    .update({
      active_pilot_thread_id: threadId,
      updated_at: new Date().toISOString(),
    })
    .eq("id", linkId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function touchTelegramLinkActivity(linkId: string): Promise<void> {
  const supabase = createServiceRoleClient();
  await supabase
    .from("user_telegram_links")
    .update({
      last_message_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq("id", linkId);
}

export async function createTelegramPilotThread(input: {
  organizationId: string;
  userId: string;
  linkId: string;
}): Promise<string> {
  const supabase = createServiceRoleClient();
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from("pilot_threads")
    .insert({
      organization_id: input.organizationId,
      owner_user_id: input.userId,
      title: "Telegram",
      title_manually_set: false,
      create_draft: null,
      messages: [],
      created_at: now,
      updated_at: now,
    })
    .select("id")
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? "Could not create thread.");
  }

  await setActivePilotThreadForLink(input.linkId, data.id);
  return data.id;
}

export async function listRecentPilotThreadsForUser(input: {
  organizationId: string;
  userId: string;
  limit?: number;
}): Promise<{ id: string; title: string; updatedAt: string; messageCount: number }[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("pilot_threads")
    .select("id, title, updated_at, messages")
    .eq("organization_id", input.organizationId)
    .eq("owner_user_id", input.userId)
    .order("updated_at", { ascending: false })
    .limit(input.limit ?? 10);

  if (error || !data) {
    if (error) console.error("[telegram] list threads", error);
    return [];
  }

  return data.map((row) => ({
    id: row.id,
    title: row.title,
    updatedAt: row.updated_at,
    messageCount: Array.isArray(row.messages) ? row.messages.length : 0,
  }));
}
