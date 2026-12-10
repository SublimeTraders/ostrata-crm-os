import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";

import {
  defaultLocale,
  isAppLocale,
  LOCALE_COOKIE_NAME,
  UI_LOCALE_COOKIE_NAME,
  type AppLocale,
} from "@/i18n/config";
import { localizePathname } from "@/lib/i18n/marketing-slugs";

/** Resolves locale for server actions and API routes (no [locale] segment / i18n middleware). */
export async function getAppLocale(): Promise<AppLocale> {
  const uiLocale = await getSavedUiLocaleFromCookie();
  if (uiLocale) {
    return uiLocale;
  }

  const marketingLocale = await getSavedLocaleFromCookie();
  if (marketingLocale) {
    return marketingLocale;
  }

  return (await getLocale()) as AppLocale;
}

export async function getLocaleFromCookie(): Promise<AppLocale> {
  const saved = await getSavedLocaleFromCookie();
  return saved ?? defaultLocale;
}

/** Returns the stored marketing locale (NEXT_LOCALE), or null when unset. */
export async function getSavedLocaleFromCookie(): Promise<AppLocale | null> {
  const cookieStore = await cookies();
  const value = cookieStore.get(LOCALE_COOKIE_NAME)?.value;
  return isAppLocale(value ?? "") ? (value as AppLocale) : null;
}

/** Returns the personal app UI locale (OSTRATA_UI_LOCALE), or null when unset. */
export async function getSavedUiLocaleFromCookie(): Promise<AppLocale | null> {
  const cookieStore = await cookies();
  const value = cookieStore.get(UI_LOCALE_COOKIE_NAME)?.value;
  return isAppLocale(value ?? "") ? (value as AppLocale) : null;
}

export function parseLocaleFromCookieHeader(cookieHeader: string | null | undefined): AppLocale {
  if (!cookieHeader) {
    return defaultLocale;
  }

  const match = cookieHeader.match(
    new RegExp(`(?:^|;\\s*)${LOCALE_COOKIE_NAME}=([^;]+)`),
  );
  const value = match?.[1]?.trim();
  return isAppLocale(value ?? "") ? (value as AppLocale) : defaultLocale;
}

export function formatAppDate(
  value: Date | string | number,
  locale: AppLocale,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", options);
}

export function formatAppNumber(
  value: number,
  locale: AppLocale,
  options?: Intl.NumberFormatOptions,
): string {
  return value.toLocaleString(locale === "fr" ? "fr-FR" : "en-GB", options);
}

export { localizePathname };
