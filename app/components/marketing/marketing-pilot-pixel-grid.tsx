"use client";

import { MarketingPixelGrid } from "@/components/marketing/marketing-pixel-grid";

const SIZE = 34;

export function MarketingPilotPixelGrid() {
  return (
    <MarketingPixelGrid
      cols={SIZE}
      rows={SIZE}
      centerX={0.5}
      centerY={0.5}
      profile="pilot"
      animated
      className="marketing-pilot-pixel-grid"
      pixelClassName="marketing-pilot-pixel"
    />
  );
}
