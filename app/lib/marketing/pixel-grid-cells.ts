export type PixelCell = {
  id: number;
  peak: string;
  delay: string;
  duration: string;
  tone: 0 | 1 | 2;
};

export type PixelGridLayout = {
  cols: number;
  rows: number;
};

/** Integer hash → 0–1 float (stable across Node and browser). */
export function cellRand(index: number, salt: number): number {
  let t = (index * 374761393 + salt * 668265263) | 0;
  t = Math.imul(t ^ (t >>> 13), 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

export function roundCss(value: number, digits = 4): string {
  return value.toFixed(digits);
}

type BuildPixelCellsOptions = {
  cols: number;
  rows: number;
  centerX?: number;
  centerY?: number;
  /** Looser scatter for pilot backdrops — more visible dots across a wider area. */
  profile?: "hero" | "pilot";
};

const DENSITY_PROFILES = {
  hero: { skipAt: 0.52, densityMin: 0.28, centerWeight: 0.55 },
  pilot: { skipAt: 0.22, densityMin: 0.1, centerWeight: 0.32 },
} as const;

export function buildPixelCells({
  cols,
  rows,
  centerX = 0.55,
  centerY = 0.35,
  profile = "hero",
}: BuildPixelCellsOptions): PixelCell[] {
  const { skipAt, densityMin, centerWeight } = DENSITY_PROFILES[profile];
  const out: PixelCell[] = [];
  const total = cols * rows;
  const peakBase = profile === "pilot" ? 0.42 : 0.18;
  const peakRange = profile === "pilot" ? 0.48 : 0.55;

  for (let i = 0; i < total; i += 1) {
    const r = cellRand(i, 1);
    if (r < skipAt) continue;

    const density = cellRand(i, 2);
    const col = i % cols;
    const row = Math.floor(i / cols);
    const centerBias =
      1 -
      Math.min(
        1,
        (Math.abs(col - cols * centerX) / (cols * 0.5) +
          Math.abs(row - rows * centerY) / (rows * 0.55)) *
          centerWeight,
      );

    if (density * centerBias < densityMin) continue;

    out.push({
      id: i,
      peak: roundCss(peakBase + cellRand(i, 3) * peakRange),
      delay: roundCss(cellRand(i, 4) * (profile === "pilot" ? 3.5 : 5)),
      duration: roundCss(
        profile === "pilot" ? 1.2 + cellRand(i, 5) * 2.4 : 2.8 + cellRand(i, 5) * 3.6,
      ),
      tone: (Math.floor(cellRand(i, 6) * 3) as 0 | 1 | 2) ?? 0,
    });
  }

  return out;
}
