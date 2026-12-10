"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";

import { MarketingPilotDemo } from "@/components/marketing/marketing-pilot-demo";
import { MarketingSignupAction } from "@/components/marketing/marketing-signup-action";
import type { MarketingPageContent } from "@/lib/site/pages/types";

type MarketingHeroProps = {
  page: MarketingPageContent;
  signupEnabled?: boolean;
};

export function MarketingHero({ page, signupEnabled = false }: MarketingHeroProps) {
  const t = useTranslations("marketing.hero");
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const id = window.setTimeout(() => {
      heroRef.current?.classList.add("marketing-hero-ready");
    }, 60);
    return () => clearTimeout(id);
  }, []);

  return (
    <section className="marketing-hero" aria-label={t("ariaLabel")} ref={heroRef}>
      <div className="marketing-hero-bar" aria-hidden="true" />
      <div className="wrap marketing-hero-inner">
        <div className="marketing-hero-copy">
          <h1 className="marketing-hero-headline">{page.headline}</h1>
          <p className="marketing-hero-sub">{page.lede}</p>
          <div className="marketing-hero-actions">
            <MarketingSignupAction signupEnabled={signupEnabled} variant="hero" />
          </div>
        </div>

        <aside className="marketing-hero-aside" aria-label={t("pilotExample")}>
          <MarketingPilotDemo
            example={page.pilotDemo}
            variant="hero"
            pixelBackdrop={page.type === "feature"}
          />
        </aside>
      </div>
    </section>
  );
}
