import { describe, expect, it } from "vitest";

import {
  extractObjectHintFromCountQuestion,
  isListAllOrCountIntent,
  isTotalAllRecordsCountIntent,
  stripCountQuestionPhrasing,
} from "@/lib/operations/pilot-count-intent";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

const schemas: CustomObjectSchemaListItem[] = [
  {
    id: "companies",
    name: "Companies",
    apiName: "companies",
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
    isDefault: false,
    attachmentsEnabled: false,
    fields: [],
  },
  {
    id: "testobj",
    name: "testobj",
    apiName: "testobj",
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
    isDefault: false,
    attachmentsEnabled: false,
    fields: [],
  },
];

describe("isTotalAllRecordsCountIntent", () => {
  it("detects French workspace-wide totals", () => {
    expect(isTotalAllRecordsCountIntent("combien de records au total?")).toBe(
      true,
    );
    expect(
      isTotalAllRecordsCountIntent("combien d'enregistrements au total ?"),
    ).toBe(true);
    expect(isTotalAllRecordsCountIntent("nombre de records")).toBe(true);
  });

  it("detects English workspace-wide totals", () => {
    expect(isTotalAllRecordsCountIntent("how many records in total?")).toBe(
      true,
    );
    expect(isTotalAllRecordsCountIntent("how many records do I have?")).toBe(
      true,
    );
    expect(isTotalAllRecordsCountIntent("total number of records")).toBe(true);
  });

  it("does not treat a specific object count as all-records", () => {
    expect(isTotalAllRecordsCountIntent("j'ai combien de sociétés?")).toBe(
      false,
    );
    expect(isTotalAllRecordsCountIntent("how many contacts do I have?")).toBe(
      false,
    );
    expect(isListAllOrCountIntent("j'ai combien de sociétés?")).toBe(true);
  });

});

describe("extractObjectHintFromCountQuestion", () => {
  it("returns null for generic records totals", () => {
    expect(
      extractObjectHintFromCountQuestion("combien de records au total?", schemas),
    ).toBeNull();
  });

  it("resolves French company synonyms", () => {
    expect(
      extractObjectHintFromCountQuestion("j'ai combien de sociétés?", schemas),
    ).toBe("Companies");
  });
});

describe("stripCountQuestionPhrasing", () => {
  it("strips trailing au total", () => {
    expect(stripCountQuestionPhrasing("combien de records au total?")).toBe(
      "records",
    );
  });
});
