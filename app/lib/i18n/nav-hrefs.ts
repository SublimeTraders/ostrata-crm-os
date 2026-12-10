import type { AppLocale } from "@/i18n/config";
import {
  buildMarketingLocalizedPath,
  getCanonicalKeyFromEnglishPath,
  getStaticLocalizedPath,
  type StaticPageKey,
} from "@/lib/i18n/marketing-slugs";

const STATIC_HREF_TO_KEY: Record<string, StaticPageKey> = {
  "/help": "help",
  "/privacy": "privacy",
  "/terms": "terms",
  "/docs/api": "docsApi",
  "/docs/mcp": "docsMcp",
  "/features": "featuresIndex",
  "/conversational-crm-smb": "guideConversationalCrm",
  "/ai-crm-smb": "guideAiCrm",
  "/crm-mcp": "guideCrmMcp",
  "/pricing": "pricing",
};

/**
 * Localize an English marketing/static href for the active locale.
 * Prefer `getCanonicalKeyFromEnglishPath` so new use-case/feature pages
 * cannot be forgotten in a hand-maintained map (OS-75).
 */
export function localizeMarketingHref(href: string, locale: AppLocale): string {
  if (href.startsWith("/#")) {
    return locale === "fr" ? `/fr${href}` : href;
  }

  const staticKey = STATIC_HREF_TO_KEY[href];
  if (staticKey) {
    return getStaticLocalizedPath(staticKey, locale);
  }

  const marketingKey = getCanonicalKeyFromEnglishPath(href);
  if (marketingKey) {
    return buildMarketingLocalizedPath(marketingKey, locale);
  }

  return href;
}
