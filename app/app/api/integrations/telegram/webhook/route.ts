import { webhookCallback } from "grammy";

import { getTelegramWebhookSecret } from "@/lib/integrations/telegram/env";
import { getTelegramBot } from "@/lib/integrations/telegram/bot";
import { processTelegramUpdate } from "@/lib/integrations/telegram/webhook-handler";

export const dynamic = "force-dynamic";

const secret = getTelegramWebhookSecret();

export async function POST(request: Request): Promise<Response> {
  if (!secret) {
    return new Response("Telegram webhook not configured.", { status: 503 });
  }

  const headerSecret = request.headers.get("x-telegram-bot-api-secret-token");
  if (headerSecret !== secret) {
    return new Response("Unauthorized", { status: 401 });
  }

  try {
    const update = await request.json();
    const waitUntil = (request as Request & { waitUntil?: (promise: Promise<unknown>) => void })
      .waitUntil;

    const work = processTelegramUpdate(update).catch((err) => {
      console.error("[telegram-webhook]", err);
    });

    if (typeof waitUntil === "function") {
      waitUntil(work);
    } else {
      await work;
    }

    return new Response("OK", { status: 200 });
  } catch (err) {
    console.error("[telegram-webhook] parse", err);
    return new Response("Bad Request", { status: 400 });
  }
}

export async function GET(): Promise<Response> {
  return new Response("Telegram webhook endpoint.", { status: 200 });
}

/** Optional helper for local webhook registration scripts. */
export function createTelegramWebhookHandler() {
  const bot = getTelegramBot();
  return webhookCallback(bot, "std/http");
}
