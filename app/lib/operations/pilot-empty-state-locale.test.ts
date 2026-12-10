import { describe, expect, it } from "vitest";

import { getOperationsHelpExamples } from "@/lib/help/examples";
import { getPilotEmptyStateCopy } from "@/lib/operations/pilot-empty-state-locale";
import { getPilotLoadingTips } from "@/lib/operations/pilot-loading-tips";
import { getSlashCommands } from "@/lib/operations/slash-commands";

describe("operations examples", () => {
  it("keeps French empty-state slash args in French", () => {
    const texts = getPilotEmptyStateCopy("fr").suggestions.map((item) => item.text);
    expect(texts.some((text) => /\bas a contact\b/i.test(text))).toBe(false);
    expect(texts.some((text) => /\bemail:/i.test(text))).toBe(false);
    expect(texts.some((text) => /\bname:/i.test(text))).toBe(false);
    expect(texts).toContain("/create Annie Moreau comme contact");
    expect(texts).toContain(
      "/create contact prénom: Sarah nom: Chen courriel: sarah@acme.com",
    );
  });

  it("does not advertise /view as a slash command", () => {
    for (const locale of ["en", "fr"] as const) {
      expect(getSlashCommands(locale).some((cmd) => cmd.name === "view")).toBe(false);
      expect(
        getPilotEmptyStateCopy(locale).suggestions.some((item) =>
          item.text.trimStart().startsWith("/view"),
        ),
      ).toBe(false);
      expect(
        getOperationsHelpExamples(locale).some((line) => line.trimStart().startsWith("/view")),
      ).toBe(false);
      expect(getPilotLoadingTips(locale).some((tip) => /`\/view/.test(tip))).toBe(false);
    }
  });
});
