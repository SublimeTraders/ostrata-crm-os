import { describe, expect, it } from "vitest";

import {
  formatEventSubjectFromContact,
  syncEventSubjectWithContact,
} from "@/lib/operations/format-event-subject";
import { lookupDisplayKey } from "@/lib/operations/record-display";

describe("formatEventSubjectFromContact", () => {
  it("title-cases contact names in English", () => {
    expect(formatEventSubjectFromContact("andrei stanciulescu", "en")).toBe(
      "Meet with Andrei Stanciulescu",
    );
  });

  it("uses French phrasing when locale is fr", () => {
    expect(formatEventSubjectFromContact("andrei stanciulescu", "fr")).toBe(
      "Réunion avec Andrei Stanciulescu",
    );
  });
});

describe("syncEventSubjectWithContact", () => {
  it("replaces generic subject with resolved contact display name", () => {
    const values = syncEventSubjectWithContact(
      {
        subject: "Meet with andrei stanciulescu",
        contact: "contact-id",
        [lookupDisplayKey("contact")]: "Andrei Stanciulescu",
      },
      "fr",
    );

    expect(values.subject).toBe("Réunion avec Andrei Stanciulescu");
  });
});
