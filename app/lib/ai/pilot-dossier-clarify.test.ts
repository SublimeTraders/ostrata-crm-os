import { describe, expect, it } from "vitest";

import {
  buildDossierMultiMatchAskQuestions,
  buildDossierNoMatchAskQuestions,
  dossierAskChoosePrompt,
  formatClarifySchemaLabel,
  localizeAskQuestionsCopy,
  resolveAskQuestionsPersonChoice,
} from "@/lib/ai/pilot-dossier-clarify";
import type { PilotRecordListEntry } from "@/lib/operations/types";

function record(
  overrides: Partial<PilotRecordListEntry> & Pick<PilotRecordListEntry, "id" | "name">,
): PilotRecordListEntry {
  return {
    schemaId: "schema-contacts",
    schemaName: "Contacts",
    customData: {},
    updatedAt: null,
    ...overrides,
  };
}

describe("formatClarifySchemaLabel", () => {
  it("keeps English schema names", () => {
    expect(formatClarifySchemaLabel("Companies", "en")).toBe("Companies");
    expect(formatClarifySchemaLabel("Contacts", "en")).toBe("Contacts");
  });

  it("localizes French plural object labels", () => {
    expect(formatClarifySchemaLabel("Companies", "fr")).toBe("Sociétés");
    expect(formatClarifySchemaLabel("Contacts", "fr")).toBe("Contacts");
  });
});

describe("buildDossierMultiMatchAskQuestions", () => {
  it("returns lettered A/B options with French copy and localized types", () => {
    const result = buildDossierMultiMatchAskQuestions({
      locale: "fr",
      anchorName: "cultiveau",
      records: [
        record({
          id: "1",
          name: "Benjamin Foulquier",
          customData: { email: "a@example.com" },
        }),
        record({
          id: "2",
          name: "cultiveau",
          schemaId: "schema-companies",
          schemaName: "Companies",
        }),
      ],
    });

    expect(result.content).toBe(dossierAskChoosePrompt("fr"));
    expect(result.meta?.type).toBe("ask_questions");
    if (result.meta?.type !== "ask_questions") return;
    expect(result.meta.questions[0]?.header).toBe("De quel cultiveau parlez-vous ?");
    expect(result.meta.questions[0]?.question).toMatch(/2 fiches.*cultiveau/);
    expect(result.meta.questions[0]?.question).not.toMatch(/I found|records for|Which one/i);
    expect(result.meta.questions[0]?.options.map((option) => option.label)).toEqual([
      "A. Benjamin Foulquier",
      "B. cultiveau",
    ]);
    expect(result.meta.questions[0]?.options[0]?.description).toMatch(/^Contacts ·/);
    expect(result.meta.questions[0]?.options[1]?.description).toBe("Sociétés");
    expect(result.meta.questions[0]?.options[1]?.description).not.toBe("Companies");
    expect(result.toolCalls?.some((call) => call.name === "ask_questions")).toBe(true);
  });

  it("keeps English copy when locale is en", () => {
    const result = buildDossierMultiMatchAskQuestions({
      locale: "en",
      anchorName: "cultiveau",
      records: [
        record({ id: "1", name: "Benjamin Foulquier" }),
        record({
          id: "2",
          name: "cultiveau",
          schemaName: "Companies",
        }),
      ],
    });
    expect(result.content).toBe(dossierAskChoosePrompt("en"));
    if (result.meta?.type !== "ask_questions") return;
    expect(result.meta.questions[0]?.header).toBe("Which cultiveau?");
    expect(result.meta.questions[0]?.question).toMatch(/2 records/);
    expect(result.meta.questions[0]?.options[1]?.description).toBe("Companies");
  });
});

describe("localizeAskQuestionsCopy", () => {
  it("rewrites English dossier clarify the agent may invent into French", () => {
    const [localized] = localizeAskQuestionsCopy(
      [
        {
          header: "Which cultiveau?",
          question: 'I found 2 records for "cultiveau". Which one do you mean?',
          options: [
            { label: "A. Benjamin Foulquier", description: "Contacts · a@example.com" },
            { label: "B. cultiveau", description: "Companies" },
          ],
        },
      ],
      "fr",
    );
    expect(localized?.header).toBe("De quel cultiveau parlez-vous ?");
    expect(localized?.question).toMatch(/2 fiches.*cultiveau/);
    expect(localized?.options[1]?.description).toBe("Sociétés");
  });
});

describe("buildDossierNoMatchAskQuestions", () => {
  it("offers spelling / object / create choices", () => {
    const result = buildDossierNoMatchAskQuestions({
      locale: "en",
      anchorName: "andrei",
    });
    expect(result.meta?.type).toBe("ask_questions");
    if (result.meta?.type !== "ask_questions") return;
    expect(result.meta.questions[0]?.options.length).toBeGreaterThanOrEqual(3);
    expect(result.meta.questions[0]?.options[0]?.label).toMatch(/^A\./);
  });

  it("uses French object labels in zero-match options", () => {
    const result = buildDossierNoMatchAskQuestions({
      locale: "fr",
      anchorName: "andrei",
    });
    if (result.meta?.type !== "ask_questions") return;
    expect(result.content).toBe(dossierAskChoosePrompt("fr"));
    expect(result.meta.questions[0]?.options[2]?.label).toMatch(/Sociétés/);
  });
});

describe("resolveAskQuestionsPersonChoice", () => {
  const meta = buildDossierMultiMatchAskQuestions({
    locale: "fr",
    anchorName: "andrei",
    records: [
      record({
        id: "1",
        name: "Andrei Stanciulescu",
        customData: { email: "a@example.com" },
      }),
      record({ id: "2", name: "Andrei Popescu" }),
    ],
  }).meta;

  it("resolves a header reply from the tap UI", () => {
    if (meta?.type !== "ask_questions") throw new Error("expected ask_questions");
    const chosen = resolveAskQuestionsPersonChoice({
      userText: "De quel andrei parlez-vous ?: A. Andrei Stanciulescu",
      meta,
    });
    expect(chosen?.title).toBe("Andrei Stanciulescu");
  });

  it("resolves a lone letter tap", () => {
    if (meta?.type !== "ask_questions") throw new Error("expected ask_questions");
    expect(
      resolveAskQuestionsPersonChoice({ userText: "B", meta })?.title,
    ).toBe("Andrei Popescu");
  });

  it("resolves a lettered label without English header prefix", () => {
    if (meta?.type !== "ask_questions") throw new Error("expected ask_questions");
    expect(
      resolveAskQuestionsPersonChoice({
        userText: "B. Andrei Popescu",
        meta,
      })?.title,
    ).toBe("Andrei Popescu");
  });
});
