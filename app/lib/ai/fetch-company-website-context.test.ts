import { describe, expect, it } from "vitest";

import {
  extractHtmlTitle,
  extractMetaDescription,
  htmlToPlainText,
  normalizeWebsiteUrl,
} from "@/lib/ai/fetch-company-website-context";

describe("normalizeWebsiteUrl", () => {
  it("adds https when scheme is missing", () => {
    expect(normalizeWebsiteUrl("acme.fr")).toBe("https://acme.fr");
    expect(normalizeWebsiteUrl("www.acme.com/about")).toBe("https://www.acme.com/about");
  });

  it("preserves explicit http(s) urls", () => {
    expect(normalizeWebsiteUrl("https://acme.fr")).toBe("https://acme.fr");
  });

  it("returns null for empty values", () => {
    expect(normalizeWebsiteUrl("  ")).toBeNull();
  });
});

describe("htmlToPlainText", () => {
  it("strips tags and collapses whitespace", () => {
    const html = `
      <html>
        <head><title>Acme</title><style>.x{color:red}</style></head>
        <body>
          <h1>Welcome</h1>
          <p>We build <strong>widgets</strong> for teams.</p>
        </body>
      </html>
    `;
    expect(htmlToPlainText(html)).toBe("Acme Welcome We build widgets for teams.");
  });
});

describe("extractHtmlTitle", () => {
  it("reads title tag text", () => {
    expect(extractHtmlTitle("<title>Acme &amp; Co</title>")).toBe("Acme & Co");
  });
});

describe("extractMetaDescription", () => {
  it("reads meta description", () => {
    expect(
      extractMetaDescription('<meta name="description" content="Industrial automation partner">'),
    ).toBe("Industrial automation partner");
  });
});
