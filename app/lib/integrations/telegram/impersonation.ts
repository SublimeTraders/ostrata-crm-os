import { createClient as createSupabaseClient } from "@supabase/supabase-js";

import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/env";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { ImpersonatedSession } from "@/lib/supabase/server";

const SESSION_CACHE_TTL_MS = 50 * 60 * 1000;

type CachedSession = ImpersonatedSession & {
  expiresAt: number;
};

const sessionCache = new Map<string, CachedSession>();

function pruneSessionCache(): void {
  const now = Date.now();
  for (const [userId, entry] of sessionCache) {
    if (now >= entry.expiresAt) {
      sessionCache.delete(userId);
    }
  }
}

export function clearImpersonatedSessionCache(userId: string): void {
  sessionCache.delete(userId);
}

export async function mintImpersonatedSession(userId: string): Promise<ImpersonatedSession> {
  pruneSessionCache();
  const cached = sessionCache.get(userId);
  if (cached && Date.now() < cached.expiresAt) {
    return {
      accessToken: cached.accessToken,
      refreshToken: cached.refreshToken,
    };
  }

  const service = createServiceRoleClient();
  const { data: userData, error: userError } = await service.auth.admin.getUserById(userId);
  if (userError || !userData.user?.email) {
    throw new Error(userError?.message ?? "User not found for Telegram session.");
  }

  const { data: linkData, error: linkError } = await service.auth.admin.generateLink({
    type: "magiclink",
    email: userData.user.email,
  });

  if (linkError || !linkData.properties?.hashed_token) {
    throw new Error(linkError?.message ?? "Could not mint Telegram session.");
  }

  const anon = createSupabaseClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: sessionData, error: verifyError } = await anon.auth.verifyOtp({
    token_hash: linkData.properties.hashed_token,
    type: "magiclink",
  });

  if (verifyError || !sessionData.session) {
    throw new Error(verifyError?.message ?? "Could not verify Telegram session.");
  }

  const session: ImpersonatedSession = {
    accessToken: sessionData.session.access_token,
    refreshToken: sessionData.session.refresh_token,
  };

  sessionCache.set(userId, {
    ...session,
    expiresAt: Date.now() + SESSION_CACHE_TTL_MS,
  });

  return session;
}

export async function runAsTelegramUser<T>(
  userId: string,
  fn: () => Promise<T>,
): Promise<T> {
  const { runWithImpersonatedSession } = await import("@/lib/supabase/server");
  const session = await mintImpersonatedSession(userId);
  return runWithImpersonatedSession(session, fn);
}
