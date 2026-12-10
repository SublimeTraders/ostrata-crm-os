import { randomUUID } from "node:crypto";

import type { AppLocale } from "@/i18n/config";
import { formatOperationsHelpPlainText } from "@/lib/help/format-help-markdown";
import { getRequestOrigin } from "@/lib/help/request-origin";
import { runGuideTurn } from "@/lib/help/run-guide-turn";
import {
  continueCompanyCreateFlow,
  findFlowMessageByRequestIdShort,
  flowMetaToParsedIntent,
  parseTelegramCompanyCreateCallback,
  patchMessageWithCompanyCreateFlowResult,
  resolveCompaniesSchema,
} from "@/lib/integrations/registry/pilot/company-create-flow";
import { loadPilotAccessContext } from "@/lib/operations/pilot-access-context";
import { fetchPilotThreadById, parsePilotMessages } from "@/lib/operations/pilot-threads-db";
import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import { runPilotTurn } from "@/lib/operations/run-pilot-turn";
import type { PilotChatThread, PilotMessage } from "@/lib/operations/types";
import { createClient } from "@/lib/supabase/server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { WorkspaceMembership } from "@/lib/workspace/membership";
import { getWorkspaceBranding } from "@/lib/workspace/workspace-branding";

import { InlineKeyboard } from "grammy";

import { runAsTelegramUser } from "./impersonation";
import { renderPilotResultForTelegram, withOpenAppButton } from "./render-pilot-result";
import type { UserTelegramLink } from "./user-telegram-link";
import {
  createTelegramPilotThread,
  getUserTelegramLinkByTelegramUserId,
  listRecentPilotThreadsForUser,
  setActivePilotThreadForLink,
  touchTelegramLinkActivity,
} from "./user-telegram-link";
import { getOrganizationTelegramSettings } from "./organization-telegram-settings";

const inFlightChats = new Set<string>();
const processedUpdates = new Map<number, number>();
const UPDATE_DEDUPE_TTL_MS = 10 * 60 * 1000;

function resolveTelegramPilotLocale(userText: string): AppLocale {
  return /[àâäéèêëïîôùûü]|\b(crée|créer|société|societe|enrichi|registre)\b/i.test(userText)
    ? "fr"
    : "en";
}

function pruneProcessedUpdates(): void {
  const now = Date.now();
  for (const [id, exp] of processedUpdates) {
    if (now > exp) processedUpdates.delete(id);
  }
}

function rememberUpdate(updateId: number): boolean {
  pruneProcessedUpdates();
  if (processedUpdates.has(updateId)) {
    return false;
  }
  processedUpdates.set(updateId, Date.now() + UPDATE_DEDUPE_TTL_MS);
  return true;
}

async function persistThreadMessages(input: {
  link: UserTelegramLink;
  thread: PilotChatThread;
  messages: PilotChatThread["messages"];
  createDraft?: PilotChatThread["createDraft"];
}): Promise<void> {
  await runAsTelegramUser(input.link.userId, async () => {
    const supabase = await createClient();
    await supabase
      .from("pilot_threads")
      .update({
        messages: input.messages,
        create_draft: input.createDraft ?? null,
        updated_at: new Date().toISOString(),
      })
      .eq("id", input.thread.id)
      .eq("organization_id", input.link.organizationId);
  });
}

async function runTelegramCompanyCreateFlowContinue(input: {
  link: UserTelegramLink;
  thread: PilotChatThread;
  messageId: string;
  requestId: string;
  continue: Parameters<typeof continueCompanyCreateFlow>[0]["continue"];
  locale: AppLocale;
  userText: string;
}): Promise<ReturnType<typeof renderPilotResultForTelegram>> {
  const message = input.thread.messages.find((item) => item.id === input.messageId);
  if (!message || message.meta?.type !== "company_create_flow") {
    return renderPilotResultForTelegram(
      { content: "Company create flow not found." },
      input.locale,
    );
  }

  const access = await runAsTelegramUser(input.link.userId, () => loadPilotAccessContext());
  const companySchema =
    access.ok && access.context
      ? resolveCompaniesSchema(access.context.visibleSchemas, input.locale)
      : null;

  const result = await runAsTelegramUser(input.link.userId, () =>
    continueCompanyCreateFlow({
      meta: message.meta as Extract<typeof message.meta, { type: "company_create_flow" }>,
      continue: input.continue,
      parsed: flowMetaToParsedIntent(message.meta as Extract<typeof message.meta, { type: "company_create_flow" }>),
      locale: input.locale,
      organizationId: input.link.organizationId,
      userId: input.link.userId,
      companySchema,
    }),
  );

  const userMessage = buildUserMessage(input.userText, input.link.userId);
  const withUser = [...input.thread.messages, userMessage];
  const messages = patchMessageWithCompanyCreateFlowResult(
    withUser,
    input.messageId,
    result,
  );

  await persistThreadMessages({
    link: input.link,
    thread: input.thread,
    messages,
    createDraft: result.createDraft ?? null,
  });

  return renderPilotResultForTelegram(result, input.locale);
}

async function resolveMembership(link: UserTelegramLink): Promise<WorkspaceMembership> {
  const service = createServiceRoleClient();
  const { data: membership, error } = await service
    .from("organization_members")
    .select("role, organizations ( name )")
    .eq("organization_id", link.organizationId)
    .eq("user_id", link.userId)
    .maybeSingle();

  if (error || !membership) {
    throw new Error("Workspace membership not found for linked Telegram user.");
  }

  const org = membership.organizations;
  const organizationName =
    org && typeof org === "object" && "name" in org && typeof org.name === "string"
      ? org.name
      : "Workspace";

  const { data: userData } = await service.auth.admin.getUserById(link.userId);

  return {
    userId: link.userId,
    email: userData.user?.email,
    organizationId: link.organizationId,
    organizationName,
    role: membership.role as WorkspaceMembership["role"],
  };
}

async function ensureActiveThread(link: UserTelegramLink): Promise<string> {
  if (link.activePilotThreadId) {
    return link.activePilotThreadId;
  }
  return createTelegramPilotThread({
    organizationId: link.organizationId,
    userId: link.userId,
    linkId: link.id,
  });
}

async function loadThreadForLink(
  link: UserTelegramLink,
  threadId: string,
): Promise<PilotChatThread | null> {
  return runAsTelegramUser(link.userId, async () => {
    const supabase = await createClient();
    return fetchPilotThreadById(supabase, link.organizationId, threadId, link.userId);
  });
}

function buildUserMessage(content: string, userId: string): PilotMessage {
  return {
    id: randomUUID(),
    role: "user",
    content,
    createdAt: Date.now(),
    authorUserId: userId,
  };
}

function buildAssistantMessage(result: PilotHandlerResult): PilotMessage {
  return {
    id: randomUUID(),
    role: "assistant",
    content: result.content,
    createdAt: Date.now(),
    toolCalls: result.toolCalls,
    meta: result.meta,
  };
}

async function persistThreadTurn(input: {
  link: UserTelegramLink;
  thread: PilotChatThread;
  userText: string;
  result: PilotHandlerResult;
}): Promise<PilotChatThread> {
  const userMessage = buildUserMessage(input.userText, input.link.userId);
  const assistantMessage = buildAssistantMessage(input.result);
  const messages = [...input.thread.messages, userMessage, assistantMessage];

  await runAsTelegramUser(input.link.userId, async () => {
    const supabase = await createClient();
    const now = new Date().toISOString();
    await supabase
      .from("pilot_threads")
      .update({
        messages,
        create_draft: input.result.createDraft ?? null,
        updated_at: now,
      })
      .eq("id", input.thread.id)
      .eq("organization_id", input.link.organizationId);
  });

  return {
    ...input.thread,
    messages,
    createDraft: input.result.createDraft ?? null,
    updatedAt: Date.now(),
  };
}

export async function runTelegramPilotMessage(input: {
  link: UserTelegramLink;
  userText: string;
}): Promise<ReturnType<typeof renderPilotResultForTelegram>> {
  const settings = await getOrganizationTelegramSettings(input.link.organizationId);
  if (!settings.enabled) {
    return renderPilotResultForTelegram({
      content:
        "Telegram Pilot is not enabled for your workspace. Ask an admin to enable it in Setup → Integrations → Telegram.",
    });
  }

  if (inFlightChats.has(input.link.telegramChatId)) {
    return renderPilotResultForTelegram({
      content: "Still working on your previous message. One moment…",
    });
  }

  inFlightChats.add(input.link.telegramChatId);
  try {
    const threadId = await ensureActiveThread(input.link);
    const thread = await loadThreadForLink(input.link, threadId);
    if (!thread) {
      return renderPilotResultForTelegram({
        content: "Could not load your Pilot thread. Try /new to start fresh.",
      });
    }

    const membership = await resolveMembership(input.link);
    const locale = resolveTelegramPilotLocale(input.userText);

    // Company-create flow resume happens inside runPilotTurn (same logic,
    // same org model, same supersede rules as the web entry point).
    const result = await runAsTelegramUser(input.link.userId, () =>
      runPilotTurn({
        membership,
        userText: input.userText,
        thread,
      }),
    );

    await persistThreadTurn({
      link: input.link,
      thread,
      userText: input.userText,
      result,
    });
    await touchTelegramLinkActivity(input.link.id);

    return renderPilotResultForTelegram(result, locale);
  } finally {
    inFlightChats.delete(input.link.telegramChatId);
  }
}

export async function handleTelegramPilotCallback(input: {
  link: UserTelegramLink;
  data: string;
}): Promise<ReturnType<typeof renderPilotResultForTelegram>> {
  const companyCreate = parseTelegramCompanyCreateCallback(input.data);
  if (companyCreate) {
    const threadId = await ensureActiveThread(input.link);
    const thread = await loadThreadForLink(input.link, threadId);
    if (!thread) {
      return renderPilotResultForTelegram({
        content: "Could not load your Pilot thread. Try /new to start fresh.",
      });
    }
    const flow = findFlowMessageByRequestIdShort(thread, companyCreate.requestIdShort);
    if (!flow) {
      return renderPilotResultForTelegram({ content: "Company create flow expired. Try again." });
    }
    const locale = resolveTelegramPilotLocale(flow.meta.parsed.companyName);
    const userText =
      companyCreate.action.action === "select_mode"
        ? companyCreate.action.mode === "enriched"
          ? locale === "fr"
            ? "Registre enrichi"
            : "Registry enriched"
          : locale === "fr"
            ? "Création standard"
            : "Standard creation"
        : companyCreate.action.siren;
    return runTelegramCompanyCreateFlowContinue({
      link: input.link,
      thread,
      messageId: flow.messageId,
      requestId: flow.meta.requestId,
      continue: companyCreate.action,
      locale,
      userText,
    });
  }
  if (input.data === "pilot:confirm") {
    return runTelegramPilotMessage({ link: input.link, userText: "confirm" });
  }
  if (input.data === "pilot:cancel") {
    return runTelegramPilotMessage({ link: input.link, userText: "cancel" });
  }
  if (input.data === "tg:unlink:confirm") {
    const { revokeUserTelegramLink } = await import("./user-telegram-link");
    await revokeUserTelegramLink({
      organizationId: input.link.organizationId,
      userId: input.link.userId,
    });
    return renderPilotResultForTelegram({
      content:
        "Telegram disconnected from OSTRATA. Reconnect anytime from Setup → Integrations → Telegram in the web app.",
    });
  }
  if (input.data === "tg:unlink:cancel") {
    return renderPilotResultForTelegram({ content: "Disconnect cancelled. You are still connected." });
  }
  return renderPilotResultForTelegram({ content: "Unknown action." });
}

export async function handleTelegramCommand(input: {
  link: UserTelegramLink;
  command: string;
  args: string;
}): Promise<ReturnType<typeof renderPilotResultForTelegram>> {
  const cmd = input.command.toLowerCase();

  if (cmd === "new") {
    const threadId = await createTelegramPilotThread({
      organizationId: input.link.organizationId,
      userId: input.link.userId,
      linkId: input.link.id,
    });
    return renderPilotResultForTelegram({
      content: `Started a new Pilot thread (\`${threadId.slice(0, 8)}…\`). What would you like to do?`,
    });
  }

  if (cmd === "history") {
    const threads = await listRecentPilotThreadsForUser({
      organizationId: input.link.organizationId,
      userId: input.link.userId,
      limit: 8,
    });
    if (threads.length === 0) {
      return renderPilotResultForTelegram({ content: "No threads yet. Send a message to start." });
    }
    const lines = threads.map(
      (thread, index) =>
        `${index + 1}. ${thread.title} — ${thread.messageCount} messages`,
    );
    return renderPilotResultForTelegram({
      content: `Recent threads:\n${lines.join("\n")}\n\nUse /new to start a fresh thread.`,
    });
  }

  if (cmd === "help") {
    const origin = await getRequestOrigin();
    return withOpenAppButton(
      renderPilotResultForTelegram({
        content: formatOperationsHelpPlainText(origin),
      }),
    );
  }

  if (cmd === "guide") {
    const membership = await resolveMembership(input.link);
    const supabase = await createClient();
    const branding = await runAsTelegramUser(input.link.userId, () =>
      getWorkspaceBranding(supabase, input.link.organizationId),
    );
    const result = await runAsTelegramUser(input.link.userId, () =>
      runGuideTurn({
        query: input.args,
        membership,
        pilotName: branding.pilotName,
      }),
    );
    return withOpenAppButton(renderPilotResultForTelegram(result));
  }

  if (cmd === "app") {
    return withOpenAppButton(
      renderPilotResultForTelegram({
        content: "Tap below to open the OSTRATA app — chat, threads, and records.",
      }),
    );
  }

  if (cmd === "unlink") {
    const keyboard = new InlineKeyboard()
      .text("Yes, disconnect", "tg:unlink:confirm")
      .text("Keep connected", "tg:unlink:cancel")
      .row();
    return {
      chunks: [
        "Disconnect Telegram from OSTRATA? You will no longer be able to chat with Pilot here or use the app until you reconnect.",
      ],
      replyMarkup: keyboard,
    };
  }

  return runTelegramPilotMessage({ link: input.link, userText: input.args || `/${cmd}` });
}

export function shouldProcessTelegramUpdate(updateId: number): boolean {
  return rememberUpdate(updateId);
}

export function unlinkedUserReply(): ReturnType<typeof renderPilotResultForTelegram> {
  return renderPilotResultForTelegram({
    content:
      "Your Telegram is not connected to OSTRATA yet.\n\n1. In OSTRATA open **Personal space → Connect**\n2. Tap **Connect Telegram**\n3. Telegram opens this chat — tap **Start**\n\nOnce connected you can chat with Pilot right here.",
  });
}

export async function handleTelegramStartLink(input: {
  token: string;
  telegramUserId: number;
  telegramChatId: number;
  telegramUsername?: string;
}): Promise<ReturnType<typeof renderPilotResultForTelegram>> {
  const { claimTelegramLinkToken } = await import("./link-token");
  const payload = await claimTelegramLinkToken(input.token);
  if (!payload) {
    return renderPilotResultForTelegram({
      content:
        "This connect link expired or was already used. In OSTRATA open Personal space → Connect and tap **Connect Telegram** again.",
    });
  }

  try {
    const { upsertUserTelegramLink } = await import("./user-telegram-link");
    await upsertUserTelegramLink({
      userId: payload.userId,
      organizationId: payload.organizationId,
      telegramUserId: input.telegramUserId,
      telegramChatId: input.telegramChatId,
      telegramUsername: input.telegramUsername ?? null,
    });

    const { createServiceRoleClient } = await import("@/lib/supabase/service-role");
    const { USER_ACTIVITY_ACTION, touchLastSeenAndLogActivity } = await import(
      "@/lib/user-activity"
    );
    const service = createServiceRoleClient();
    await touchLastSeenAndLogActivity(service, payload.userId, {
      action: USER_ACTIVITY_ACTION.INTEGRATION_TELEGRAM_CONNECT,
      organizationId: payload.organizationId,
    });

    return withOpenAppButton(
      renderPilotResultForTelegram({
        content:
          "OSTRATA account linked. You can chat with Pilot here — try “list my contacts” or /help for commands.\n\nYou can also use the full app below.",
      }),
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not link account.";
    return renderPilotResultForTelegram({ content: message });
  }
}

export async function getLinkByTelegramUserId(telegramUserId: number) {
  return getUserTelegramLinkByTelegramUserId(telegramUserId);
}

export async function switchActiveThread(link: UserTelegramLink, threadId: string) {
  await setActivePilotThreadForLink(link.id, threadId);
}

export { parsePilotMessages };
