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

test.describe("live view sidebar edit/create", () => {
  test("shows scrollable sidebar with footer actions", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openLiveView(page, fixtures.sidebarScrollViewId);

    const frame = liveViewFrame(page);
    await frame.getByRole("button", { name: /edit record/i }).click();

    const sidebar = frame.locator(".ostrata-record-sidebar");
    await expect(sidebar).toBeVisible();
    await expect(sidebar.locator(".ostrata-record-sidebar__footer .ostrata-btn")).toHaveCount(2);
    await expect(sidebar.getByRole("button", { name: /cancel/i })).toBeVisible();
    await expect(sidebar.getByRole("button", { name: /save/i })).toBeVisible();

    const body = sidebar.locator(".ostrata-record-sidebar__body");
    await expect(body).toBeVisible();
    const overflowY = await body.evaluate((el) => getComputedStyle(el).overflowY);
    expect(["auto", "scroll"]).toContain(overflowY);
  });

  test("create flow opens sidebar with create action", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openLiveView(page, fixtures.sidebarScrollViewId);

    const frame = liveViewFrame(page);
    await frame.getByRole("button", { name: /create record/i }).click();

    const sidebar = frame.locator(".ostrata-record-sidebar");
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole("button", { name: /cancel/i })).toBeVisible();
    await expect(sidebar.getByRole("button", { name: /create/i })).toBeVisible();
  });
});
