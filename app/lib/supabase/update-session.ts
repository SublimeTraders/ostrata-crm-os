import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { hardenAuthCookieOptions } from "@/lib/supabase/cookie-options";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/env";
import { getTenantAccessBlockReason } from "@/lib/access-control";
import {
  hasWorkspaceMembership,
  isOnboardingMemberAllowedPath,
  POST_AUTH_ONBOARDING_PATH,
} from "@/lib/auth/post-auth-routing";
import {
  detectLocaleFromPathname,
  isProtectedAppPath,
  isPublicAuthEntryPath,
  isTenantSurfacePath,
  localizedAuthPath,
  toLogicalPathname,
} from "@/lib/i18n/auth-paths";
import { isAuthUserMissingError } from "@/lib/auth/resolve-request-user";
import {
  maybeRefreshLastSeenFromSession,
  OSTRATA_LAST_SEEN_COOKIE,
} from "@/lib/user-activity";
import type { User } from "@supabase/supabase-js";

function isServerActionRequest(request: NextRequest): boolean {
  return (
    request.method === "POST" &&
    (request.headers.has("next-action") || request.headers.has("Next-Action"))
  );
}

function copyAuthCookies(from: NextResponse, to: NextResponse): void {
  from.cookies.getAll().forEach(({ name, value }) => {
    to.cookies.set(name, value, hardenAuthCookieOptions());
  });
}

/**
 * Refresh the Supabase session and apply auth routing.
 *
 * Pass the next-intl (or other) middleware response as `response` so refreshed
 * auth cookies are written onto that same response. Creating a fresh
 * `NextResponse.next()` here would wipe next-intl rewrites; returning intl
 * while session cookies lived only on a discarded response caused
 * /onboarding → /onboarding/create to bounce to login.
 */
export async function updateSession(
  request: NextRequest,
  response?: NextResponse,
): Promise<NextResponse> {
  const supabaseResponse = response ?? NextResponse.next({ request });

  const serverAction = isServerActionRequest(request);

  const supabase = createServerClient(getSupabaseUrl(), getSupabaseAnonKey(), {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: { name: string; value: string; options: CookieOptions }[]) {
        // Server Action responses that call redirect() replace the middleware
        // NextResponse — refreshed Set-Cookie headers are dropped, but the
        // refresh token is already rotated. The follow-up GET then has no
        // session (e.g. Continue as owner → /onboarding/create → login).
        if (serverAction) {
          return;
        }
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        // Keep the caller-provided response (next-intl rewrites). Do not replace
        // it with NextResponse.next({ request }) — that drops locale rewrites.
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, hardenAuthCookieOptions(options)),
        );
      },
    },
  });

  let user: User | null = null;
  /** True when Auth server confirmed the user — safe for DB writes. */
  let userVerified = false;

  if (serverAction) {
    // Read cookie JWT only — do not call getUser() (network refresh) on actions.
    const {
      data: { session },
    } = await supabase.auth.getSession();
    user = session?.user ?? null;
  } else {
    const {
      data: { user: nextUser },
      error: userError,
    } = await supabase.auth.getUser();

    if (nextUser) {
      user = nextUser;
      userVerified = true;
    } else if (isAuthUserMissingError(userError)) {
      // Stale cookies after account delete — clear ghost session.
      await supabase.auth.signOut();
      user = null;
    } else {
      // Refresh race: cookie JWT may still be usable for routing only.
      const {
        data: { session: cookieSession },
      } = await supabase.auth.getSession();
      user = cookieSession?.user ?? null;
    }
  }

  // Never upsert profiles from an unverified cookie user — deleted accounts
  // still decode in getSession() and trip profiles_user_id_fkey.
  if (userVerified && user?.id && !serverAction) {
    const lastSeenAt = await maybeRefreshLastSeenFromSession(supabase, request, user.id);
    if (lastSeenAt !== null) {
      supabaseResponse.cookies.set(OSTRATA_LAST_SEEN_COOKIE, String(lastSeenAt), {
        path: "/",
        maxAge: 60 * 60 * 24 * 7,
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
      });
    }
  }

  const pathname = request.nextUrl.pathname;
  const locale = detectLocaleFromPathname(pathname);
  const logicalPath = toLogicalPathname(pathname);

  const needsAuth = isProtectedAppPath(pathname);

  if (needsAuth && !user) {
    // Server Actions need an action response, not an HTML login redirect.
    if (serverAction) {
      return supabaseResponse;
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = localizedAuthPath("/login", locale);
    loginUrl.search = "";
    // Resume the protected destination after sign-in (e.g. create workspace).
    if (logicalPath.startsWith("/")) {
      loginUrl.searchParams.set("next", logicalPath);
    }
    const redirectResponse = NextResponse.redirect(loginUrl);
    copyAuthCookies(supabaseResponse, redirectResponse);
    return redirectResponse;
  }

  // /admin is intentionally NOT a tenant surface: it is governed by
  // requirePlatformAdmin() in the admin layout. Including it here would let a
  // tenant-level "inactive" profile block platform admins from their own gate.
  const tenantSurfaces = isTenantSurfacePath(pathname);

  if (user?.id && tenantSurfaces && !serverAction) {
    const block = await getTenantAccessBlockReason(supabase, user.id);
    if (block) {
      const loginUrl = request.nextUrl.clone();
      loginUrl.pathname = localizedAuthPath("/login", locale);
      loginUrl.searchParams.set("error", block);
      const redirectResponse = NextResponse.redirect(loginUrl);
      copyAuthCookies(supabaseResponse, redirectResponse);
      return redirectResponse;
    }
  }

  const forgotPasswordResetStep =
    logicalPath.startsWith("/forgot-password") &&
    (request.nextUrl.searchParams.get("notice") === "new_password" ||
      request.nextUrl.searchParams.get("notice") === "success");

  const needsMembershipRouting =
    (isPublicAuthEntryPath(pathname) && !forgotPasswordResetStep) ||
    logicalPath.startsWith(POST_AUTH_ONBOARDING_PATH);

  // Never redirect Server Action POSTs — redirects become non-RSC 200/303 and
  // surface as "An unexpected response was received from the server."
  if (user?.id && needsMembershipRouting && !serverAction) {
    const member = await hasWorkspaceMembership(supabase, user.id);

    if (!member && isPublicAuthEntryPath(pathname)) {
      const onboardingUrl = request.nextUrl.clone();
      onboardingUrl.pathname = localizedAuthPath("/onboarding", locale);
      onboardingUrl.search = "";
      const redirectResponse = NextResponse.redirect(onboardingUrl);
      copyAuthCookies(supabaseResponse, redirectResponse);
      return redirectResponse;
    }

    // Members skip create/join onboarding. Owners may stay on payment / plans.
    if (
      member &&
      logicalPath.startsWith(POST_AUTH_ONBOARDING_PATH) &&
      !isOnboardingMemberAllowedPath(logicalPath)
    ) {
      const appUrl = request.nextUrl.clone();
      appUrl.pathname = localizedAuthPath("/dashboard/operations", locale);
      appUrl.search = "";
      const redirectResponse = NextResponse.redirect(appUrl);
      copyAuthCookies(supabaseResponse, redirectResponse);
      return redirectResponse;
    }
  }

  return supabaseResponse;
}
