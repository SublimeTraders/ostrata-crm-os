/** Next Live view title when cloning a Standard view: `{base} Clone V{n}`. */

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function nextStandardViewCloneTitle(
  baseTitle: string,
  existingTitles: readonly string[],
): string {
  const base = baseTitle.trim() || "View";
  const pattern = new RegExp(`^${escapeRegExp(base)} Clone V(\\d+)$`, "i");
  let max = 0;
  for (const title of existingTitles) {
    const match = title.trim().match(pattern);
    if (!match) continue;
    const n = Number(match[1]);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return `${base} Clone V${max + 1}`;
}

/** Escape `%` / `_` for Postgres ILIKE prefix patterns. */
export function escapeIlikePrefix(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_");
}
