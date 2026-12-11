import LandingHome from "@/components/landing/LandingHome";
import { HomepageJsonLd } from "@/components/site/homepage-json-ld";
import { TelegramWebAppRedirect } from "@/components/telegram/telegram-webapp-redirect";
import { isPlatformSignupEnabled } from "@/lib/admin/platform-settings";
import { getFreeSeatPoolSize } from "@/lib/billing/platform-billing-plan";
import { getStaticLocalizedPath } from "@/lib/i18n/marketing-slugs";
import { resolvePageMetadata } from "@/lib/site/resolve-page-metadata";
import { getLocale } from "next-intl/server";

import "@/app/landing-home.css";
import "@/app/landing-hero-showcase.css";

export const revalidate = 3600; // Cache for 1 hour

export async function generateMetadata() {
  const locale = await getLocale();
  return resolvePageMetadata(
    getStaticLocalizedPath("home", locale as "en" | "fr"),
    locale as "en" | "fr",
  );
}

export default async function Home() {
  const [signupEnabled, freeSeatPoolSize, locale] = await Promise.all([
    isPlatformSignupEnabled(),
    getFreeSeatPoolSize(),
    getLocale(),
  ]);

  return (
    <>
      <HomepageJsonLd locale={locale as "en" | "fr"} />
      <TelegramWebAppRedirect />
      <LandingHome
        locale={locale as "en" | "fr"}
        signupEnabled={signupEnabled}
        freeSeatPoolSize={freeSeatPoolSize}
      />
    </>
  );
}
