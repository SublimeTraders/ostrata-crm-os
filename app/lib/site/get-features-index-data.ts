import {
  FEATURE_CATALOG,
  FEATURE_PILLAR_ORDER,
  type FeaturePillarKey,
} from "@/lib/site/feature-pillars";

export type FeaturesIndexCard = {
  id: string;
  navItemId: string;
  href: string;
  featured?: boolean;
};

export type FeaturesIndexPillar = {
  key: FeaturePillarKey;
  titleKey: string;
  descriptionKey: string;
  anchorId: string;
  features: FeaturesIndexCard[];
};

export function getFeaturesIndexData(): FeaturesIndexPillar[] {
  return FEATURE_PILLAR_ORDER.map((pillarKey) => {
    const anchorId =
      pillarKey === "dataAutomation"
        ? "data-automation"
        : pillarKey === "trust"
          ? "trust"
          : pillarKey;

    return {
      key: pillarKey,
      titleKey: `pillars.${pillarKey}.title`,
      descriptionKey: `pillars.${pillarKey}.description`,
      anchorId,
      features: FEATURE_CATALOG.filter((f) => f.pillar === pillarKey).map((entry) => ({
        id: entry.id,
        navItemId: entry.navItemId,
        href: `/features/${entry.id}`,
        featured: entry.featured,
      })),
    };
  });
}
