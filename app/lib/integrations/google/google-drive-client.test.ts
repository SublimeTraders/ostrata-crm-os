import { describe, expect, it } from "vitest";

import { formatDriveListUserMessage } from "@/lib/integrations/google/pilot/drive-search";

describe("Drive folder listing UX", () => {
  it("formats folder contents header in French", () => {
    const message = formatDriveListUserMessage(
      {
        type: "drive_list",
        folderId: "abc123",
        folderName: "Factures 2026",
        files: [
          {
            id: "f1",
            name: "invoice.pdf",
            mimeType: "application/pdf",
            modifiedTime: "2026-03-01",
            webViewLink: null,
            excerpt: null,
          },
        ],
      },
      "fr",
    );
    expect(message).toContain("dossier **Factures 2026**");
    expect(message).toContain("invoice.pdf");
  });
});
