export const locales = ["en", "fr"] as const;

export type AppLocale = (typeof locales)[number];

export const defaultLocale: AppLocale = "en";

export function isAppLocale(value: string): value is AppLocale {
  return locales.includes(value as AppLocale);
}

export const localeLabels: Record<AppLocale, string> = {
  en: "English",
  fr: "Français",
};

export const LOCALE_COOKIE_NAME = "NEXT_LOCALE";

/** App UI language from personal settings — overrides URL/browser on dashboard/admin routes. */
export const UI_LOCALE_COOKIE_NAME = "OSTRATA_UI_LOCALE";
