import { notFound, permanentRedirect } from "next/navigation";
import { setRequestLocale } from "next-intl/server";

import "@/app/marketing-pages.css";

import { defaultLocale, locales, type AppLocale } from "@/i18n/config";
import { MarketingPageShell } from "@/components/marketing/marketing-page-shell";
import { isPlatformSignupEnabled } from "@/lib/admin/platform-settings";
import {
  buildMarketingLocalizedPath,
  getMarketingLocaleSlug,
  resolveMarketingCanonicalKeyLoose,
} from "@/lib/i18n/marketing-slugs";
import type { MarketingContentKey } from "@/lib/i18n/marketing-slugs";
import {
  getMarketingPage,
  listMarketingSlugs,
} from "@/lib/site/pages/get-marketing-page";
import type { MarketingPageType } from "@/lib/site/pages/types";
import { resolvePageMetadata } from "@/lib/site/resolve-page-metadata";

type MarketingRouteConfig = {
  type: MarketingPageType;
};

export function createMarketingPageHandlers(config: MarketingRouteConfig) {
  const { type } = config;

  return {
    generateStaticParams() {
      const locales: AppLocale[] = ["en", "fr"];
      return locales.flatMap((locale) =>
        listMarketingSlugs(type, locale).map((slug) => ({ locale, slug })),
      );
    },

    async generateMetadata({
      params,
    }: {
      params: Promise<{ locale: string; slug: string }>;
    }) {
      const { slug, locale } = await params;
      if (!locales.includes(locale as AppLocale)) return {};
      const appLocale = locale as AppLocale;
      const page = getMarketingPage(type, slug, appLocale);
      if (!page) return {};

      const canonicalKey = resolveMarketingCanonicalKeyLoose(type, slug, appLocale);
      if (!canonicalKey) return {};

      return resolvePageMetadata(
        buildMarketingLocalizedPath(canonicalKey as MarketingContentKey, appLocale),
        appLocale,
      );
    },

    async MarketingPage({
      params,
    }: {
      params: Promise<{ locale: string; slug: string }>;
    }) {
      const { slug, locale } = await params;
      if (!locales.includes(locale as AppLocale)) notFound();

      setRequestLocale(locale);
      const appLocale = locale as AppLocale;
      const canonicalKey = resolveMarketingCanonicalKeyLoose(type, slug, appLocale);
      if (!canonicalKey) notFound();

      const localizedSlug = getMarketingLocaleSlug(canonicalKey, appLocale);
      if (appLocale !== defaultLocale && slug !== localizedSlug) {
        permanentRedirect(
          buildMarketingLocalizedPath(canonicalKey as MarketingContentKey, appLocale),
        );
      }

      const page = getMarketingPage(type, localizedSlug, appLocale);
      if (!page) notFound();

      const signupEnabled = await isPlatformSignupEnabled();
      const displayPath = buildMarketingLocalizedPath(
        canonicalKey as MarketingContentKey,
        appLocale,
      );

      return (
        <MarketingPageShell
          page={page}
          path={displayPath}
          signupEnabled={signupEnabled}
        />
      );
    },
  };
}
