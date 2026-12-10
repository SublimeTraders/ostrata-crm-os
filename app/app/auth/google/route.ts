import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { getAuthRedirectOrigin } from "@/lib/auth/redirect-origin";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/env";

/**
 * Start Google OAuth via a normal GET redirect (not a Server Action).
 *
 * Soft-nav to /login (esp. FR `/fr/connexion`) + Server Action `redirect(externalUrl)`
 * can yield a follow-up non-RSC `POST /login 200` and
 * "An unexpected response was received from the server."
 */
export async function GET(request: NextRequest) {
  const pendingCookies: {
    name: string;
    value: string;
    options: CookieOptions;
  }[] = [];

  const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        pendingCookies.push(...cookiesToSet);
      },
    },
  });

  const origin = await getAuthRedirectOrigin();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: origin ? `${origin}/auth/callback` : undefined,
      skipBrowserRedirect: true,
    },
  });

  if (error || !data.url) {
    console.error("[auth/google] signInWithOAuth", error);
    const failure = NextResponse.redirect(
      new URL("/login?error=oauth_start", origin ?? request.url),
    );
    for (const { name, value, options } of pendingCookies) {
      failure.cookies.set(name, value, options);
    }
    return failure;
  }

  const response = NextResponse.redirect(data.url);
  for (const { name, value, options } of pendingCookies) {
    response.cookies.set(name, value, options);
  }
  return response;
}
