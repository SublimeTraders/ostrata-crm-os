import { execSync } from "node:child_process";
import { resolve } from "node:path";

import { expect, test } from "@playwright/test";

import {
  openOperations,
  requireOperationsFixtures,
  sendPilotMessage,
  skipUnlessOperationsAiE2EReady,
  skipUnlessOperationsLocaleProject,
} from "../helpers/operations";
import { mockRegistryApis } from "../helpers/registry";

const ENRICH_PROMPT =
  "Enrich company E2E Registry Co from the French registry using SIREN 552100554";

test.beforeEach(({}, testInfo) => {
  skipUnlessOperationsAiE2EReady(testInfo);
  skipUnlessOperationsLocaleProject(testInfo, "en");
});

test.describe("Registry enrich via Pilot", () => {
  test.beforeAll(() => {
    execSync("node ./scripts/seed-live-view-e2e-fixtures.mjs", {
      cwd: resolve(__dirname, "../.."),
      stdio: "inherit",
      env: process.env,
    });
  });

  test.setTimeout(180_000);

  test("@ai enriches company from natural language without changing CRM type", async ({ page }) => {
    requireOperationsFixtures();
    await mockRegistryApis(page);
    await openOperations(page, "en");

    const assistant = await sendPilotMessage(page, ENRICH_PROMPT);
    const text = await assistant.innerText();

    expect(text).toMatch(/552100554|SIREN|registry|registre/i);
    expect(text).not.toMatch(/changed.*type|updated type to/i);
  });
});
