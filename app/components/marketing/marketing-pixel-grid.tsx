"use client";

import { useMemo, type CSSProperties } from "react";

import { buildPixelCells, type PixelGridLayout } from "@/lib/marketing/pixel-grid-cells";
import { useMediaQuery } from "@/lib/hooks/use-media-query";
import { cn } from "@/lib/utils";

type MarketingPixelGridProps = PixelGridLayout & {
  className?: string;
  pixelClassName?: string;
  centerX?: number;
  centerY?: number;
  profile?: "hero" | "pilot";
  animated?: boolean;
};

export function MarketingPixelGrid({
  cols,
  rows,
  className,
  pixelClassName = "marketing-pixel",
  centerX,
  centerY,
  profile = "hero",
  animated = true,
}: MarketingPixelGridProps) {
  const reduceMotion = useMediaQuery("(prefers-reduced-motion: reduce)");
  const isPilotPixel = pixelClassName === "marketing-pilot-pixel";

  const cells = useMemo(
    () => buildPixelCells({ cols, rows, centerX, centerY, profile }),
    [centerX, centerY, cols, profile, rows],
  );

  const useCssAnimation = animated && !reduceMotion && !isPilotPixel;
  const usePilotBlink = isPilotPixel && animated && !reduceMotion;

  return (
    <div
      className={className}
      aria-hidden="true"
      style={
        {
          "--pixel-cols": cols,
          "--pixel-rows": rows,
        } as CSSProperties
      }
    >
      {cells.map((cell) => {
        const col = (cell.id % cols) + 1;
        const row = Math.floor(cell.id / cols) + 1;
        const style = {
          gridColumnStart: col,
          gridRowStart: row,
          "--pixel-peak": cell.peak,
          "--pixel-delay": `${cell.delay}s`,
          "--pixel-duration": `${cell.duration}s`,
        } as CSSProperties;

        if (usePilotBlink) {
          // Blink timing comes from CSS; never set inline opacity (it blocks the animation).
        } else if (!useCssAnimation) {
          style.opacity = Number(cell.peak);
        } else if (reduceMotion) {
          style.opacity = Number(cell.peak) * 0.45;
        }

        return (
          <span
            key={cell.id}
            className={cn(pixelClassName, `${pixelClassName}--tone-${cell.tone}`)}
            style={style}
          />
        );
      })}
    </div>
  );
}
