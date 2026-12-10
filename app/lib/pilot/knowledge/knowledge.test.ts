import { describe, expect, it } from "vitest";

import { chunkText, hashContent } from "@/lib/pilot/knowledge/chunk-text";
import { isReadableTextExcerpt } from "@/lib/integrations/google/drive-text-utils";
import { formatWorkspaceContextForPrompt } from "@/lib/pilot/workspace-context/format-context-prompt";
import type { WorkspaceContextBundle } from "@/lib/pilot/workspace-context/types";
import { isExplicitDriveBrowseCommand } from "@/lib/pilot/workspace-context/should-retrieve";

describe("chunkText", () => {
  it("returns single chunk for short text", () => {
    expect(chunkText("hello world")).toEqual(["hello world"]);
  });

  it("splits long text into multiple chunks", () => {
    const text = "word ".repeat(400).trim();
    const chunks = chunkText(text, { chunkSize: 100, overlap: 10 });
    expect(chunks.length).toBeGreaterThan(1);
  });
});

describe("hashContent", () => {
  it("is stable for same input", () => {
    expect(hashContent("abc")).toBe(hashContent("abc"));
    expect(hashContent("abc")).not.toBe(hashContent("abd"));
  });
});

describe("isReadableTextExcerpt", () => {
  it("rejects PDF binary headers", () => {
    expect(isReadableTextExcerpt("%PDF-1.7 obj stream")).toBe(false);
  });

  it("accepts normal prose", () => {
    expect(isReadableTextExcerpt("SARL capital social 1000 EUR")).toBe(true);
  });
});

describe("formatWorkspaceContextForPrompt", () => {
  it("hides empty sources and blocks PDF garbage", () => {
    const bundle: WorkspaceContextBundle = {
      entities: { namedPhrases: ["Compta"], searchPhrases: ["Compta"], emailTokens: [], includeGmail: false },
      searchQuery: "Compta",
      drive: {
        files: [
          {
            id: "f1",
            name: "statuts.pdf",
            mimeType: "application/pdf",
            modifiedTime: "2026-03-10",
            webViewLink: "https://drive.google.com/file/1",
            excerpt: "%PDF-1.7 binary",
          },
        ],
        ragChunks: [],
      },
      retrievalMs: 12,
    };

    const prompt = formatWorkspaceContextForPrompt(bundle);
    expect(prompt).toContain("### Drive");
    expect(prompt).toContain("statuts.pdf");
    expect(prompt).not.toContain("%PDF-1.7");
    expect(prompt).toContain("read_google_drive_file");
    expect(prompt).not.toContain("### CRM");
    expect(prompt).not.toContain("### Gmail");
  });
});

describe("isExplicitDriveBrowseCommand", () => {
  it("detects generic drive browse", () => {
    expect(isExplicitDriveBrowseCommand("read my google drive")).toBe(true);
    expect(isExplicitDriveBrowseCommand("summarize Compta folder in drive")).toBe(false);
  });
});
