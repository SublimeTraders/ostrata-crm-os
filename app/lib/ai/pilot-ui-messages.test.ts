import { describe, expect, it } from "vitest";

import {
  formatCreateCrudIntro,
  formatCreateSuccessMessage,
  formatMissingRequiredPrompt,
  formatUpdateSuccessMessage,
  pilotCrudPermissionDenied,
  pilotGlobalCreateDenied,
  pilotSearchCountMessage,
  pilotSearchFoundRecords,
  pilotUnknownSlashCommand,
  pilotWriteNotCompletedMessage,
} from "@/lib/ai/pilot-ui-messages";
import { resolvePilotCopyLocale } from "@/lib/ai/user-context/build-user-context";
import { formatNewRecordName } from "@/lib/operations/format-object-label";
import { makeTestSchemaField } from "@/lib/test-fixtures/workspace";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

describe("pilot-ui-messages", () => {
  it("returns French create success copy for companies", () => {
    expect(formatNewRecordName("Companies", "fr")).toBe("Nouvelle société");
    const message = formatCreateSuccessMessage("fr", "Companies", "Nouvelle société");
    expect(message).toContain("Société");
    expect(message).toContain("Enregistrer");
    expect(message).toContain("Annuler");
    expect(message).not.toContain("Save");
  });

  it("returns French create-review intro and missing-required copy", () => {
    const intro = formatCreateCrudIntro("fr", "Contact", true);
    expect(intro).toContain("Création");
    expect(intro).not.toContain("Started a");

    const schema: CustomObjectSchemaListItem = {
      id: "contacts",
      name: "Contacts",
      apiName: "contacts",
      createdBy: null,
      updatedBy: null,
      createdAt: null,
      updatedAt: null,
      isDefault: true,
      attachmentsEnabled: false,
      fields: [
        makeTestSchemaField({ apiName: "first_name", name: "First name", type: "text_short", required: true }),
        makeTestSchemaField({ apiName: "last_name", name: "Last name", type: "text_short", required: true }),
        makeTestSchemaField({ apiName: "email", name: "Email", type: "email", required: false }),
      ],
    };
    const missing = schema.fields.filter((f) => f.apiName === "first_name" || f.apiName === "last_name");
    const hint = formatMissingRequiredPrompt(
      "fr",
      schema,
      { email: "hello@example.org" },
      missing,
    );
    expect(hint).toContain("Déjà saisi");
    expect(hint).toContain("Encore requis");
    expect(hint).not.toContain("Captured so far");
    expect(hint).not.toContain("Still required");
  });

  it("copy locale always follows the interface language", () => {
    expect(
      resolvePilotCopyLocale(
        "cree le contact Benjamin avec email hello@example.org et associe le à la société cultivea",
        "en",
      ),
    ).toBe("en");
    expect(resolvePilotCopyLocale("create a contact named Jane", "fr")).toBe("fr");
    expect(resolvePilotCopyLocale("create a contact named Jane", "en")).toBe("en");
    expect(resolvePilotCopyLocale("Which cultiveau?: B. cultiveau", "fr")).toBe("fr");
    expect(
      resolvePilotCopyLocale("B. cultiveau", "en", {
        priorUserTexts: ["donne moi tout sur cultiveau"],
      }),
    ).toBe("en");
  });

  it("returns French update success copy with record link", () => {
    const message = formatUpdateSuccessMessage(
      "fr",
      "Deals",
      "another deal",
      ["Amount"],
      { amount: "2000" },
      [makeTestSchemaField({ apiName: "amount", name: "Amount", type: "currency" })],
      { schemaId: "abc-schema-id", recordId: "abc-record-id" },
    );
    expect(message).toContain("another deal");
    expect(message).toContain("Amount");
    expect(message).toContain("2000");
    expect(message).toMatch(/\[Ouvrir another deal\]\([^)]+\)/);
    expect(message).toContain("liste affichée peut être obsolète");
  });

  it("returns French permission denied copy", () => {
    expect(pilotCrudPermissionDenied("fr", "create")).toContain("permission");
    expect(pilotCrudPermissionDenied("fr", "create")).toContain("créer");
    expect(pilotUnknownSlashCommand("fr", "foo")).toContain("inconnue");
  });

  it("formats French search count copy", () => {
    expect(pilotSearchFoundRecords("fr", 18, "Companies")).toContain("sociétés");
    expect(pilotSearchFoundRecords("fr", 18, "Companies")).not.toContain("Found");
    expect(pilotSearchCountMessage("fr", "Companies", 18, false)).toContain("sociétés");
  });

  it("returns French global write denied and write-not-completed copy", () => {
    expect(pilotGlobalCreateDenied("fr")).toContain("créer");
    expect(pilotGlobalCreateDenied("fr")).not.toContain("You do not");
    const msg = pilotWriteNotCompletedMessage("fr", "delete", false);
    expect(msg).toContain("suppression");
    expect(msg).not.toContain("I couldn't");
  });
});
