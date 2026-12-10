import { describe, expect, it } from "vitest";

import {
  formAcceptedTerms,
  TERMS_ACCEPTANCE_VERSION,
  termsAcceptanceMetadata,
} from "@/lib/legal/terms-acceptance";

describe("formAcceptedTerms", () => {
  it("accepts common truthy checkbox values", () => {
    for (const value of ["on", "1", "true", "yes", "ON"]) {
      const formData = new FormData();
      formData.set("acceptTerms", value);
      expect(formAcceptedTerms(formData)).toBe(true);
    }
  });

  it("rejects missing or empty acceptance", () => {
    expect(formAcceptedTerms(new FormData())).toBe(false);
    const formData = new FormData();
    formData.set("acceptTerms", "");
    expect(formAcceptedTerms(formData)).toBe(false);
  });
});

describe("termsAcceptanceMetadata", () => {
  it("stamps version and ISO timestamp", () => {
    const at = new Date("2026-08-10T12:00:00.000Z");
    expect(termsAcceptanceMetadata(at)).toEqual({
      terms_accepted_at: "2026-08-10T12:00:00.000Z",
      terms_accepted_version: TERMS_ACCEPTANCE_VERSION,
    });
  });
});
