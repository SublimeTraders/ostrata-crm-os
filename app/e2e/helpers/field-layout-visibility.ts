import type { Locator, Page } from "@playwright/test";
import { expect } from "@playwright/test";

import type { AppLocale } from "@/i18n/config";
import { APP_PATH_LOCALE_MAP } from "@/lib/i18n/marketing-slugs";

import { ensureFrenchLocale, loadLiveViewFixtures } from "./live-views";

export type FieldLayoutVisibilityFixtures = {
  objectSchemaId: string;
  optionalFieldApiName: string;
  requiredFieldApiName: string;
  recordId: string;
  recordName: string;
};

export function loadFieldLayoutVisibilityFixtures(): FieldLayoutVisibilityFixtures | null {
  const fixtures = loadLiveViewFixtures() as Record<string, string> | null;
  if (!fixtures?.dealsSchemaId || !fixtures?.anotherDealRecordId || !fixtures?.anotherDealRecordName) {
    return null;
  }

  return {
    objectSchemaId: fixtures.dealsSchemaId,
    optionalFieldApiName: process.env.PLAYWRIGHT_LAYOUT_OPTIONAL_FIELD_API?.trim() || "description",
    requiredFieldApiName: process.env.PLAYWRIGHT_LAYOUT_REQUIRED_FIELD_API?.trim() || "name",
    recordId: fixtures.anotherDealRecordId,
    recordName: fixtures.anotherDealRecordName,
  };
}

export function skipUnlessFieldLayoutVisibilityE2EReady(test: {
  skip: (condition?: boolean, description?: string) => void;
}) {
  if (!loadFieldLayoutVisibilityFixtures()) {
    test.skip(
      true,
      "Missing deals fixtures — run node ./scripts/seed-live-view-e2e-fixtures.mjs",
    );
  }
}

export function requireFieldLayoutVisibilityFixtures(): FieldLayoutVisibilityFixtures {
  const fixtures = loadFieldLayoutVisibilityFixtures();
  if (!fixtures) {
    throw new Error(
      "Missing field layout fixtures — run node ./scripts/seed-live-view-e2e-fixtures.mjs",
    );
  }
  return fixtures;
}

export function objectConfigurePath(locale: AppLocale, objectSchemaId: string): string {
  const objectsRoot = APP_PATH_LOCALE_MAP["/dashboard/objects"][locale];
  return `${objectsRoot}/${objectSchemaId}`;
}

export async function openObjectConfigurePage(
  page: Page,
  locale: AppLocale,
  objectSchemaId: string,
) {
  if (locale === "fr") {
    await ensureFrenchLocale(page);
  }
  await page.goto(objectConfigurePath(locale, objectSchemaId), {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("main").waitFor({ state: "visible" });
}

export function layoutVisibilityToggle(page: Page, fieldApiName: string) {
  return page.getByTestId(`field-layout-visibility-${fieldApiName}`);
}

export async function expectLayoutVisibilityShown(
  toggle: Locator,
  shown: boolean,
): Promise<void> {
  await expect(toggle).toHaveAttribute("aria-checked", shown ? "true" : "false");
}

export async function setLayoutVisibilityShown(
  toggle: Locator,
  shown: boolean,
): Promise<void> {
  const current = (await toggle.getAttribute("aria-checked")) === "true";
  if (current !== shown) {
    await toggle.click();
  }
}

export const LAYOUT_SEARCH_MARKER = "E2E-LAYOUT-MARKER-42";

export const LAYOUT_VISIBILITY_LABELS = {
  en: {
    showInLayoutColumn: /show in layout/i,
  },
  fr: {
    showInLayoutColumn: /afficher dans la mise en page/i,
  },
} as const satisfies Record<AppLocale, { showInLayoutColumn: RegExp }>;
