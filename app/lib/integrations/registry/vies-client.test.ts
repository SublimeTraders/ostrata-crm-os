import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockFetch = vi.fn();

vi.mock("undici", () => ({
  fetch: (...args: unknown[]) => mockFetch(...args),
}));

import {
  computeFrVatKeyFromSiren,
  deriveFrVatFromSiren,
  normalizeSiren,
  validateVatNumber,
} from "./vies-client";

describe("vies client", () => {
  beforeEach(() => {
    mockFetch.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("normalizes SIREN digits", () => {
    expect(normalizeSiren("443 061 841")).toBe("443061841");
    expect(normalizeSiren("12345")).toBeNull();
  });

  it("derives FR VAT number from SIREN", () => {
    expect(computeFrVatKeyFromSiren("443061841")).toBe("64");
    expect(deriveFrVatFromSiren("443061841")).toBe("FR64443061841");
  });

  it("returns null for invalid VAT input without calling fetch", async () => {
    await expect(validateVatNumber("not-a-vat", { skipRateLimit: true })).resolves.toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("validates VAT via VIES without throwing on network failure", async () => {
    mockFetch.mockRejectedValue(new Error("network down"));

    await expect(
      validateVatNumber("FR64443061841", { skipRateLimit: true }),
    ).resolves.toBeNull();
  });

  it("parses a successful VIES response", async () => {
    mockFetch.mockResolvedValue({
      ok: true,
      json: async () => ({
        countryCode: "FR",
        vatNumber: "64443061841",
        valid: true,
        requestDate: "2026-06-30",
        name: "GOOGLE FRANCE",
        address: "PARIS",
      }),
    });

    await expect(
      validateVatNumber("FR64443061841", { skipRateLimit: true }),
    ).resolves.toEqual({
      valid: true,
      countryCode: "FR",
      vatNumber: "64443061841",
      name: "GOOGLE FRANCE",
      address: "PARIS",
      requestDate: "2026-06-30",
    });
  });
});
