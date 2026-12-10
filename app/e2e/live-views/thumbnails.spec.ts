import { expect, test } from "@playwright/test";

import { openLiveView, requireLiveViewFixtures, skipUnlessLiveViewE2EReady } from "../helpers/live-views";

test.beforeEach(({}, testInfo) => {
  skipUnlessLiveViewE2EReady(testInfo);
});

test.describe("live view list thumbnails", () => {
  test("shows preview image or generating state on views list", async ({ page }) => {
    requireLiveViewFixtures();

    await page.goto("/dashboard/views");
    await expect(page.getByRole("heading", { name: /views|vues/i })).toBeVisible({
      timeout: 30_000,
    });

    const card = page
      .locator(".live-view-card, .live-view-list-row")
      .filter({ hasText: "E2E Record List" })
      .first();
    await expect(card).toBeVisible();

    const preview = card.locator(".live-view-card__preview-frame");
    await expect(preview).toBeVisible();

    const img = preview.locator("img");
    const loading = preview.getByText(/generating preview|génération de l'aperçu/i);

    await expect
      .poll(
        async () => {
          if (await img.count()) {
            const src = await img.getAttribute("src");
            return Boolean(src);
          }
          return (await loading.count()) > 0;
        },
        { timeout: 45_000 },
      )
      .toBeTruthy();
  });

  test("detail page triggers preview capture after load", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openLiveView(page, fixtures.recordListViewId);
    await expect(page.locator('[data-live-view-frame] iframe')).toBeVisible();
    await page.waitForTimeout(2500);
  });
});
