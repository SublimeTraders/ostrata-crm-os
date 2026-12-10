import { describe, expect, it } from "vitest";

import {
  markdownishToTipTap,
  repairMarkdownLeaksInTipTapDoc,
  tipTapJsonToHtml,
  tipTapToMarkdown,
} from "@/lib/blog/render-body";
import type { BlogTipTapDoc } from "@/lib/blog/types";

describe("markdownishToTipTap", () => {
  it("parses headings, rules, lists, and bold", () => {
    const doc = markdownishToTipTap(
      [
        "Intro paragraph.",
        "",
        "---",
        "",
        "#### 1. The Legacy Suites",
        "",
        "* **The Pros:** Deep ecosystem",
        "* **The Cons:** High licensing costs",
      ].join("\n"),
    );

    expect(doc.content?.map((n) => (n as { type: string }).type)).toEqual([
      "paragraph",
      "horizontalRule",
      "heading",
      "bulletList",
    ]);

    const html = tipTapJsonToHtml(doc);
    expect(html).toContain("<hr");
    expect(html).toContain("<h3");
    expect(html).not.toContain("####");
    expect(html).toContain("<strong>The Pros:</strong>");
    expect(html).not.toContain("**The Pros:**");
  });

  it("splits a single-line markdown blob from AI", () => {
    const doc = markdownishToTipTap(
      "Intro --- #### 1. The Legacy Suites * **The Pros:** Deep ecosystem * **The Cons:** Costs",
    );
    const html = tipTapJsonToHtml(doc);
    expect(html).not.toContain("####");
    expect(html).toContain("<strong>The Pros:</strong>");
  });
});

describe("repairMarkdownLeaksInTipTapDoc", () => {
  it("repairs paragraphs that still contain raw markdown markers", () => {
    const leaked: BlogTipTapDoc = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Intro paragraph." }] },
        { type: "paragraph", content: [{ type: "text", text: "---" }] },
        {
          type: "paragraph",
          content: [{ type: "text", text: "#### 1. The Legacy Suites (e.g., Salesforce, HubSpot)" }],
        },
        {
          type: "paragraph",
          content: [{ type: "text", text: "* **The Pros:** Deep ecosystem" }],
        },
        {
          type: "paragraph",
          content: [{ type: "text", text: "* **The Cons:** High licensing costs" }],
        },
      ],
    };

    const html = tipTapJsonToHtml(leaked);
    expect(html).not.toContain("####");
    expect(html).not.toContain("**The Pros:**");
    expect(html).toContain("<strong>The Pros:</strong>");
    expect(html).toContain("<ul>");
  });
});

describe("tipTapToMarkdown", () => {
  it("round-trips structured content for translate", () => {
    const doc = markdownishToTipTap("## Hello\n\n- **Bold** item\n");
    const md = tipTapToMarkdown(doc);
    expect(md).toContain("## Hello");
    expect(md).toContain("- **Bold** item");
    const again = repairMarkdownLeaksInTipTapDoc(markdownishToTipTap(md));
    expect(tipTapJsonToHtml(again)).toContain("<strong>Bold</strong>");
  });
});
