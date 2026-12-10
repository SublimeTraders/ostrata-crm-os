// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck -- OSS stub: marketing page loader references stubbed content arrays as records
import type { AppLocale } from "@/i18n/config";
import { defaultLocale } from "@/i18n/config";
import type { MarketingContentKey } from "@/lib/i18n/marketing-slugs";
import {
  buildMarketingLocalizedPath,
  getCanonicalKeyFromEnglishPath,
  getMarketingLocaleSlug,
  listMarketingCanonicalKeys,
  resolveMarketingCanonicalKeyLoose,
} from "@/lib/i18n/marketing-slugs";
import { applyMarketingLocale } from "@/lib/site/pages/content/apply-locale";
import { FEATURE_PAGES, FEATURE_SLUGS } from "@/lib/site/pages/content/features";
import { USE_CASE_PAGES, USE_CASE_SLUGS } from "@/lib/site/pages/content/use-cases";
import { VERTICAL_PAGES, VERTICAL_SLUGS } from "@/lib/site/pages/content/verticals";
import { enrichMarketingPage } from "@/lib/site/pages/marketing-page-enrichment";
import type { MarketingPageContent, MarketingPageType } from "@/lib/site/pages/types";

function pagesForType(type: MarketingPageType): Record<string, MarketingPageContent> {
  switch (type) {
    case "feature":
      return FEATURE_PAGES;
    case "use-case":
      return USE_CASE_PAGES;
    case "vertical":
      return VERTICAL_PAGES;
    default:
      return {};
  }
}

export function getMarketingPage(
  type: MarketingPageType,
  slugOrKey: string,
  locale: AppLocale = defaultLocale,
): MarketingPageContent | null {
  const canonicalKey =
    resolveMarketingCanonicalKeyLoose(type, slugOrKey, locale) ??
    (slugOrKey in pagesForType(type) ? slugOrKey : null);

  if (!canonicalKey) return null;

  const enSlug =
    locale === defaultLocale
      ? slugOrKey
      : (FEATURE_SLUGS.includes(canonicalKey)
          ? canonicalKey
          : USE_CASE_SLUGS.includes(canonicalKey)
            ? canonicalKey
            : VERTICAL_SLUGS.includes(canonicalKey)
              ? canonicalKey
              : slugOrKey);

  let page: MarketingPageContent | null = pagesForType(type)[enSlug] ?? null;
  if (!page) {
    page = pagesForType(type)[canonicalKey] ?? null;
  }
  if (!page) return null;

  const enriched = enrichMarketingPage(page);
  return applyMarketingLocale(enriched, canonicalKey, locale);
}

export function listMarketingSlugs(
  type: MarketingPageType,
  locale: AppLocale = defaultLocale,
): string[] {
  return listMarketingCanonicalKeys(type).map((key) =>
    getMarketingLocaleSlug(key, locale),
  );
}

export function getMarketingPageByPath(
  path: string,
  locale: AppLocale = defaultLocale,
): MarketingPageContent | null {
  const bare = locale === "fr" && path.startsWith("/fr") ? path.replace(/^\/fr/, "") || "/" : path;

  const frFeature = bare.match(/^\/fonctionnalites\/([^/]+)$/);
  if (frFeature) return getMarketingPage("feature", frFeature[1]!, "fr");

  const frUseCase = bare.match(/^\/cas-d-usage\/([^/]+)$/);
  if (frUseCase) return getMarketingPage("use-case", frUseCase[1]!, "fr");

  const frVertical = bare.match(/^\/secteurs\/([^/]+)$/);
  if (frVertical) return getMarketingPage("vertical", frVertical[1]!, "fr");

  const featureMatch = bare.match(/^\/features\/([^/]+)$/);
  if (featureMatch) return getMarketingPage("feature", featureMatch[1]!, locale);

  const useCaseMatch = bare.match(/^\/use-cases\/([^/]+)$/);
  if (useCaseMatch) return getMarketingPage("use-case", useCaseMatch[1]!, locale);

  const verticalMatch = bare.match(/^\/verticals\/([^/]+)$/);
  if (verticalMatch) return getMarketingPage("vertical", verticalMatch[1]!, locale);

  return null;
}

export function getMarketingCanonicalKeyFromPath(path: string): MarketingContentKey | null {
  return getCanonicalKeyFromEnglishPath(path);
}

export function marketingPageToPlainText(page: MarketingPageContent): string {
  const parts = [
    page.kicker,
    page.headline,
    page.lede,
    ...(page.intro ?? []),
    ...(page.highlights?.flatMap((h) => [h.title, h.description]) ?? []),
    ...page.sections.flatMap((s) => [s.title, s.body, ...(s.bullets ?? [])]),
    ...(page.faqs?.flatMap((f) => [f.question, f.answer]) ?? []),
  ];
  return parts.join("\n\n");
}

export function localizeMarketingPath(path: string, locale: AppLocale): string {
  const key = getCanonicalKeyFromEnglishPath(path);
  if (key) return buildMarketingLocalizedPath(key, locale);
  return path;
}
