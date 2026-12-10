import { execSync } from "node:child_process";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import {
  liveViewFrame,
  openFrenchLiveView,
  openModifyChatPanel,
  requireLiveViewFixtures,
  sendFrenchChatPrompt,
  skipUnlessLiveViewAiE2EReady,
} from "../helpers/live-views";

/** Natural-language prompts a French-speaking user might send in Modify chat. */
const FRENCH_NL_PROMPTS = {
  createHeader:
    "Ajoute un en-tête avec le titre « Statistiques des contacts » et un paragraphe « Vue synthétique de l'activité » juste en dessous.",
  editStyle:
    "Mets le titre principal en gras et augmente sa taille de police pour qu'il soit bien visible.",
  addCreateButton:
    "Ajoute un bouton « Créer un contact » avec data-create-record pour le schéma Contacts.",
  addRecordList:
    "Ajoute un tableau qui liste tous les contacts avec leurs noms, en utilisant le widget de liste d'enregistrements.",
  changeBackground:
    "Change la couleur de fond de la page en gris très clair (#f5f5f5).",
} as const;

test.beforeEach(({}, testInfo) => {
  skipUnlessLiveViewAiE2EReady(testInfo);
});

test.describe.configure({ mode: "serial" });

test.describe("live view french natural language prompts", () => {
  test.beforeAll(() => {
    execSync("node ./scripts/seed-live-view-e2e-fixtures.mjs", {
      cwd: resolve(__dirname, "../.."),
      stdio: "inherit",
      env: process.env,
    });
  });

  test.setTimeout(180_000);

  test("creates header content from a French prompt", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openFrenchLiveView(page, fixtures.frenchChatViewId);
    await openModifyChatPanel(page);

    await sendFrenchChatPrompt(page, FRENCH_NL_PROMPTS.createHeader);

    const frame = liveViewFrame(page);
    await expect(frame.getByRole("heading", { name: /statistiques des contacts/i })).toBeVisible({
      timeout: 30_000,
    });
    await expect(frame.getByText(/vue synthétique/i)).toBeVisible({ timeout: 15_000 });
  });

  test("edits title styling from a French prompt", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openFrenchLiveView(page, fixtures.frenchChatViewId);
    await openModifyChatPanel(page);

    await sendFrenchChatPrompt(page, FRENCH_NL_PROMPTS.editStyle);

    const frame = liveViewFrame(page);
    const heading = frame.getByRole("heading", { name: /statistiques des contacts/i }).first();
    await expect(heading).toBeVisible({ timeout: 30_000 });

    const fontWeight = await heading.evaluate((el) => getComputedStyle(el).fontWeight);
    const fontSize = await heading.evaluate((el) => parseFloat(getComputedStyle(el).fontSize));
    expect(Number(fontWeight)).toBeGreaterThanOrEqual(600);
    expect(fontSize).toBeGreaterThanOrEqual(20);
  });

  test("adds a French create-record button from a prompt", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openFrenchLiveView(page, fixtures.frenchChatViewId);
    await openModifyChatPanel(page);

    await sendFrenchChatPrompt(page, FRENCH_NL_PROMPTS.addCreateButton);

    const frame = liveViewFrame(page);
    const createButton = frame.locator("[data-create-record]").filter({
      hasText: /créer un contact/i,
    });
    await expect(createButton.first()).toBeVisible({ timeout: 30_000 });
    await expect(createButton.first()).toHaveAttribute("data-schema-id", fixtures.schemaId);

    await createButton.first().click();
    const sidebar = frame.locator(".ostrata-record-sidebar");
    await expect(sidebar).toBeVisible();
    await expect(sidebar.getByRole("button", { name: /créer|create/i })).toBeVisible();
  });

  test("adds a record list widget from a French prompt", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openFrenchLiveView(page, fixtures.frenchChatViewId);
    await openModifyChatPanel(page);

    await sendFrenchChatPrompt(page, FRENCH_NL_PROMPTS.addRecordList);

    const frame = liveViewFrame(page);
    await expect(
      frame.locator("[data-record-list], .ostrata-table, .ostrata-record-list"),
    ).toBeVisible({ timeout: 30_000 });
    await expect(frame.getByText(fixtures.recordName, { exact: false })).toBeVisible({
      timeout: 30_000,
    });
  });

  test("changes page background color from a French prompt", async ({ page }) => {
    const fixtures = requireLiveViewFixtures();
    await openFrenchLiveView(page, fixtures.frenchChatViewId);
    await openModifyChatPanel(page);

    await sendFrenchChatPrompt(page, FRENCH_NL_PROMPTS.changeBackground);

    const frame = liveViewFrame(page);
    const bodyBg = await frame.locator("body").evaluate((el) => {
      const style = getComputedStyle(el);
      return style.backgroundColor;
    });
    const rgbMatch = bodyBg.match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/i);
    if (rgbMatch) {
      const [, r, g, b] = rgbMatch.map(Number);
      expect(r).toBeGreaterThanOrEqual(240);
      expect(g).toBeGreaterThanOrEqual(240);
      expect(b).toBeGreaterThanOrEqual(240);
    } else {
      expect(bodyBg.toLowerCase()).toMatch(/#f[0-9a-f]{5}|whitesmoke|lightgray/i);
    }
  });
});
