import { AsyncLocalStorage } from "node:async_hooks";

import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

import { hardenAuthCookieOptions } from "@/lib/supabase/cookie-options";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/env";

export type ImpersonatedSession = {
  accessToken: string;
  refreshToken: string;
};

const impersonationStorage = new AsyncLocalStorage<ImpersonatedSession>();

export function runWithImpersonatedSession<T>(
  session: ImpersonatedSession,
  fn: () => Promise<T> | T,
): Promise<T> | T {
  return impersonationStorage.run(session, fn);
}

export function getImpersonatedSession(): ImpersonatedSession | undefined {
  return impersonationStorage.getStore();
}

export async function createClient() {
  const impersonated = impersonationStorage.getStore();
  if (impersonated) {
    const client = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
      cookies: {
        getAll() {
          return [];
        },
        setAll() {
          // Impersonated clients are request-scoped; no cookie persistence.
        },
      },
    });
    await client.auth.setSession({
      access_token: impersonated.accessToken,
      refresh_token: impersonated.refreshToken,
    });
    return client;
  }

  const cookieStore = await cookies();

  return createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, hardenAuthCookieOptions(options)),
          );
        } catch {
          // `setAll` was called from a Server Component. Ignore if proxy
          // refreshes the user session.
        }
      },
    },
  });
}
