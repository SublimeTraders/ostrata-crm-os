import "@/app/help-docs.css";

import { HelpCenterPage } from "@/components/help/help-center-page";
import type { AppLocale } from "@/i18n/config";
import { getFreeSeatPoolSize } from "@/lib/billing/platform-billing-plan";
import {
  buildHelpSearchIndexForLocale,
  getAllHelpSectionsForLocale,
  getHelpPublicPath,
} from "@/lib/help/help-locale";
import { resolvePageMetadata } from "@/lib/site/resolve-page-metadata";
import { getStaticLocalizedPath } from "@/lib/i18n/marketing-slugs";
import { getLocale } from "next-intl/server";

export async function generateMetadata() {
  const locale = (await getLocale()) as AppLocale;
  return resolvePageMetadata(getStaticLocalizedPath("help", locale), locale);
}

export default async function PublicHelpPage() {
  const [locale, freeSeatPoolSize] = await Promise.all([
    getLocale() as Promise<AppLocale>,
    getFreeSeatPoolSize(),
  ]);
  const sections = getAllHelpSectionsForLocale(locale, freeSeatPoolSize);
  const searchIndex = buildHelpSearchIndexForLocale(locale);
  const helpPublicPath = getHelpPublicPath(locale);

  return (
    <HelpCenterPage
      sections={sections}
      searchIndex={searchIndex}
      helpPublicPath={helpPublicPath}
    />
  );
}
