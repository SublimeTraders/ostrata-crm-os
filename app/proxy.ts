import { NextResponse, type NextRequest } from "next/server";
import createIntlMiddleware from "next-intl/middleware";

import { routing } from "@/i18n/routing";
import {
  getUiLocaleFromRequest,
  resolveAppUiLocaleRedirect,
  shouldSyncMarketingLocaleWithUiLocale,
  syncMarketingLocaleCookie,
  withSyncedMarketingLocaleRequest,
} from "@/lib/i18n/app-ui-locale";
import { hardenAuthCookieOptions } from "@/lib/supabase/cookie-options";
import { updateSession } from "@/lib/supabase/update-session";

const handleI18nRouting = createIntlMiddleware(routing);

function mergeCookiesWithAuthHardening(
  target: {
    cookies: {
      set: (
        name: string,
        value: string,
        options?: Parameters<typeof hardenAuthCookieOptions>[0],
      ) => void;
    };
  },
  source: { cookies: { getAll: () => { name: string; value: string }[] } },
): void {
  source.cookies.getAll().forEach(({ name, value }) => {
    const isSupabaseAuth =
      name.startsWith("sb-") && name.includes("auth-token");
    if (isSupabaseAuth) {
      target.cookies.set(name, value, hardenAuthCookieOptions());
    } else {
      target.cookies.set(name, value);
    }
  });
}

export async function proxy(request: NextRequest) {
  const isPost = request.method === "POST";
  const nextAction =
    request.headers.get("next-action") ?? request.headers.get("Next-Action");
  const isServerAction = isPost && Boolean(nextAction);

  // Locale URL redirects must not run on Server Actions (breaks action response).
  // Slug rewrites from next-intl still run below so FR paths resolve.
  if (!isServerAction) {
    const uiLocaleRedirect = resolveAppUiLocaleRedirect(request);
    if (uiLocaleRedirect) {
      // Write session cookies onto the locale redirect (same response object).
      return updateSession(request, uiLocaleRedirect);
    }
  }

  const intlRequest = withSyncedMarketingLocaleRequest(request);
  const intlResponse = handleI18nRouting(intlRequest);

  // Prefer session auth redirects for normal navigations only. updateSession
  // writes refreshed auth cookies onto the intl response so next-intl rewrites
  // are preserved (do not discard intlResponse for a fresh NextResponse.next).
  const sessionResponse = await updateSession(request, intlResponse);

  const syncMarketingLocale = shouldSyncMarketingLocaleWithUiLocale(request);
  const uiLocale = syncMarketingLocale ? getUiLocaleFromRequest(request) : null;

  if (!isServerAction && sessionResponse.headers.get("location")) {
    if (uiLocale) {
      syncMarketingLocaleCookie(sessionResponse, uiLocale);
    }
    return sessionResponse;
  }

  // If next-intl redirected a Server Action POST, drop the redirect and continue.
  // updateSession already skipped cookie refresh on actions; return a clean next.
  if (isServerAction && sessionResponse.headers.get("location")) {
    const actionResponse = NextResponse.next({ request });
    mergeCookiesWithAuthHardening(actionResponse, sessionResponse);
    if (uiLocale) {
      syncMarketingLocaleCookie(actionResponse, uiLocale);
    }
    return actionResponse;
  }

  if (uiLocale) {
    syncMarketingLocaleCookie(sessionResponse, uiLocale);
  }

  // Cookie-based cache override: force private on marketing pages for authenticated users
  const hasSessionCookie =
    request.cookies.has("sb-auth-token") ||
    request.cookies
      .getAll()
      .some((cookie) => cookie.name.startsWith("sb-") && cookie.name.includes("-auth-token"));

  const pathname = request.nextUrl.pathname;
  const isMarketingPage =
    pathname === "/" ||
    pathname === "/fr" ||
    pathname === "/plans" ||
    pathname === "/fr/plans" ||
    pathname === "/pricing" ||
    pathname === "/fr/tarifs" ||
    pathname === "/conversational-crm-smb" ||
    pathname === "/fr/crm-conversationnel-pme" ||
    pathname === "/ai-crm-smb" ||
    pathname === "/fr/crm-ia-pme" ||
    pathname.startsWith("/features") ||
    pathname.startsWith("/fr/fonctionnalites") ||
    pathname.startsWith("/use-cases") ||
    pathname.startsWith("/fr/cas-d-usage") ||
    pathname.startsWith("/verticals") ||
    pathname.startsWith("/fr/secteurs") ||
    pathname === "/help" ||
    pathname === "/fr/aide";

  if (hasSessionCookie && isMarketingPage) {
    sessionResponse.headers.set(
      "Cache-Control",
      "private, no-store, no-cache, must-revalidate",
    );
  } else if (!hasSessionCookie && isMarketingPage) {
    // Anonymous marketing: try to remove NEXT_LOCALE from Set-Cookie to allow public caching
    // Skip mutation if parsing fails - homepage 200 is more important than perfect caching
    try {
      const setCookieValues = sessionResponse.headers.getSetCookie?.() ?? [];
      if (setCookieValues.length > 0) {
        const filtered = setCookieValues.filter(
          (cookie) => !cookie.trim().startsWith("NEXT_LOCALE="),
        );

        sessionResponse.headers.delete("Set-Cookie");

        filtered.forEach((cookie) => {
          sessionResponse.headers.append("Set-Cookie", cookie);
        });
      }
    } catch (err) {
      console.warn("[proxy] Set-Cookie NEXT_LOCALE removal failed:", err);
    }

    if (
      pathname === "/plans" ||
      pathname === "/fr/plans" ||
      pathname === "/pricing" ||
      pathname === "/fr/tarifs"
    ) {
      const hasPromoParam = request.nextUrl.searchParams.has("promo");
      if (hasPromoParam) {
        sessionResponse.headers.set("Vary", "Cookie");
      }
    }
  }

  return sessionResponse;
}

export const config = {
  matcher: [
    "/((?!api|auth|authorize|token|\\.well-known|_next|_vercel|forms/|sitemap(?:\\.xml)?|robots\\.txt|llms(?:-full)?\\.txt|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|js|css|woff2?)$).*)",
  ],
};
