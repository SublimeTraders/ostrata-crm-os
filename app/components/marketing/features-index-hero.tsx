"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";

export function FeaturesIndexHero() {
  const t = useTranslations("featuresIndex");
  const heroRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const id = window.setTimeout(() => {
      heroRef.current?.classList.add("features-index-hero--ready");
    }, 40);
    return () => clearTimeout(id);
  }, []);

  return (
    <section
      ref={heroRef}
      className="features-index-hero"
      aria-labelledby="features-index-title"
    >
      <div className="wrap features-index-hero-content">
        <h1 id="features-index-title" className="features-index-hero-title">
          {t("title")}
        </h1>
        <p className="features-index-hero-lede">{t("lede")}</p>
      </div>
    </section>
  );
}
