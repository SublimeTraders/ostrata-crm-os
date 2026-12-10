import { getLocale } from "next-intl/server";

import type { AppLocale } from "@/i18n/config";
import { getStaticLocalizedPath } from "@/lib/i18n/marketing-slugs";
import { LegalPage } from "@/components/legal/LegalPage";
import { PrivacyPolicyBody } from "@/components/legal/privacy-policy-body";
import { resolvePageMetadata } from "@/lib/site/resolve-page-metadata";

import "@/app/legal-pages.css";

export async function generateMetadata() {
  const locale = (await getLocale()) as AppLocale;
  return resolvePageMetadata(getStaticLocalizedPath("privacy", locale), locale);
}

const LAST_UPDATED = {
  en: "29 September 2026",
  fr: "29 septembre 2026",
} as const;

const TITLE = {
  en: "Privacy Policy",
  fr: "Politique de confidentialité",
} as const;

export default async function PrivacyPolicyPage() {
  const locale = (await getLocale()) as "en" | "fr";

  return (
    <LegalPage
      title={TITLE[locale]}
      lastUpdated={LAST_UPDATED[locale]}
      locale={locale}
    >
      <PrivacyPolicyBody locale={locale} />
    </LegalPage>
  );
}
