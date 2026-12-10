import { expect, test } from "@playwright/test";

import { skipUnlessAuth } from "../helpers/page-load";

const GONE_EN =
  "Models are assigned by OSTRATA (Platform Admin → Organizations). Contact support if you need a change.";
const GONE_FR =
  "Les modèles sont attribués par OSTRATA (Admin plateforme → Organisations). Contactez le support pour un changement.";

test.describe("Pilot console overview copy", () => {
  test.beforeEach(({}, testInfo) => {
    skipUnlessAuth(testInfo);
  });

  test("drops platform-owned sentence and keeps remaining overview copy", async ({ page }, testInfo) => {
    const isFr = testInfo.project.name === "fr";
    const path = isFr ? "/tableau-de-bord/ia-et-agents" : "/dashboard/ai-and-agents";

    await page.goto(path, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("main")).toBeVisible({ timeout: 30_000 });
    await expect(page).not.toHaveURL(/\/login|\/connexion/);

    const body = await page.locator("main").innerText();
    expect(body).not.toMatch(/MISSING_MESSAGE/i);
    expect(body).not.toContain(GONE_EN);
    expect(body).not.toContain(GONE_FR);

    await expect(
      page.getByRole("tab", { name: isFr ? "Vue d'ensemble" : "Overview" }),
    ).toHaveAttribute("aria-selected", "true");

    await expect(
      page.getByRole("heading", { name: isFr ? "Pilot (IA Opérations)" : "Pilot (Operations AI)" }),
    ).toBeVisible();

    await expect(
      page.getByText(
        isFr ? "Le prompt système de Pilot est assemblé" : "Pilot's system prompt is assembled",
      ),
    ).toBeVisible();

    await expect(page.getByText(isFr ? "Modèle Pilot (chat)" : "Pilot chat model")).toBeVisible();
    await expect(page.getByText(isFr ? "Routeur NL" : "NL router")).toBeVisible();
    await expect(page.getByText(isFr ? "Modèle vues dynamiques" : "Live view model")).toBeVisible();
    await expect(page.getByText(isFr ? /^Compétences$/ : /^Skills$/).first()).toBeVisible();
    await expect(page.getByText(isFr ? /^Outils$/ : /^Tools$/).first()).toBeVisible();

    await expect(page.getByRole("link", { name: isFr ? "Personnel → IA" : "Personal → AI" })).toBeVisible();
    await expect(page.getByRole("link", { name: isFr ? "Personnel → MCP" : "Personal → MCP" })).toBeVisible();

    const adjacent = isFr
      ? [
          { tab: "Instructions", heading: "Instructions workspace" },
          { tab: "Compétences", heading: "Catalogue de compétences" },
          { tab: "Outils", heading: "Catalogue d'outils" },
          { tab: "Utilisation", heading: "Utilisation" },
          { tab: "Lots", heading: /Lots|Batch/i },
        ]
      : [
          { tab: "Instructions", heading: "Workspace instructions" },
          { tab: "Skills", heading: "Skill catalog" },
          { tab: "Tools", heading: "Tool catalog" },
          { tab: "Usage", heading: "Usage" },
          { tab: "Batch", heading: /Batch/i },
        ];

    for (const item of adjacent) {
      await page.getByRole("tab", { name: item.tab, exact: true }).click();
      await expect(page.getByRole("tab", { name: item.tab, exact: true })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(page.getByRole("heading", { name: item.heading }).first()).toBeVisible();
      const tabBody = await page.locator("main").innerText();
      expect(tabBody, `${item.tab} should not miss i18n keys`).not.toMatch(/MISSING_MESSAGE/i);
    }
  });
});
