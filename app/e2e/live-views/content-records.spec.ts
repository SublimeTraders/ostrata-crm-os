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

test.describe("live view record content", () => {
  test("renders seeded records in list widget", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openLiveView(page, fixtures.recordListViewId);

    const frame = liveViewFrame(page);
    await expect(frame.locator("[data-record-list], .ostrata-table, .ostrata-record-list")).toBeVisible({
      timeout: 20_000,
    });
    await expect(frame.getByText(fixtures.recordName, { exact: false })).toBeVisible({
      timeout: 20_000,
    });
  });

  test("row click opens editor sidebar", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openLiveView(page, fixtures.recordListViewId);

    const frame = liveViewFrame(page);
    await frame.getByText(fixtures.recordName, { exact: false }).first().click();

    const sidebar = frame.locator(".ostrata-record-sidebar");
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole("button", { name: /save|enregistrer/i })).toBeVisible();
  });
});
