"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";

import { MarketingFeaturesShowcase } from "@/components/marketing/marketing-features-showcase";
import type { FeaturePillarKey } from "@/lib/site/feature-pillars";

type FeaturesIndexPillarShowcaseProps = {
  pillar: FeaturePillarKey;
};

export function FeaturesIndexPillarShowcase({ pillar }: FeaturesIndexPillarShowcaseProps) {
  const t = useTranslations("featuresIndex.showcase");

  if (pillar === "core") {
    return (
      <figure className="features-index-showcase features-index-showcase--screenshot">
        <Image
          src="/marketing/pilot-workspace-showcase.png"
          alt={t("workspaceScreenshotAlt")}
          width={1453}
          height={769}
          className="features-index-showcase-screenshot"
          sizes="(max-width: 960px) 100vw, min(960px, 100vw)"
          priority
          unoptimized
        />
      </figure>
    );
  }

  return <MarketingFeaturesShowcase pillar={pillar} />;
}
