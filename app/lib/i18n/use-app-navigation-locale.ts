"use client";

import { useLocale } from "next-intl";
import { useSyncExternalStore } from "react";

import type { AppLocale } from "@/i18n/config";
import { parseUiLocaleFromCookieHeader } from "@/lib/i18n/app-ui-locale";

function readClientUiLocale(): AppLocale | null {
  if (typeof document === "undefined") {
    return null;
  }
  return parseUiLocaleFromCookieHeader(document.cookie);
}

/** Dashboard/admin links should follow personal UI locale when set. */
export function useAppNavigationLocale(): AppLocale {
  const routeLocale = useLocale() as AppLocale;
  const uiLocale = useSyncExternalStore(
    () => () => {},
    readClientUiLocale,
    () => null,
  );

  return uiLocale ?? routeLocale;
}
