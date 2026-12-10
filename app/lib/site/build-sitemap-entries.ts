import { defaultLocale, locales } from "@/i18n/config";
import type { AppLocale } from "@/i18n/config";
import { listPublishedBlogPosts } from "@/lib/blog/db";
import {
  getLocalizedRegistryPath,
  listCanonicalRegistryKeys,
  resolveCanonicalKeyFromPath,
} from "@/lib/site/site-page-locale";
import { listPageSeoOverrides, mergeEffectiveSeo } from "@/lib/site/resolve-page-metadata";
import { SITE_PAGE_REGISTRY, type SitePageRegistryEntry } from "@/lib/site/site-page-registry";
import { absoluteUrl } from "@/lib/site/site-origin";
import { createClient } from "@/lib/supabase/server";

export type SitemapUrlEntry = {
  url: string;
  lastModified: Date;
  changeFrequency: SitePageRegistryEntry["sitemap"]["changeFrequency"];
  priority: number;
  alternates: Record<string, string>;
};

function getRegistryEntryForCanonicalKey(canonicalKey: string): SitePageRegistryEntry | null {
  const registryPath = canonicalKey.startsWith("static:")
    ? getLocalizedRegistryPath(canonicalKey, "en")
    : canonicalKey.startsWith("/")
      ? canonicalKey
      : getLocalizedRegistryPath(canonicalKey, "en");

  return (
    SITE_PAGE_REGISTRY.find((entry) => entry.path === registryPath) ??
    SITE_PAGE_REGISTRY.find(
      (entry) => resolveCanonicalKeyFromPath(entry.path) === canonicalKey,
    ) ??
    null
  );
}

export async function buildSitemapEntries(): Promise<SitemapUrlEntry[]> {
  const overrides = await listPageSeoOverrides();
  const overrideByKeyLocale = new Map(
    overrides.map((row) => [`${row.canonical_key}:${row.locale}`, row]),
  );

  const entries: SitemapUrlEntry[] = [];

  for (const canonicalKey of listCanonicalRegistryKeys()) {
    const registryEntry = getRegistryEntryForCanonicalKey(canonicalKey);
    if (!registryEntry) continue;

    const hreflangAlternates: Record<string, string> = {};
    const localeUrls: Partial<Record<AppLocale, string>> = {};

    for (const locale of locales) {
      const localizedPath = getLocalizedRegistryPath(canonicalKey, locale);
      const effective = mergeEffectiveSeo(
        localizedPath,
        locale,
        overrideByKeyLocale.get(`${canonicalKey}:${locale}`) ?? null,
      );

      if (!effective?.indexable) continue;

      const url = absoluteUrl(localizedPath);
      localeUrls[locale] = url;
      hreflangAlternates[locale] = url;
    }

    if (Object.keys(hreflangAlternates).length === 0) continue;

    hreflangAlternates["x-default"] =
      hreflangAlternates[defaultLocale] ?? Object.values(hreflangAlternates)[0]!;

    for (const locale of locales) {
      const url = localeUrls[locale];
      if (!url) continue;

      const localizedPath = getLocalizedRegistryPath(canonicalKey, locale);
      const effective = mergeEffectiveSeo(
        localizedPath,
        locale,
        overrideByKeyLocale.get(`${canonicalKey}:${locale}`) ?? null,
      );

      if (!effective?.indexable) continue;

      entries.push({
        url,
        lastModified: effective.updatedAt
          ? new Date(effective.updatedAt)
          : new Date(),
        changeFrequency: registryEntry.sitemap.changeFrequency,
        priority: registryEntry.sitemap.priority,
        alternates: hreflangAlternates,
      });
    }
  }

  entries.push(...(await buildBlogPostSitemapEntries()));

  return entries;
}

function blogPostPath(slug: string, locale: AppLocale): string {
  return locale === defaultLocale ? `/blog/${slug}` : `/fr/blog/${slug}`;
}

async function buildBlogPostSitemapEntries(): Promise<SitemapUrlEntry[]> {
  const supabase = await createClient();
  const byPostId = new Map<
    string,
    {
      publishedAt: string | null;
      updatedAt: string;
      translations: Partial<Record<AppLocale, string>>;
    }
  >();

  for (const locale of locales) {
    const rows = await listPublishedBlogPosts(supabase, locale, { limit: 500 });
    for (const { post, translation } of rows) {
      const existing = byPostId.get(post.id) ?? {
        publishedAt: post.published_at,
        updatedAt: translation.updated_at,
        translations: {},
      };
      existing.translations[locale] = translation.slug;
      if (post.published_at && (!existing.publishedAt || post.published_at > existing.publishedAt)) {
        existing.publishedAt = post.published_at;
      }
      if (translation.updated_at > existing.updatedAt) {
        existing.updatedAt = translation.updated_at;
      }
      byPostId.set(post.id, existing);
    }
  }

  const blogEntries: SitemapUrlEntry[] = [];

  for (const row of byPostId.values()) {
    const hreflangAlternates: Record<string, string> = {};
    const localeUrls: Partial<Record<AppLocale, string>> = {};

    for (const locale of locales) {
      const slug = row.translations[locale];
      if (!slug) continue;
      const url = absoluteUrl(blogPostPath(slug, locale));
      localeUrls[locale] = url;
      hreflangAlternates[locale] = url;
    }

    if (Object.keys(hreflangAlternates).length === 0) continue;

    hreflangAlternates["x-default"] =
      hreflangAlternates[defaultLocale] ?? Object.values(hreflangAlternates)[0]!;

    const lastModified = new Date(row.updatedAt || row.publishedAt || Date.now());

    for (const locale of locales) {
      const url = localeUrls[locale];
      if (!url) continue;

      blogEntries.push({
        url,
        lastModified,
        changeFrequency: "monthly",
        priority: 0.6,
        alternates: hreflangAlternates,
      });
    }
  }

  return blogEntries;
}
