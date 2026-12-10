import type { Update } from "grammy/types";

import { getTelegramBot } from "./bot";
import {
  getLinkByTelegramUserId,
  handleTelegramCommand,
  handleTelegramPilotCallback,
  handleTelegramStartLink,
  runTelegramPilotMessage,
  shouldProcessTelegramUpdate,
  unlinkedUserReply,
} from "./run-telegram-pilot-turn";
import { renderPilotResultForTelegram, withOpenAppButton } from "./render-pilot-result";

async function sendRenderedReply(
  chatId: number,
  rendered: ReturnType<typeof renderPilotResultForTelegram>,
  replyToMessageId?: number,
): Promise<void> {
  const bot = getTelegramBot();
  const chunks = rendered.chunks;
  for (let index = 0; index < chunks.length; index += 1) {
    const isLast = index === chunks.length - 1;
    await bot.api.sendMessage(chatId, chunks[index]!, {
      parse_mode: "HTML",
      reply_markup: isLast ? rendered.replyMarkup : undefined,
      reply_parameters: index === 0 && replyToMessageId
        ? { message_id: replyToMessageId }
        : undefined,
      link_preview_options: { is_disabled: true },
    });
  }
}

export async function processTelegramUpdate(update: Update): Promise<void> {
  if (!shouldProcessTelegramUpdate(update.update_id)) {
    return;
  }

  const bot = getTelegramBot();

  if (update.callback_query) {
    const query = update.callback_query;
    const telegramUserId = query.from.id;
    const link = await getLinkByTelegramUserId(telegramUserId);
    if (!link) {
      await bot.api.answerCallbackQuery(query.id, {
        text: "Link your OSTRATA account first.",
        show_alert: true,
      });
      return;
    }

    await bot.api.answerCallbackQuery(query.id);
    const chatId = query.message?.chat.id;
    if (!chatId || !query.data) return;

    await bot.api.sendChatAction(chatId, "typing");
    const rendered = await handleTelegramPilotCallback({ link, data: query.data });
    await sendRenderedReply(chatId, rendered, query.message?.message_id);
    return;
  }

  const message = update.message ?? update.edited_message;
  if (!message?.text || !message.from) {
    return;
  }

  const chatId = message.chat.id;
  const telegramUserId = message.from.id;
  const text = message.text.trim();

  if (text.startsWith("/start")) {
    const token = text.split(/\s+/)[1]?.trim();
    if (token) {
      const rendered = await handleTelegramStartLink({
        token,
        telegramUserId,
        telegramChatId: chatId,
        telegramUsername: message.from.username,
      });
      await sendRenderedReply(chatId, rendered, message.message_id);
      return;
    }

    const link = await getLinkByTelegramUserId(telegramUserId);
    if (link) {
      await sendRenderedReply(
        chatId,
        withOpenAppButton(
          renderPilotResultForTelegram({
            content: "Welcome back. Send a message to chat with Pilot, or /help for commands.",
          }),
        ),
        message.message_id,
      );
    } else {
      await sendRenderedReply(chatId, unlinkedUserReply(), message.message_id);
    }
    return;
  }

  const link = await getLinkByTelegramUserId(telegramUserId);
  if (!link) {
    await sendRenderedReply(chatId, unlinkedUserReply(), message.message_id);
    return;
  }

  if (text.startsWith("/")) {
    const match = text.match(/^\/([a-zA-Z0-9_]+)(?:@\w+)?(?:\s+(.*))?$/);
    const command = match?.[1] ?? "";
    const args = match?.[2]?.trim() ?? "";
    await bot.api.sendChatAction(chatId, "typing");
    const rendered = await handleTelegramCommand({ link, command, args });
    await sendRenderedReply(chatId, rendered, message.message_id);
    return;
  }

  await bot.api.sendChatAction(chatId, "typing");
  const rendered = await runTelegramPilotMessage({ link, userText: text });
  await sendRenderedReply(chatId, rendered, message.message_id);
}
