import { expect, test } from "@playwright/test";

import {
  liveViewFrame,
  openLiveView,
  requireLiveViewFixtures,
  skipUnlessLiveViewE2EReady,
} from "../helpers/live-views";

test.beforeEach(({}, testInfo) => {
  skipUnlessLiveViewE2EReady(testInfo);
});

test.describe("live view sidebar viewport scroll", () => {
  test("keeps sidebar aligned after parent scroll", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openLiveView(page, fixtures.sidebarScrollViewId);

    const scrollHost = page.locator("[data-live-view-scroll]");
    await scrollHost.evaluate((el) => {
      el.scrollTop = Math.floor(el.scrollHeight * 0.45);
    });

    const frame = liveViewFrame(page);
    await frame.getByRole("button", { name: /edit record/i }).click();

    const sidebar = frame.locator(".ostrata-record-sidebar");
    await expect(sidebar).toBeVisible();

    const overlay = frame.locator(".ostrata-record-panel-overlay--open");
    await expect(overlay).toBeVisible();

    const box = await sidebar.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      expect(box.y).toBeGreaterThanOrEqual(-4);
      expect(box.height).toBeGreaterThan(200);
    }
  });

  test("content scrolls inside the live view iframe", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openLiveView(page, fixtures.sidebarScrollViewId);

    const frame = liveViewFrame(page);
    const scrolled = await frame.locator("html").evaluate((root) => {
      const before = root.scrollTop;
      root.scrollTop = before + 400;
      return root.scrollTop > before;
    });
    expect(scrolled).toBe(true);
  });
});
