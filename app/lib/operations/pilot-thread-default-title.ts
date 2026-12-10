import type { AppLocale } from "@/i18n/config";
import en from "@/messages/en.json";
import fr from "@/messages/fr.json";

const DEFAULT_TITLES: Record<AppLocale, string> = {
  en: en.operations.newThread,
  fr: fr.operations.newThread,
};

/** Default Operations thread title before the first user message or a manual rename. */
export function getDefaultPilotThreadTitle(locale: AppLocale = "en"): string {
  return DEFAULT_TITLES[locale] ?? DEFAULT_TITLES.en;
}
