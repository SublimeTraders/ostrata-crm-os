/**
 * Build a compact page-number window for jump navigation.
 * Always includes 1 and totalPages; neighbors of current; ellipsis gaps as null.
 *
 * @example buildPageWindow(5, 12) → [1, null, 4, 5, 6, null, 12]
 */
export function buildPageWindow(
  currentPage: number,
  totalPages: number,
  siblingCount = 1,
): Array<number | null> {
  const total = Math.max(1, Math.floor(totalPages));
  const current = Math.min(Math.max(1, Math.floor(currentPage)), total);
  const siblings = Math.max(0, Math.floor(siblingCount));

  if (total <= siblings * 2 + 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages = new Set<number>([1, total]);
  for (let p = current - siblings; p <= current + siblings; p += 1) {
    if (p >= 1 && p <= total) pages.add(p);
  }

  // Fill near start/end so "1 … 2" never appears
  if (current <= siblings + 3) {
    for (let p = 2; p <= siblings * 2 + 3; p += 1) {
      if (p < total) pages.add(p);
    }
  }
  if (current >= total - (siblings + 2)) {
    for (let p = total - (siblings * 2 + 2); p < total; p += 1) {
      if (p > 1) pages.add(p);
    }
  }

  const sorted = Array.from(pages).sort((a, b) => a - b);
  const result: Array<number | null> = [];
  for (let i = 0; i < sorted.length; i += 1) {
    const page = sorted[i]!;
    if (i > 0 && page - sorted[i - 1]! > 1) {
      result.push(null);
    }
    result.push(page);
  }
  return result;
}
