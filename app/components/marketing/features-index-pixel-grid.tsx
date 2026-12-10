"use client";

import { MarketingPixelGrid } from "@/components/marketing/marketing-pixel-grid";

const COLS = 56;
const ROWS = 22;

export function FeaturesIndexPixelGrid() {
  return (
    <MarketingPixelGrid
      cols={COLS}
      rows={ROWS}
      className="features-index-pixel-grid"
      pixelClassName="features-index-pixel"
    />
  );
}
