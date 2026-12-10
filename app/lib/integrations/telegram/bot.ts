import { Bot } from "grammy";

import { getTelegramBotToken } from "./env";

let botInstance: Bot | null = null;

export function getTelegramBot(): Bot {
  const token = getTelegramBotToken();
  if (!token) {
    throw new Error("TELEGRAM_BOT_TOKEN is not configured.");
  }
  if (!botInstance) {
    botInstance = new Bot(token);
  }
  return botInstance;
}

export function resetTelegramBotForTests(): void {
  botInstance = null;
}
