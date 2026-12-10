import { describe, expect, it } from "vitest";

import {
  NAV_CHIP_CARET,
  NAV_CHIP_TIP_EDGE,
  NAV_CHIP_TIP_GAP,
  placeNavChipTip,
} from "@/lib/setup-guide/place-nav-chip-tip";

describe("placeNavChipTip", () => {
  it("centers the tip under a mid-screen chip", () => {
    const placement = placeNavChipTip({
      anchorCenterX: 640,
      anchorBottom: 48,
      tipWidth: 280,
      viewportWidth: 1280,
    });
    expect(placement.left).toBe(640 - 140);
    expect(placement.top).toBe(48 + NAV_CHIP_TIP_GAP);
    expect(placement.width).toBe(280);
    expect(placement.caretLeft).toBe(140);
  });

  it("clamps to the right edge without shrinking width", () => {
    const placement = placeNavChipTip({
      anchorCenterX: 1200,
      anchorBottom: 48,
      tipWidth: 320,
      viewportWidth: 1280,
    });
    expect(placement.left).toBe(1280 - 320 - NAV_CHIP_TIP_EDGE);
    expect(placement.width).toBe(320);
    expect(placement.left + placement.caretLeft).toBe(1200);
  });

  it("clamps to the left edge and keeps the caret on the chip", () => {
    const placement = placeNavChipTip({
      anchorCenterX: 40,
      anchorBottom: 48,
      tipWidth: 320,
      viewportWidth: 1280,
    });
    expect(placement.left).toBe(NAV_CHIP_TIP_EDGE);
    expect(placement.width).toBe(320);
    expect(placement.caretLeft).toBe(40 - NAV_CHIP_TIP_EDGE);
  });

  it("caps width when the tip is wider than the viewport", () => {
    const placement = placeNavChipTip({
      anchorCenterX: 200,
      anchorBottom: 48,
      tipWidth: 800,
      viewportWidth: 390,
    });
    expect(placement.width).toBe(390 - NAV_CHIP_TIP_EDGE * 2);
    expect(placement.left).toBe(NAV_CHIP_TIP_EDGE);
    expect(placement.caretLeft).toBeGreaterThanOrEqual(NAV_CHIP_CARET + 4);
    expect(placement.caretLeft).toBeLessThanOrEqual(
      placement.width - NAV_CHIP_CARET - 4,
    );
  });
});
