import { expect, test } from "@playwright/test";

test.describe("first-login setup guide", () => {
  test("shows nav chip and can open checklist modal", async ({ page }) => {
    await page.goto("/dashboard/operations");
    await page.waitForURL(/\/dashboard/, { timeout: 60_000 });

    const chip = page.getByRole("button", { name: /Open setup guide|Ouvrir le guide/i });
    await expect(chip).toBeVisible({ timeout: 30_000 });

    // Clear intro_seen so modal can open via chip (existing users already saw intro).
    await chip.click();

    const dialog = page.getByRole("dialog").filter({
      has: page.getByRole("heading", {
        name: /Set up your workspace|Set up your account|Configurez votre espace|Configurez votre compte/i,
      }),
    });
    await expect(dialog).toBeVisible({ timeout: 15_000 });

    await expect(
      dialog.getByRole("button", { name: /Start|Commencer|Review|Revoir/i }),
    ).toBeVisible();

    // Later dismisses without starting tour.
    await dialog.getByRole("button", { name: /Later|Plus tard/i }).click();
    await expect(dialog).toBeHidden({ timeout: 10_000 });

    // Chip still present for reopen.
    await expect(chip).toBeVisible();
    await chip.click();
    await expect(dialog).toBeVisible({ timeout: 10_000 });
  });

  test("start teleports to first incomplete admin or member step", async ({ page }) => {
    await page.goto("/dashboard/operations");
    await page.waitForURL(/\/dashboard/, { timeout: 60_000 });

    const chip = page.getByRole("button", { name: /Open setup guide|Ouvrir le guide/i });
    await chip.click();

    const dialog = page.getByRole("dialog").filter({
      has: page.getByRole("heading", {
        name: /Set up your workspace|Set up your account|Configurez votre espace|Configurez votre compte/i,
      }),
    });
    await expect(dialog).toBeVisible();

    await dialog.getByRole("button", { name: /Start|Commencer|Review|Revoir/i }).click();

    // Either coachmark tip or still on a setup/personal page with guide target.
    await page.waitForURL(
      /\/(dashboard|tableau-de-bord)\/(settings|parametres|integrations|objects|objets|fields|champs|permissions|ai-and-agents|ia-et-agents|personal|personnel)/,
      { timeout: 30_000 },
    );

    const coachmark = page.getByRole("dialog").filter({
      has: page.getByText(/Setup tip|Conseil/i),
    });
    await expect(coachmark.or(page.locator("[data-setup-guide]").first())).toBeVisible({
      timeout: 20_000,
    });
  });
});
