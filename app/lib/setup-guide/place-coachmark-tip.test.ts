import { describe, expect, it } from "vitest";

import {
  alignSideCoachmarkTip,
  mobileScrollDeltaForTipAbove,
  placeCoachmarkTip,
  placeCoachmarkTipOutsideHost,
  scrollDeltaToCenterTarget,
} from "@/lib/setup-guide/place-coachmark-tip";

describe("placeCoachmarkTip mobile", () => {
  const viewport = { width: 390, height: 844 };

  it("places a chat bubble above a tall connect card (keeps CTA free)", () => {
    const placement = placeCoachmarkTip({
      target: { top: 320, left: 16, width: 358, height: 280 },
      tipHeight: 200,
      isMobile: true,
      viewport,
    });
    expect(placement.docked).toBe(false);
    expect(placement.side).toBe("above");
    expect(placement.top + 200).toBeLessThanOrEqual(320);
  });

  it("places below when the target sits near the top", () => {
    const placement = placeCoachmarkTip({
      target: { top: 24, left: 16, width: 358, height: 80 },
      tipHeight: 180,
      isMobile: true,
      viewport,
    });
    expect(placement.docked).toBe(false);
    expect(placement.side).toBe("below");
    expect(placement.top).toBeGreaterThan(24 + 80);
  });

  it("docks at bottom only when target is high and gutters are tiny", () => {
    const placement = placeCoachmarkTip({
      target: { top: 40, left: 8, width: 374, height: 760 },
      tipHeight: 200,
      isMobile: true,
      viewport,
    });
    expect(placement.docked).toBe(true);
    expect(placement.side).toBeNull();
    expect(placement.top).toBeGreaterThan(viewport.height * 0.5);
  });
});

describe("placeCoachmarkTipOutsideHost", () => {
  it("places the tip on the side on desktop, flush against the modal", () => {
    const host = { top: 180, left: 200, width: 480, height: 420 };
    const target = { top: 260, left: 220, width: 200, height: 40 };
    const placement = placeCoachmarkTipOutsideHost({
      target,
      host,
      tipHeight: 200,
      isMobile: false,
      viewport: { width: 1280, height: 800 },
    });
    expect(placement.docked).toBe(false);
    expect(placement.side).toBe("right");
    expect(placement.left).toBe(host.left + host.width + 10);
  });

  it("uses the left side when there is no room on the right", () => {
    const host = { top: 180, left: 900, width: 360, height: 420 };
    const target = { top: 260, left: 920, width: 200, height: 40 };
    const placement = placeCoachmarkTipOutsideHost({
      target,
      host,
      tipHeight: 200,
      isMobile: false,
      viewport: { width: 1280, height: 800 },
    });
    expect(placement.side).toBe("left");
    expect(placement.left + placement.width).toBe(host.left - 10);
  });

  it("can flush against the highlighted target instead of the host", () => {
    const host = { top: 100, left: 100, width: 800, height: 500 };
    const target = { top: 200, left: 520, width: 220, height: 40 };
    const placement = placeCoachmarkTipOutsideHost({
      target,
      host,
      tipHeight: 200,
      isMobile: false,
      viewport: { width: 1280, height: 800 },
      flushAgainst: "target",
    });
    expect(placement.side).toBe("right");
    expect(placement.left).toBe(target.left + target.width + 10);
  });

  it("falls above/below on mobile", () => {
    const host = { top: 280, left: 16, width: 358, height: 420 };
    const target = { top: 320, left: 32, width: 200, height: 40 };
    const placement = placeCoachmarkTipOutsideHost({
      target,
      host,
      tipHeight: 200,
      isMobile: true,
      viewport: { width: 390, height: 844 },
    });
    expect(placement.side).toBe("above");
    expect(placement.top).toBeLessThan(host.top);
    expect(placement.top + 200).toBe(host.top - 10);
  });
});

describe("alignSideCoachmarkTip", () => {
  it("centers the caret on the target using real tip height", () => {
    const tip = placeCoachmarkTipOutsideHost({
      target: { top: 260, left: 220, width: 200, height: 40 },
      host: { top: 180, left: 200, width: 480, height: 420 },
      tipHeight: 200,
      isMobile: false,
      viewport: { width: 1280, height: 800 },
    });
    expect(tip.side).toBe("right");
    const aligned = alignSideCoachmarkTip({
      tip,
      tipHeight: 420,
      target: { top: 260, left: 220, width: 200, height: 40 },
      viewportHeight: 800,
    });
    const targetCenter = 260 + 20;
    expect(aligned.top + aligned.caretOffset).toBeCloseTo(targetCenter, 0);
  });
});

describe("scrollDeltaToCenterTarget", () => {
  it("scrolls down when the target sits below the viewport center", () => {
    const delta = scrollDeltaToCenterTarget({
      targetTop: 700,
      targetHeight: 40,
      viewportHeight: 800,
    });
    expect(delta).toBeGreaterThan(0);
  });

  it("scrolls up when the target sits above the viewport center", () => {
    const delta = scrollDeltaToCenterTarget({
      targetTop: 40,
      targetHeight: 40,
      viewportHeight: 800,
    });
    expect(delta).toBeLessThan(0);
  });

  it("returns ~0 when already centered", () => {
    const delta = scrollDeltaToCenterTarget({
      targetTop: 380,
      targetHeight: 40,
      viewportHeight: 800,
    });
    expect(Math.abs(delta)).toBeLessThan(1);
  });
});

describe("mobileScrollDeltaForTipAbove", () => {
  it("scrolls up when there is not enough room above the target", () => {
    const delta = mobileScrollDeltaForTipAbove({
      targetTop: 80,
      tipHeight: 200,
      viewportHeight: 844,
    });
    expect(delta).toBeLessThan(0);
  });

  it("returns 0 when room above is already clear", () => {
    const delta = mobileScrollDeltaForTipAbove({
      targetTop: 360,
      tipHeight: 200,
      viewportHeight: 844,
    });
    expect(delta).toBe(0);
  });
});
