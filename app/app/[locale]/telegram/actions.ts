"use server";

import { randomUUID } from "node:crypto";

import { unstable_noStore } from "next/cache";

import { getPilotRecordListMetaAction } from "@/app/[locale]/dashboard/operations/actions";
import { loadPilotAccessContext } from "@/lib/operations/pilot-access-context";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import { getAppLocale } from "@/lib/i18n/locale";
import { getDefaultPilotThreadTitle } from "@/lib/operations/pilot-thread-default-title";
import { fetchPilotThreadById } from "@/lib/operations/pilot-threads-db";
import { runPilotTurn } from "@/lib/operations/run-pilot-turn";
import type { PilotChatThread, PilotMessage } from "@/lib/operations/types";
import {
  createTelegramPilotThread,
  getUserTelegramLinkForUser,
  listRecentPilotThreadsForUser,
  setActivePilotThreadForLink,
  touchTelegramLinkActivity,
} from "@/lib/integrations/telegram/user-telegram-link";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { requireWorkspaceMembership } from "@/lib/workspace/membership";
import { getWorkspaceBranding } from "@/lib/workspace/workspace-branding";
import { getWorkspaceDefaultCurrency } from "@/lib/workspace/workspace-settings";

export async function getTelegramAppContextAction() {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();
  const branding = await getWorkspaceBranding(supabase, membership.organizationId);

  return {
    ok: true as const,
    workspaceName: membership.organizationName,
    workspaceAvatarUrl: branding.avatarUrl,
    pilotName: branding.pilotName,
  };
}

type TelegramThreadPayload = {
  id: string;
  title: string;
  messages: PilotMessage[];
  createDraft: PilotChatThread["createDraft"];
};

function toThreadPayload(thread: PilotChatThread): TelegramThreadPayload {
  return {
    id: thread.id,
    title: thread.title,
    messages: thread.messages,
    createDraft: thread.createDraft ?? null,
  };
}

async function loadOwnThread(
  organizationId: string,
  userId: string,
  threadId: string,
): Promise<PilotChatThread | null> {
  const supabase = await createClient();
  const thread = await fetchPilotThreadById(supabase, organizationId, threadId, userId);
  if (!thread || (thread.ownerUserId && thread.ownerUserId !== userId)) {
    return null;
  }
  return thread;
}

async function resolveActiveThread(
  organizationId: string,
  userId: string,
): Promise<PilotChatThread | null> {
  const link = await getUserTelegramLinkForUser(organizationId, userId);

  if (link?.activePilotThreadId) {
    const thread = await loadOwnThread(organizationId, userId, link.activePilotThreadId);
    if (thread) return thread;
  }

  // No link (e.g. unlinked) or stale pointer — fall back to most recent own thread.
  const recent = await listRecentPilotThreadsForUser({ organizationId, userId, limit: 1 });
  if (recent[0]) {
    const thread = await loadOwnThread(organizationId, userId, recent[0].id);
    if (thread) {
      if (link) await setActivePilotThreadForLink(link.id, thread.id);
      return thread;
    }
  }

  return null;
}

async function createOwnThread(organizationId: string, userId: string): Promise<string> {
  const link = await getUserTelegramLinkForUser(organizationId, userId);
  if (link) {
    return createTelegramPilotThread({ organizationId, userId, linkId: link.id });
  }

  const locale = await getAppLocale();
  const service = createServiceRoleClient();
  const now = new Date().toISOString();
  const { data, error } = await service
    .from("pilot_threads")
    .insert({
      organization_id: organizationId,
      owner_user_id: userId,
      title: getDefaultPilotThreadTitle(locale),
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
  return data.id;
}

export async function getTelegramChatBootstrapAction() {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const [branding, access, workspaceDefaultCurrency] = await Promise.all([
    getWorkspaceBranding(supabase, membership.organizationId),
    loadPilotAccessContext(),
    getWorkspaceDefaultCurrency(supabase, membership.organizationId),
  ]);

  if (!access.ok) {
    return { ok: false as const, error: access.error };
  }

  let thread = await resolveActiveThread(membership.organizationId, membership.userId);
  if (!thread) {
    const threadId = await createOwnThread(membership.organizationId, membership.userId);
    thread = await loadOwnThread(membership.organizationId, membership.userId, threadId);
  }

  if (!thread) {
    return { ok: false as const, error: "Could not load your Pilot thread." };
  }

  return {
    ok: true as const,
    currentUserId: membership.userId,
    workspaceName: membership.organizationName,
    workspaceAvatarUrl: branding.avatarUrl,
    pilotName: branding.pilotName,
    workspaceDefaultCurrency,
    recordPermissions: access.context.recordPermissions,
    schemas: access.context.visibleSchemas,
    thread: toThreadPayload(thread),
  };
}

export async function sendTelegramChatMessageAction(input: {
  threadId: string;
  userText: string;
}) {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();

  const thread = await loadOwnThread(
    membership.organizationId,
    membership.userId,
    input.threadId,
  );
  if (!thread) {
    return { ok: false as const, error: "Thread not found." };
  }

  let result: PilotHandlerResult;
  try {
    result = await runPilotTurn({
      membership,
      userText: input.userText,
      thread,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Pilot turn failed.";
    return { ok: false as const, error: message };
  }

  const { emitPilotChatTurnLog } = await import("@/lib/workspace/emit-workspace-activity");
  emitPilotChatTurnLog({
    organizationId: membership.organizationId,
    userId: membership.userId,
    channel: "telegram",
    threadId: input.threadId,
    userText: input.userText,
    result,
  });

  const userMessage: PilotMessage = {
    id: randomUUID(),
    role: "user",
    content: input.userText,
    createdAt: Date.now(),
    authorUserId: membership.userId,
  };
  const assistantMessage: PilotMessage = {
    id: randomUUID(),
    role: "assistant",
    content: result.content,
    createdAt: Date.now(),
    toolCalls: result.toolCalls,
    meta: result.meta,
  };

  const messages = [...thread.messages, userMessage, assistantMessage];
  const supabase = await createClient();
  const update: Record<string, unknown> = {
    messages,
    create_draft: result.createDraft ?? null,
    updated_at: new Date().toISOString(),
  };
  if (thread.messages.length === 0 && !thread.titleManuallySet) {
    update.title = input.userText.slice(0, 60);
  }

  const { error } = await supabase
    .from("pilot_threads")
    .update(update)
    .eq("id", thread.id)
    .eq("organization_id", membership.organizationId);

  if (error) {
    return { ok: false as const, error: error.message };
  }

  const link = await getUserTelegramLinkForUser(membership.organizationId, membership.userId);
  if (link) {
    await touchTelegramLinkActivity(link.id);
  }

  return {
    ok: true as const,
    userMessage,
    assistantMessage,
    createDraft: result.createDraft ?? null,
  };
}

export async function saveTelegramThreadMessagesAction(input: {
  threadId: string;
  messages: PilotMessage[];
}) {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();

  const thread = await loadOwnThread(
    membership.organizationId,
    membership.userId,
    input.threadId,
  );
  if (!thread) {
    return { ok: false as const, error: "Thread not found." };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("pilot_threads")
    .update({ messages: input.messages, updated_at: new Date().toISOString() })
    .eq("id", thread.id)
    .eq("organization_id", membership.organizationId);

  if (error) {
    return { ok: false as const, error: error.message };
  }
  return { ok: true as const };
}

export async function switchTelegramThreadAction(threadId: string) {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();

  const thread = await loadOwnThread(membership.organizationId, membership.userId, threadId);
  if (!thread) {
    return { ok: false as const, error: "Thread not found." };
  }

  const link = await getUserTelegramLinkForUser(membership.organizationId, membership.userId);
  if (link) {
    await setActivePilotThreadForLink(link.id, thread.id);
  }

  return { ok: true as const, thread: toThreadPayload(thread) };
}

export async function createTelegramThreadAction() {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const threadId = await createOwnThread(membership.organizationId, membership.userId);
  const thread = await loadOwnThread(membership.organizationId, membership.userId, threadId);
  if (!thread) {
    return { ok: false as const, error: "Could not create thread." };
  }
  return { ok: true as const, thread: toThreadPayload(thread) };
}

export async function getTelegramRecordViewAction(recordId: string) {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const supabase = await createClient();

  const { data: row, error } = await supabase
    .from("custom_records")
    .select("schema_id")
    .eq("id", recordId)
    .eq("org_id", membership.organizationId)
    .maybeSingle();

  if (error || !row) {
    return { ok: false as const, error: "Record not found." };
  }

  const [metaResult, access] = await Promise.all([
    getPilotRecordListMetaAction({ schemaId: row.schema_id, recordId }),
    loadPilotAccessContext(),
  ]);

  if (!metaResult.ok) {
    return { ok: false as const, error: metaResult.error };
  }

  if (!access.ok) {
    return { ok: false as const, error: access.error };
  }

  const record = metaResult.meta.records[0];
  if (!record) {
    return { ok: false as const, error: "Record not found." };
  }

  return {
    ok: true as const,
    schemaId: row.schema_id,
    schemaName: metaResult.meta.schemaName,
    fields: metaResult.meta.fields,
    record,
    permissions: access.context.recordPermissions,
    schemas: access.context.visibleSchemas,
  };
}

export async function getTelegramThreadsAction() {
  unstable_noStore();
  const membership = await requireWorkspaceMembership();
  const threads = await listRecentPilotThreadsForUser({
    organizationId: membership.organizationId,
    userId: membership.userId,
    limit: 20,
  });

  const link = await getUserTelegramLinkForUser(membership.organizationId, membership.userId);

  return {
    ok: true as const,
    threads,
    activeThreadId: link?.activePilotThreadId ?? null,
  };
}
