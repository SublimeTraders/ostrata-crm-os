import { NextRequest, NextResponse } from "next/server";

import {
  isAppLocale,
  LOCALE_COOKIE_NAME,
  UI_LOCALE_COOKIE_NAME,
  type AppLocale,
} from "@/i18n/config";
import { isAppUiLocaleEnforcedPath } from "@/lib/i18n/auth-paths";
import { buildMarketingLocaleCookieValue } from "@/lib/i18n/locale-cookie";
import {
  detectLocaleFromPathname,
  localizePathname,
} from "@/lib/i18n/marketing-slugs";

export function parseUiLocaleFromCookieHeader(
  cookieHeader: string | null | undefined,
): AppLocale | null {
  if (!cookieHeader) {
    return null;
  }

  const match = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${UI_LOCALE_COOKIE_NAME}=([^;]+)`),
  );
  const value = match?.[1]?.trim();
  return isAppLocale(value ?? "") ? (value as AppLocale) : null;
}

export function getUiLocaleFromRequest(request: NextRequest): AppLocale | null {
  const value = request.cookies.get(UI_LOCALE_COOKIE_NAME)?.value;
  return isAppLocale(value ?? "") ? (value as AppLocale) : null;
}

/** Only dashboard/admin routes should force NEXT_LOCALE to follow OSTRATA_UI_LOCALE. */
export function shouldSyncMarketingLocaleWithUiLocale(request: NextRequest): boolean {
  return (
    getUiLocaleFromRequest(request) !== null &&
    isAppUiLocaleEnforcedPath(request.nextUrl.pathname)
  );
}

/** Align NEXT_LOCALE with OSTRATA_UI_LOCALE so next-intl rewrites instead of redirecting. */
export function withSyncedMarketingLocaleRequest(request: NextRequest): NextRequest {
  // Never clone Server Action POSTs. Moving `request.body` onto a new NextRequest
  // leaves the original stream empty for the App Router → non-RSC 200 →
  // "An unexpected response was received from the server."
  if (request.headers.has("next-action") || request.headers.has("Next-Action")) {
    return request;
  }

  const uiLocale = getUiLocaleFromRequest(request);
  if (!uiLocale || !isAppUiLocaleEnforcedPath(request.nextUrl.pathname)) {
    return request;
  }

  const marketingLocale = request.cookies.get(LOCALE_COOKIE_NAME)?.value;
  if (marketingLocale === uiLocale) {
    return request;
  }

  const cookieHeader = request.headers.get("cookie") ?? "";
  const nextCookieHeader = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !part.startsWith(`${LOCALE_COOKIE_NAME}=`));
  nextCookieHeader.push(`${LOCALE_COOKIE_NAME}=${uiLocale}`);

  const headers = new Headers(request.headers);
  headers.set("cookie", nextCookieHeader.join("; "));

  const init: {
    headers: Headers;
    method: string;
    body?: BodyInit | null;
    duplex?: "half";
  } = {
    headers,
    method: request.method,
  };

  // Cloning without a body breaks Server Actions / form POSTs (empty action payload →
  // non-RSC 200 → "An unexpected response was received from the server.").
  if (request.method !== "GET" && request.method !== "HEAD") {
    init.body = request.body;
    init.duplex = "half";
  }

  return new NextRequest(request.url, init as never);
}

export function syncMarketingLocaleCookie(
  response: NextResponse,
  locale: AppLocale,
): void {
  const { name, value, ...options } = buildMarketingLocaleCookieValue(locale);
  response.cookies.set(name, value, options);
}

export function resolveAppUiLocaleRedirect(request: NextRequest): NextResponse | null {
  // Server Actions expect an RSC action response — never redirect those POSTs.
  if (request.headers.has("next-action") || request.headers.has("Next-Action")) {
    return null;
  }

  const pathname = request.nextUrl.pathname;
  if (!isAppUiLocaleEnforcedPath(pathname)) {
    return null;
  }

  const uiLocale = getUiLocaleFromRequest(request);
  if (!uiLocale) {
    return null;
  }

  const urlLocale = detectLocaleFromPathname(pathname);
  if (urlLocale === uiLocale) {
    return null;
  }

  const url = request.nextUrl.clone();
  url.pathname = localizePathname(pathname, uiLocale);
  const response = NextResponse.redirect(url);
  syncMarketingLocaleCookie(response, uiLocale);
  return response;
}
