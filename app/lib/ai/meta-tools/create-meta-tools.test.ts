import { describe, expect, it } from "vitest";

import {
  createAskQuestionsTool,
  letterAskQuestionOptions,
} from "@/lib/ai/meta-tools/create-meta-tools";

describe("letterAskQuestionOptions", () => {
  it("prefixes options with A/B/C so the user can tap a letter", () => {
    const lettered = letterAskQuestionOptions([
      {
        header: "Which record?",
        options: [{ label: "Cultiveau (Companies)" }, { label: "Cultiveau (Contacts)" }],
      },
    ]);

    expect(lettered[0]?.options.map((option) => option.label)).toEqual([
      "A. Cultiveau (Companies)",
      "B. Cultiveau (Contacts)",
    ]);
  });

  it("does not double-letter options the model already labeled", () => {
    const lettered = letterAskQuestionOptions([
      {
        options: [{ label: "A. Companies" }, { label: "B) Contacts" }],
      },
    ]);

    expect(lettered[0]?.options.map((option) => option.label)).toEqual([
      "A. Companies",
      "B) Contacts",
    ]);
  });
});

describe("createAskQuestionsTool", () => {
  it("asks the model for French copy when replyLanguage is fr", () => {
    const tool = createAskQuestionsTool({
      organizationId: "org",
      userId: "user",
      schemas: [],
      locale: "fr",
      replyLanguage: "fr",
      mode: "chat",
      canCreate: true,
      canUpdate: true,
      canDelete: true,
    });
    expect(String(tool.description ?? "")).toMatch(/in French/i);
  });
});
