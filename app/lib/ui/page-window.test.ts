import { describe, expect, it } from "vitest";

import { buildPageWindow } from "@/lib/ui/page-window";

describe("buildPageWindow", () => {
  it("returns single page for empty or one-page lists", () => {
    expect(buildPageWindow(1, 1)).toEqual([1]);
    expect(buildPageWindow(1, 0)).toEqual([1]);
  });

  it("lists all pages when few", () => {
    expect(buildPageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(buildPageWindow(2, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPageWindow(1, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("inserts ellipsis for larger ranges", () => {
    expect(buildPageWindow(1, 10)).toEqual([1, 2, 3, 4, 5, null, 10]);
    expect(buildPageWindow(5, 12)).toEqual([1, null, 4, 5, 6, null, 12]);
    expect(buildPageWindow(12, 12)).toEqual([1, null, 8, 9, 10, 11, 12]);
  });

  it("clamps current page into range", () => {
    expect(buildPageWindow(99, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(buildPageWindow(-2, 5)).toEqual([1, 2, 3, 4, 5]);
  });
});
