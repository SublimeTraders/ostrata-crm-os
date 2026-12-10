import { describe, expect, it } from "vitest";

import {
  filterRichTextSlashCommands,
  parseRichTextBlocks,
  serializeRichTextBlocks,
} from "@/lib/dashboards/rich-text-blocks";

describe("rich-text-blocks", () => {
  it("round-trips structured blocks", () => {
    const raw = serializeRichTextBlocks([
      { id: "1", type: "heading1", text: "Hello" },
      { id: "2", type: "info", text: "Note" },
    ]);
    const parsed = parseRichTextBlocks(raw);
    expect(parsed).toHaveLength(2);
    expect(parsed[0]?.type).toBe("heading1");
    expect(parsed[0]?.text).toBe("Hello");
    expect(parsed[1]?.type).toBe("info");
  });

  it("migrates legacy plain text", () => {
    const parsed = parseRichTextBlocks("line one\nline two");
    expect(parsed).toHaveLength(2);
    expect(parsed.every((block) => block.type === "paragraph")).toBe(true);
  });

  it("filters slash commands by query", () => {
    expect(filterRichTextSlashCommands("h1").map((c) => c.type)).toContain(
      "heading1",
    );
    expect(filterRichTextSlashCommands("info").map((c) => c.type)).toEqual([
      "info",
    ]);
  });
});
