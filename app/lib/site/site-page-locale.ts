import type { AppLocale } from "@/i18n/config";
import { defaultLocale, locales } from "@/i18n/config";
import {
  buildMarketingLocalizedPath,
  getCanonicalKeyFromEnglishPath,
  getStaticLocalizedPath,
  resolveMarketingCanonicalKey,
  type MarketingContentKey,
} from "@/lib/i18n/marketing-slugs";
import type { StaticPageKey } from "@/lib/i18n/marketing-slugs";
import { getSitePageRegistryEntry, SITE_PAGE_REGISTRY } from "@/lib/site/site-page-registry";
import type { SitePageRegistryEntry } from "@/lib/site/site-page-registry";
import { absoluteUrl } from "@/lib/site/site-origin";

const STATIC_PAGE_KEYS: Record<string, StaticPageKey> = {
  "/": "home",
  "/blog": "blog",
  "/help": "help",
  "/privacy": "privacy",
  "/terms": "terms",
  "/docs/api": "docsApi",
  "/docs/mcp": "docsMcp",
  "/features": "featuresIndex",
  "/plans": "pricing",
  "/pricing": "pricing",
  "/conversational-crm-smb": "guideConversationalCrm",
  "/ai-crm-smb": "guideAiCrm",
  "/siren-crm-enrichment": "guideSirenEnrichment",
  "/crm-mcp": "guideCrmMcp",
  "/fr/blog": "blog",
  "/fr/aide": "help",
  "/fr/confidentialite": "privacy",
  "/fr/conditions": "terms",
  "/fr/fonctionnalites": "featuresIndex",
  "/fr/plans": "pricing",
  "/fr/tarifs": "pricing",
  "/fr/crm-conversationnel-pme": "guideConversationalCrm",
  "/fr/crm-ia-pme": "guideAiCrm",
  "/fr/enrichissement-siren-crm": "guideSirenEnrichment",
  "/fr/crm-mcp": "guideCrmMcp",
  "/fr/docs/api": "docsApi",
  "/fr/docs/mcp": "docsMcp",
};

export function resolveCanonicalKeyFromPath(path: string): string | null {
  const marketingKey = getCanonicalKeyFromEnglishPath(path);
  if (marketingKey) return marketingKey;

  const bare = path.startsWith("/fr/") ? path.slice(3) : path === "/fr" ? "/" : path;
  const marketingKeyFr = getCanonicalKeyFromEnglishPath(bare);
  if (marketingKeyFr) return marketingKeyFr;

  if (path.startsWith("/fr/fonctionnalites/")) {
    const slug = path.split("/").pop()!;
    return resolveMarketingCanonicalKey("feature", slug, "fr");
  }
  if (path.startsWith("/fr/cas-d-usage/")) {
    const slug = path.split("/").pop()!;
    return resolveMarketingCanonicalKey("use-case", slug, "fr");
  }
  if (path.startsWith("/fr/secteurs/")) {
    const slug = path.split("/").pop()!;
    return resolveMarketingCanonicalKey("vertical", slug, "fr");
  }

  const staticKey = STATIC_PAGE_KEYS[path] ?? STATIC_PAGE_KEYS[bare];
  if (staticKey) return `static:${staticKey}`;

  const entry = getSitePageRegistryEntry(path);
  return entry ? path : null;
}

export function getLocalizedRegistryPath(
  canonicalKey: string,
  locale: AppLocale,
): string {
  if (canonicalKey.startsWith("static:")) {
    const staticKey = canonicalKey.replace("static:", "") as StaticPageKey;
    return getStaticLocalizedPath(staticKey, locale);
  }

  try {
    return buildMarketingLocalizedPath(canonicalKey as MarketingContentKey, locale);
  } catch {
    return canonicalKey;
  }
}

export function getRegistryEntryForPath(path: string): SitePageRegistryEntry | null {
  const direct = getSitePageRegistryEntry(path);
  if (direct) return direct;

  const canonicalKey = resolveCanonicalKeyFromPath(path);
  if (!canonicalKey) return null;

  if (canonicalKey.startsWith("static:")) {
    const enPath = getLocalizedRegistryPath(canonicalKey, defaultLocale);
    return getSitePageRegistryEntry(enPath);
  }

  const enPath = buildMarketingLocalizedPath(canonicalKey as MarketingContentKey, defaultLocale);
  return getSitePageRegistryEntry(enPath);
}

export function buildHreflangAlternates(path: string): Record<string, string> {
  const canonicalKey = resolveCanonicalKeyFromPath(path);
  if (!canonicalKey) {
    return { "x-default": absoluteUrl(path) };
  }

  const languages: Record<string, string> = {};
  for (const locale of locales) {
    const localized = getLocalizedRegistryPath(canonicalKey, locale);
    languages[locale] = absoluteUrl(localized);
  }
  languages["x-default"] = languages[defaultLocale] ?? absoluteUrl(path);
  return languages;
}

export function inferLocaleFromPath(path: string): AppLocale {
  if (path === "/fr" || path.startsWith("/fr/")) return "fr";
  return "en";
}

/** Derive stable SEO row identity from a stored override path (legacy path-only schema). */
export function inferSeoOverrideIdentity(path: string): {
  canonicalKey: string;
  locale: AppLocale;
} {
  const locale = inferLocaleFromPath(path);
  const canonicalKey = resolveCanonicalKeyFromPath(path) ?? path;
  return { canonicalKey, locale };
}

export function listCanonicalRegistryKeys(): string[] {
  const keys = new Set<string>();
  for (const entry of SITE_PAGE_REGISTRY) {
    const key = resolveCanonicalKeyFromPath(entry.path);
    if (key) keys.add(key);
    else keys.add(entry.path);
  }
  return [...keys];
}
