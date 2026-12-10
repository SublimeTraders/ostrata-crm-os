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

test.describe("live view french locale", () => {
  test("shows french html labels on fr route", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openLiveView(page, fixtures.frenchLabelsViewId);

    const frame = liveViewFrame(page);
    await expect(frame.getByRole("heading", { name: /tableau de bord des affaires/i })).toBeVisible();
    await expect(frame.getByText(/bienvenue dans votre vue en français/i)).toBeVisible();
    await expect(frame.getByRole("button", { name: /créer un enregistrement/i })).toBeVisible();
  });

  test("runtime sidebar chrome is french on fr route", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openLiveView(page, fixtures.frenchLabelsViewId);

    const frame = liveViewFrame(page);
    await frame.getByRole("button", { name: /modifier l'enregistrement/i }).click();

    const sidebar = frame.locator(".ostrata-record-sidebar");
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole("button", { name: /annuler|cancel/i })).toBeVisible();
    await expect(sidebar.getByRole("button", { name: /enregistrer|save/i })).toBeVisible();
  });
});
