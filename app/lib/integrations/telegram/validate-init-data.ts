import { createHmac, timingSafeEqual } from "node:crypto";

import { getTelegramBotToken } from "./env";

const INIT_DATA_MAX_AGE_SEC = 24 * 60 * 60;

export type TelegramWebAppUser = {
  id: number;
  first_name?: string;
  last_name?: string;
  username?: string;
};

export function validateTelegramInitData(initData: string): {
  ok: true;
  user: TelegramWebAppUser;
} | {
  ok: false;
  error: string;
} {
  const token = getTelegramBotToken();
  if (!token) {
    return { ok: false, error: "Telegram bot not configured." };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash) {
    return { ok: false, error: "Missing hash." };
  }

  params.delete("hash");
  const entries = [...params.entries()].sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = entries.map(([key, value]) => `${key}=${value}`).join("\n");

  const secretKey = createHmac("sha256", "WebAppData").update(token).digest();
  const computed = createHmac("sha256", secretKey).update(dataCheckString).digest("hex");

  const a = Buffer.from(computed, "utf8");
  const b = Buffer.from(hash, "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return { ok: false, error: "Invalid init data signature." };
  }

  const authDate = Number(params.get("auth_date") ?? "0");
  const now = Math.floor(Date.now() / 1000);
  if (!authDate || now - authDate > INIT_DATA_MAX_AGE_SEC) {
    return { ok: false, error: "Init data expired." };
  }

  const userRaw = params.get("user");
  if (!userRaw) {
    return { ok: false, error: "Missing user." };
  }

  try {
    const user = JSON.parse(userRaw) as TelegramWebAppUser;
    if (!user?.id) {
      return { ok: false, error: "Invalid user payload." };
    }
    return { ok: true, user };
  } catch {
    return { ok: false, error: "Could not parse user." };
  }
}
