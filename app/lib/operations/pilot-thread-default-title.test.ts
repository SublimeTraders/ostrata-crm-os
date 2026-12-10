import { describe, expect, it } from "vitest";

import { getDefaultPilotThreadTitle } from "@/lib/operations/pilot-thread-default-title";

describe("getDefaultPilotThreadTitle", () => {
  it("returns localized default titles", () => {
    expect(getDefaultPilotThreadTitle("en")).toBe("New thread");
    expect(getDefaultPilotThreadTitle("fr")).toBe("Nouveau fil");
  });
});
