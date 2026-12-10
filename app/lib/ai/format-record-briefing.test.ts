import { describe, expect, it } from "vitest";

import {
  formatRecordAiContextForBriefing,
  pickBriefingAnchorRecords,
} from "@/lib/ai/format-record-briefing";

describe("pickBriefingAnchorRecords", () => {
  const records = [
    { id: "1", name: "Acme Corp" },
    { id: "2", name: "Sarah Chen email: sarah@acme.com" },
    { id: "3", name: "Sarah Chen Deal" },
  ];

  it("prefers name matches for the anchor", () => {
    const picked = pickBriefingAnchorRecords(records, "Sarah Chen");
    expect(picked.map((row) => row.id)).toEqual(["2", "3"]);
  });

  it("falls back to first records when the name is absent", () => {
    const picked = pickBriefingAnchorRecords(records, "Nobody", 1);
    expect(picked.map((row) => row.id)).toEqual(["1"]);
  });
});

describe("formatRecordAiContextForBriefing", () => {
  it("labels empty notes/attachments/Drive/Gmail instead of omitting them", () => {
    const text = formatRecordAiContextForBriefing({
      schemaName: "Contacts",
      recordName: "Sarah Chen",
      crmPrompt: "email=sarah@acme.com",
      notesPrompt: "",
      noteCount: 0,
      attachmentsPrompt: "",
      attachmentCount: 0,
      drivePrompt: "",
      gmailSharedPrompt: "",
      gmailActorPrompt: "",
    });
    expect(text).toContain("**Notes (0):**");
    expect(text).not.toContain("## ");
    expect(text).toContain("(no notes on this record)");
    expect(text).toContain("(no attachments on this record)");
    expect(text).toContain("(no Drive files matched");
    expect(text).toContain("(no Gmail messages matched");
  });

  it("uses French section labels when locale is fr", () => {
    const text = formatRecordAiContextForBriefing(
      {
        schemaName: "Contacts",
        recordName: "ASPTT",
        crmPrompt: "type=association",
        notesPrompt: "",
        noteCount: 0,
        attachmentsPrompt: "",
        attachmentCount: 0,
        drivePrompt: "",
        gmailSharedPrompt: "",
        gmailActorPrompt: "",
      },
      "fr",
    );
    expect(text).toContain("**Enregistrement (Contacts : ASPTT) :**");
    expect(text).toContain("**Notes (0) :**");
    expect(text).toContain("(aucune note sur cet enregistrement)");
    expect(text).not.toContain("**Record");
  });

  it("includes note bodies when present", () => {
    const text = formatRecordAiContextForBriefing({
      schemaName: "Contacts",
      recordName: "Sarah Chen",
      crmPrompt: "email=sarah@acme.com",
      notesPrompt: "- 10 seats onboarding",
      noteCount: 1,
      attachmentsPrompt: "- proposal.pdf",
      attachmentCount: 1,
      drivePrompt: "- [deck.pptx](https://drive.google.com/file/d/1)",
      gmailSharedPrompt: "- Re: intro",
      gmailActorPrompt: "",
    });
    expect(text).toContain("**Record (Contacts: Sarah Chen):**");
    expect(text).toContain("10 seats onboarding");
    expect(text).toContain("proposal.pdf");
    expect(text).toContain("deck.pptx");
    expect(text).toContain("Re: intro");
    expect(text).not.toMatch(/^#/m);
  });
});
