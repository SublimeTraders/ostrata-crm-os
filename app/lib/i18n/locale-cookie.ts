import type { ResponseCookie } from "next/dist/compiled/@edge-runtime/cookies";

import {
  LOCALE_COOKIE_NAME,
  UI_LOCALE_COOKIE_NAME,
  type AppLocale,
} from "@/i18n/config";

/** Matches `localeCookie` in `i18n/routing.ts` (next-intl marketing middleware). */
export const LOCALE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export const localeCookieOptions: Omit<ResponseCookie, "name" | "value"> = {
  path: "/",
  maxAge: LOCALE_COOKIE_MAX_AGE_SECONDS,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
};

export function buildMarketingLocaleCookieValue(locale: AppLocale): ResponseCookie {
  return {
    name: LOCALE_COOKIE_NAME,
    value: locale,
    ...localeCookieOptions,
  };
}

export function buildUiLocaleCookieValue(locale: AppLocale): ResponseCookie {
  return {
    name: UI_LOCALE_COOKIE_NAME,
    value: locale,
    ...localeCookieOptions,
  };
}

/** @deprecated Use buildUiLocaleCookieValue or buildMarketingLocaleCookieValue */
export function buildLocaleCookieValue(locale: AppLocale): ResponseCookie {
  return buildUiLocaleCookieValue(locale);
}

export function setClientLocaleCookie(name: string, locale: AppLocale): void {
  if (typeof document === "undefined") {
    return;
  }

  const parts = [
    `${name}=${locale}`,
    "path=/",
    `max-age=${LOCALE_COOKIE_MAX_AGE_SECONDS}`,
    "SameSite=Lax",
  ];
  if (process.env.NODE_ENV === "production") {
    parts.push("Secure");
  }
  document.cookie = parts.join("; ");
}

export function setClientUiLocaleCookie(locale: AppLocale): void {
  setClientLocaleCookie(UI_LOCALE_COOKIE_NAME, locale);
}

export function setClientMarketingLocaleCookie(locale: AppLocale): void {
  setClientLocaleCookie(LOCALE_COOKIE_NAME, locale);
}
