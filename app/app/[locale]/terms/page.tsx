import { getLocale } from "next-intl/server";

import type { AppLocale } from "@/i18n/config";
import { getStaticLocalizedPath } from "@/lib/i18n/marketing-slugs";
import { LegalPage } from "@/components/legal/LegalPage";
import { TermsOfServiceBody } from "@/components/legal/terms-of-service-body";
import { resolvePageMetadata } from "@/lib/site/resolve-page-metadata";

import "@/app/legal-pages.css";

export async function generateMetadata() {
  const locale = (await getLocale()) as AppLocale;
  return resolvePageMetadata(getStaticLocalizedPath("terms", locale), locale);
}

const LAST_UPDATED = {
  en: "10 August 2026",
  fr: "10 août 2026",
} as const;

const TITLE = {
  en: "Terms of Service",
  fr: "Conditions d'utilisation",
} as const;

export default async function TermsOfServicePage() {
  const locale = (await getLocale()) as "en" | "fr";

  return (
    <LegalPage
      title={TITLE[locale]}
      lastUpdated={LAST_UPDATED[locale]}
      locale={locale}
    >
      <TermsOfServiceBody locale={locale} />
    </LegalPage>
  );
}
