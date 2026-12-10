import type { Metadata } from "next";

import type { AppLocale } from "@/i18n/config";
import { defaultLocale, locales } from "@/i18n/config";
import { fillFreeSeatPlaceholders } from "@/lib/billing/free-seat-copy";
import { getFreeSeatPoolSize } from "@/lib/billing/platform-billing-plan";
import { applyLocaleSeoDefaults } from "@/lib/site/locale-seo-defaults";
import { fetchAllPageSeoOverrides, fetchPageSeoOverride } from "@/lib/site/page-seo-db";
import {
  buildHreflangAlternates,
  getLocalizedRegistryPath,
  getRegistryEntryForPath,
  resolveCanonicalKeyFromPath,
} from "@/lib/site/site-page-locale";
import { getSitePageRegistryEntry } from "@/lib/site/site-page-registry";
import { absoluteUrl } from "@/lib/site/site-origin";

export type PageSeoOverrideRow = {
  path: string;
  canonical_key: string | null;
  locale: string;
  title: string | null;
  description: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image_url: string | null;
  canonical_url: string | null;
  indexable: boolean | null;
  updated_at: string;
  updated_by: string | null;
};

export type EffectivePageSeo = {
  path: string;
  canonicalKey: string;
  locale: AppLocale;
  title: string;
  description: string;
  ogTitle: string;
  ogDescription: string;
  ogImageUrl: string | null;
  canonicalUrl: string;
  indexable: boolean;
  isCustomized: boolean;
  updatedAt: string | null;
};

function pickOverride<T>(override: T | null | undefined, fallback: T): T {
  return override ?? fallback;
}

export async function getPageSeoOverride(
  canonicalKey: string,
  locale: AppLocale,
): Promise<PageSeoOverrideRow | null> {
  try {
    return await fetchPageSeoOverride(canonicalKey, locale);
  } catch (err) {
    console.error("[page-seo] read override", canonicalKey, locale, err);
    return null;
  }
}

export async function listPageSeoOverrides(): Promise<PageSeoOverrideRow[]> {
  try {
    return await fetchAllPageSeoOverrides();
  } catch (err) {
    console.error("[page-seo] list overrides", err);
    return [];
  }
}

export function mergeEffectiveSeo(
  path: string,
  locale: AppLocale,
  override: PageSeoOverrideRow | null,
): EffectivePageSeo | null {
  const entry = getRegistryEntryForPath(path) ?? getSitePageRegistryEntry(path);
  if (!entry) return null;

  const canonicalKey = resolveCanonicalKeyFromPath(path) ?? path;
  const localizedPath = getLocalizedRegistryPath(canonicalKey, locale);
  const localizedSeo = applyLocaleSeoDefaults(canonicalKey, locale, entry.seo);
  const canonicalUrl = pickOverride(
    override?.canonical_url,
    absoluteUrl(localizedPath),
  );

  return {
    path: localizedPath,
    canonicalKey,
    locale,
    title: pickOverride(override?.title, localizedSeo.title),
    description: pickOverride(override?.description, localizedSeo.description),
    ogTitle: pickOverride(override?.og_title, localizedSeo.ogTitle),
    ogDescription: pickOverride(override?.og_description, localizedSeo.ogDescription),
    ogImageUrl: override?.og_image_url ?? null,
    canonicalUrl,
    indexable: pickOverride(override?.indexable, localizedSeo.indexable),
    isCustomized: override !== null,
    updatedAt: override?.updated_at ?? null,
  };
}

export async function resolveEffectiveSeo(
  path: string,
  locale: AppLocale = defaultLocale,
): Promise<EffectivePageSeo | null> {
  const canonicalKey = resolveCanonicalKeyFromPath(path);
  if (!canonicalKey) return null;
  const [override, freeSeatPoolSize] = await Promise.all([
    getPageSeoOverride(canonicalKey, locale),
    getFreeSeatPoolSize(),
  ]);
  const effective = mergeEffectiveSeo(path, locale, override);
  if (!effective) return null;
  return {
    ...effective,
    description: fillFreeSeatPlaceholders(
      effective.description,
      locale,
      freeSeatPoolSize,
    ),
    ogDescription: fillFreeSeatPlaceholders(
      effective.ogDescription,
      locale,
      freeSeatPoolSize,
    ),
  };
}

export async function resolvePageMetadata(
  path: string,
  locale: AppLocale = defaultLocale,
): Promise<Metadata> {
  const effective = await resolveEffectiveSeo(path, locale);
  if (!effective) {
    return {};
  }

  const ogImage = effective.ogImageUrl
    ? [{ url: effective.ogImageUrl }]
    : [{ url: absoluteUrl("/icon-192.png") }];

  const hreflang = buildHreflangAlternates(path);
  const alternateLocales = locales.filter((l) => l !== locale);

  return {
    title: effective.title,
    description: effective.description,
    alternates: {
      canonical: effective.canonicalUrl,
      languages: hreflang,
    },
    robots: effective.indexable
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      title: effective.ogTitle,
      description: effective.ogDescription,
      url: effective.canonicalUrl,
      siteName: "OSTRATA",
      type: "website",
      locale: locale === "fr" ? "fr_FR" : "en_GB",
      alternateLocale: alternateLocales.map((l) => (l === "fr" ? "fr_FR" : "en_GB")),
      images: ogImage,
    },
    twitter: {
      card: "summary",
      title: effective.ogTitle,
      description: effective.ogDescription,
      images: ogImage.map((image) => image.url),
    },
  };
}
