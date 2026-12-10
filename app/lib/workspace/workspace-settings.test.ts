import { describe, expect, it } from "vitest";

import { defaultLocale } from "@/i18n/config";
import {
  FALLBACK_WORKSPACE_LOCALE,
  isValidWorkspaceLocale,
  normalizeWorkspaceLocale,
} from "@/lib/workspace/workspace-settings";

describe("workspace locale helpers", () => {
  it("accepts en and fr only", () => {
    expect(isValidWorkspaceLocale("en")).toBe(true);
    expect(isValidWorkspaceLocale("fr")).toBe(true);
    expect(isValidWorkspaceLocale("de")).toBe(false);
    expect(isValidWorkspaceLocale("EN")).toBe(false);
    expect(isValidWorkspaceLocale(null)).toBe(false);
  });

  it("falls back to the app default locale", () => {
    expect(FALLBACK_WORKSPACE_LOCALE).toBe(defaultLocale);
    expect(normalizeWorkspaceLocale("fr")).toBe("fr");
    expect(normalizeWorkspaceLocale("en")).toBe("en");
    expect(normalizeWorkspaceLocale("es")).toBe(defaultLocale);
    expect(normalizeWorkspaceLocale(undefined)).toBe(defaultLocale);
  });
});
