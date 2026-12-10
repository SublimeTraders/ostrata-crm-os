import { describe, expect, it } from "vitest";

import { sanitizePilotChatText } from "@/lib/ai/sanitize-pilot-chat-text";

describe("sanitizePilotChatText", () => {
  it("rewrites markdown headers to bold labels", () => {
    const text = sanitizePilotChatText(
      "# Tout sur Andrei\n## Contacts / CRM\nAndrei is a contact.",
    );
    expect(text).toBe(
      "**Tout sur Andrei**\n**Contacts / CRM**\nAndrei is a contact.",
    );
    expect(text).not.toContain("#");
  });

  it("drops horizontal rules and flattens pipe tables", () => {
    const text = sanitizePilotChatText(
      [
        "**Drive:**",
        "---",
        "| Name | Date |",
        "| --- | --- |",
        "| Deck.pdf | 2026-03-01 |",
        "",
        "See [Deck.pdf](https://drive.google.com/file/d/1).",
      ].join("\n"),
    );
    expect(text).not.toContain("---");
    expect(text).not.toContain("|");
    expect(text).toContain("Name · Date");
    expect(text).toContain("Deck.pdf · 2026-03-01");
    expect(text).toContain("[Deck.pdf](https://drive.google.com/file/d/1)");
  });

  it("preserves bold, code, and links", () => {
    const text = sanitizePilotChatText(
      "**Andrei** works at `Acme`. Open [profile](/ops/r/1).",
    );
    expect(text).toBe("**Andrei** works at `Acme`. Open [profile](/ops/r/1).");
  });
});
