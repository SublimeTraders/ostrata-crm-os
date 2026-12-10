import { describe, expect, it } from "vitest";

import { formatDriveListUserMessage } from "@/lib/integrations/google/pilot/drive-search";
import { makeTestPilotDriveListFile } from "@/lib/test-fixtures/workspace";

describe("formatDriveListUserMessage locale", () => {
  it("formats empty French Drive search results when app locale is fr", () => {
    const message = formatDriveListUserMessage(
      { type: "drive_list", query: "Hashcore facture", files: [] },
      "fr",
    );
    expect(message).toContain("Aucun fichier Drive");
    expect(message).toContain("Configuration → Intégrations");
    expect(message).not.toContain("No Drive files matched");
  });

  it("formats folder listing headers in French when app locale is fr", () => {
    const message = formatDriveListUserMessage(
      {
        type: "drive_list",
        folderId: "folder-1",
        folderName: "Factures 2026",
        files: [
          makeTestPilotDriveListFile({
            id: "f1",
            name: "invoice.pdf",
            mimeType: "application/pdf",
          }),
        ],
      },
      "fr",
    );
    expect(message).toContain("dossier **Factures 2026**");
  });
});
