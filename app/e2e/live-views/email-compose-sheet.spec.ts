import { test } from "@playwright/test";

import { openLiveView, skipUnlessLiveViewE2EReady } from "../helpers/live-views";
import { expectEmailComposePanel, loadEmailComposeFixtures } from "../helpers/email-compose";

test.describe("live view email compose sheet", () => {
  test.beforeEach(({ }, testInfo) => {
    skipUnlessLiveViewE2EReady(testInfo);
    if (!loadEmailComposeFixtures()?.emailComposeViewId) {
      testInfo.skip(true, "emailComposeViewId fixture missing");
    }
  });

  test("data-compose-email opens bottom sheet in parent", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const fixtures = loadEmailComposeFixtures()!;

    await openLiveView(page, fixtures.emailComposeViewId!);

    const frame = page.frameLocator('iframe[title="Live view"]');
    await frame.locator("[data-compose-email]").click();

    await expectEmailComposePanel(page);
  });
});
