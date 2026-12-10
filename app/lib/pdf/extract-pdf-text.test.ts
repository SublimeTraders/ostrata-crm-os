import { describe, expect, it } from "vitest";

import { extractPdfText } from "./extract-pdf-text";

const MINIMAL_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/MediaBox[0 0 3 3]/Parent 2 0 R>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF",
);

describe("extractPdfText", () => {
  it("extracts text from a minimal PDF without DOMMatrix errors", async () => {
    const text = await extractPdfText(new Uint8Array(MINIMAL_PDF));
    expect(text).toContain("1 of 1");
  });
});
