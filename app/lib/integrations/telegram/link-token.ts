import { randomBytes } from "node:crypto";

import { createServiceRoleClient } from "@/lib/supabase/service-role";

const LINK_TOKEN_TTL_MS = 15 * 60 * 1000;
const TOKEN_BYTES = 12;

export type TelegramLinkTokenPayload = {
  userId: string;
  organizationId: string;
  nonce: string;
  exp: number;
};

function generateShortToken(): string {
  return randomBytes(TOKEN_BYTES).toString("base64url");
}

/** Creates a short code for t.me/bot?start=CODE (Telegram max 64 chars). */
export async function createTelegramLinkToken(
  input: Pick<TelegramLinkTokenPayload, "userId" | "organizationId">,
): Promise<string> {
  const supabase = createServiceRoleClient();
  const expiresAt = new Date(Date.now() + LINK_TOKEN_TTL_MS).toISOString();

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const token = generateShortToken();
    const { error } = await supabase.from("telegram_link_tokens").insert({
      token,
      user_id: input.userId,
      organization_id: input.organizationId,
      expires_at: expiresAt,
    });

    if (!error) {
      return token;
    }

    if (error.code !== "23505") {
      throw new Error(error.message);
    }
  }

  throw new Error("Could not create Telegram connect code.");
}

/** Claims a connect code once; returns payload or null if invalid/expired. */
export async function claimTelegramLinkToken(
  token: string | null,
): Promise<TelegramLinkTokenPayload | null> {
  if (!token || !/^[A-Za-z0-9_-]+$/.test(token) || token.length > 64) {
    return null;
  }

  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("telegram_link_tokens")
    .select("token, user_id, organization_id, expires_at, consumed_at")
    .eq("token", token)
    .maybeSingle();

  if (error || !data || data.consumed_at) {
    return null;
  }

  if (Date.now() > Date.parse(data.expires_at)) {
    return null;
  }

  const { data: consumed, error: consumeError } = await supabase
    .from("telegram_link_tokens")
    .update({ consumed_at: new Date().toISOString() })
    .eq("token", token)
    .is("consumed_at", null)
    .select("token")
    .maybeSingle();

  if (consumeError || !consumed) {
    return null;
  }

  return {
    userId: data.user_id,
    organizationId: data.organization_id,
    nonce: data.token,
    exp: Date.parse(data.expires_at),
  };
}
