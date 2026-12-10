import { describe, expect, it } from "vitest";

import { ensureJsonModeInPrompt } from "@/lib/ai/json-mode-prompt";

describe("ensureJsonModeInPrompt", () => {
  it("appends json instruction when missing", () => {
    const out = ensureJsonModeInPrompt("Extract contact_name and instructions.");
    expect(out).toMatch(/\bjson\b/i);
    expect(out).toContain("Extract contact_name");
  });

  it("does not duplicate when json already present", () => {
    const input = "Return a JSON object with contact_name.";
    expect(ensureJsonModeInPrompt(input)).toBe(input);
  });
});
