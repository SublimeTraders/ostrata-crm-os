"use client";

import { ArrowRight } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { FeaturesDataModelShowcase } from "@/components/marketing/features-data-model";
import { FeaturesIndexHero } from "@/components/marketing/features-index-hero";
import { FeaturesIndexPillarShowcase } from "@/components/marketing/features-index-pillar-showcase";
import { MarketingPageFooter } from "@/components/marketing/marketing-page-footer";
import { localizeMarketingHref } from "@/lib/i18n/nav-hrefs";
import type { AppLocale } from "@/i18n/config";
import type { FeaturesIndexPillar } from "@/lib/site/get-features-index-data";

type FeaturesIndexPageProps = {
  pillars: FeaturesIndexPillar[];
  signupEnabled?: boolean;
};

export function FeaturesIndexPage({ pillars, signupEnabled = false }: FeaturesIndexPageProps) {
  const locale = useLocale() as AppLocale;
  const t = useTranslations("featuresIndex");
  const tNav = useTranslations("navMenus.features");

  return (
    <div className="marketing-page features-index-page">
      <FeaturesIndexHero />

      <FeaturesDataModelShowcase />

      <div className="wrap features-index-body">
        {pillars.map((pillar) => (
          <section
            key={pillar.key}
            id={pillar.anchorId}
            className="features-index-pillar"
            aria-labelledby={`pillar-${pillar.key}`}
          >
            <header className="features-index-pillar-intro">
              <h2 id={`pillar-${pillar.key}`} className="features-index-pillar-title">
                {t(pillar.titleKey)}
              </h2>
              <p className="features-index-pillar-desc">{t(pillar.descriptionKey)}</p>
            </header>

            <FeaturesIndexPillarShowcase pillar={pillar.key} />

            <ul className="features-index-grid">
              {pillar.features.map((feature) => {
                const href = localizeMarketingHref(feature.href, locale);

                return (
                  <li key={feature.id}>
                    <a href={href} className="features-index-card">
                      <span className="features-index-card-title">
                        {tNav(`items.${feature.navItemId}.title`)}
                        <ArrowRight className="features-index-card-arrow" width={14} height={14} aria-hidden />
                      </span>
                      <span className="features-index-card-desc">
                        {tNav(`items.${feature.navItemId}.description`)}
                      </span>
                    </a>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <MarketingPageFooter signupEnabled={signupEnabled} className="features-index-footer" />
      </div>
    </div>
  );
}
