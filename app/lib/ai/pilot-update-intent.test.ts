import { describe, expect, it } from "vitest";

import { detectPilotCrudOperation } from "@/lib/ai/pilot-crud-intent";
import {
  isRecordLookupQuestionIntent,
  isRecordUpdateIntent,
} from "@/lib/ai/pilot-update-intent";

describe("isRecordLookupQuestionIntent", () => {
  it("treats FR association questions as lookup, not write", () => {
    expect(
      isRecordLookupQuestionIntent(
        "Benjamin Foulquier est associé à quelle société?",
      ),
    ).toBe(true);
    expect(
      isRecordLookupQuestionIntent("Jean est lié à quelle entreprise ?"),
    ).toBe(true);
    expect(
      isRecordLookupQuestionIntent("Qui est associé à Cultiveau ?"),
    ).toBe(true);
  });

  it("treats EN association questions as lookup", () => {
    expect(
      isRecordLookupQuestionIntent(
        "Which company is Benjamin Foulquier associated with?",
      ),
    ).toBe(true);
    expect(
      isRecordLookupQuestionIntent("Who is Marcus Bell linked to?"),
    ).toBe(true);
  });

  it("treats descriptive association without a question mark as lookup", () => {
    expect(
      isRecordLookupQuestionIntent("Benjamin Foulquier est associé à Cultiveau"),
    ).toBe(true);
  });
});

describe("isRecordUpdateIntent", () => {
  it("detects French update phrasing", () => {
    expect(isRecordUpdateIntent("mets à jour another deal montant 2000")).toBe(true);
    expect(isRecordUpdateIntent("modifie le contact Jean")).toBe(true);
    expect(isRecordUpdateIntent("change le montant à 500")).toBe(true);
  });

  it("detects explicit associate/link write verbs", () => {
    expect(isRecordUpdateIntent("associe Marcus Bell à Kellogs")).toBe(true);
    expect(isRecordUpdateIntent("associer Jean Dupont à Acme")).toBe(true);
    expect(isRecordUpdateIntent("associate Marcus Bell to Kellogs")).toBe(true);
    expect(isRecordUpdateIntent("link Jean to Acme on Contacts")).toBe(true);
  });

  it("does not treat French create phrasing as update", () => {
    expect(isRecordUpdateIntent("crée un contact Jean Dupont")).toBe(false);
    expect(isRecordUpdateIntent("ajoute une affaire")).toBe(false);
  });

  it("does not treat FR 'est associé à quelle société' as update", () => {
    const q = "Benjamin Foulquier est associé à quelle société?";
    expect(isRecordUpdateIntent(q)).toBe(false);
    expect(detectPilotCrudOperation(q)).toBeNull();
  });

  it("does not treat other FR associé lookup questions as update", () => {
    expect(isRecordUpdateIntent("Jean est lié à quelle société")).toBe(false);
    expect(isRecordUpdateIntent("à quelle société est associé Benjamin?")).toBe(
      false,
    );
    expect(isRecordUpdateIntent("qui est associé à Cultiveau")).toBe(false);
    expect(
      detectPilotCrudOperation("Marcus Bell is associated with which company?"),
    ).toBeNull();
  });
});

describe("detectPilotCrudOperation", () => {
  it("routes French update requests to update", () => {
    expect(
      detectPilotCrudOperation("mets à jour E2E NL another deal montant 2000"),
    ).toBe("update");
  });

  it("routes explicit associate writes to update", () => {
    expect(detectPilotCrudOperation("associe Marcus Bell à Kellogs")).toBe(
      "update",
    );
  });

  it("routes explicit deal create with fields to create", () => {
    expect(detectPilotCrudOperation("create a deal amount 1k for bnp paribas")).toBe(
      "create",
    );
    expect(detectPilotCrudOperation("crée une affaire montant 1000 pour BNP")).toBe(
      "create",
    );
  });

  it("does not treat bare affirmations as create", () => {
    expect(detectPilotCrudOperation("yes")).toBeNull();
    expect(detectPilotCrudOperation("add phone too")).toBeNull();
  });
});
