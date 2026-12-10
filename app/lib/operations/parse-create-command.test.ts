import { describe, expect, it } from "vitest";

import { applyFreeTextAsName } from "@/lib/operations/field-values";
import { mergeCreateValues, parseCreateCommandArgs } from "@/lib/operations/parse-create-command";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

const META = {
  createdBy: "system",
  updatedBy: "system",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  maxLength: null,
} as const;

const contactsSchema: CustomObjectSchemaListItem = {
  id: "contacts",
  name: "Contacts",
  apiName: "contacts",
  createdBy: null,
  updatedBy: null,
  createdAt: null,
  updatedAt: null,
  isDefault: true,
  attachmentsEnabled: true,
  fields: [
    { name: "First name", apiName: "first_name", type: "text_short", required: true, ...META },
    { name: "Last name", apiName: "last_name", type: "text_short", required: true, ...META },
    { name: "Email", apiName: "email", type: "email", required: false, ...META },
  ],
};

describe("parseCreateCommandArgs", () => {
  it("parses the empty-state prompt /create Annie Moreau as a contact", () => {
    const parsed = parseCreateCommandArgs("Annie Moreau as a contact", [contactsSchema]);

    expect(parsed.objectHint).toBe("contact");
    expect(parsed.freeText).toBe("Annie Moreau");

    const values = applyFreeTextAsName(parsed.freeText, contactsSchema, {});
    expect(values).toEqual({ first_name: "Annie", last_name: "Moreau" });
  });

  it("parses /create Annie Moreau comme contact", () => {
    const parsed = parseCreateCommandArgs("Annie Moreau comme contact", [contactsSchema]);

    expect(parsed.objectHint).toBe("contact");
    expect(parsed.freeText).toBe("Annie Moreau");

    const values = applyFreeTextAsName(parsed.freeText, contactsSchema, {});
    expect(values).toEqual({ first_name: "Annie", last_name: "Moreau" });
  });

  it("maps FR field labels on /create contact prénom nom courriel", () => {
    const args = "contact prénom: Sarah nom: Chen courriel: sarah@acme.com";
    const parsed = parseCreateCommandArgs(args, [contactsSchema]);
    const values = mergeCreateValues(contactsSchema, {}, parsed, args);

    expect(parsed.objectHint?.toLowerCase()).toBe("contact");
    expect(values).toMatchObject({
      first_name: "Sarah",
      last_name: "Chen",
      email: "sarah@acme.com",
    });
  });

  it("parses /create contact Annie Moreau", () => {
    const parsed = parseCreateCommandArgs("contact Annie Moreau", [contactsSchema]);

    expect(parsed.objectHint?.toLowerCase()).toBe("contact");
    expect(parsed.freeText).toBe("Annie Moreau");

    const values = applyFreeTextAsName(parsed.freeText, contactsSchema, {});
    expect(values).toEqual({ first_name: "Annie", last_name: "Moreau" });
  });

  it("maps name: Sarah Chen onto first and last name", () => {
    const args = "contact name: Sarah Chen email: sarah@acme.com";
    const parsed = parseCreateCommandArgs(args, [contactsSchema]);
    const values = mergeCreateValues(contactsSchema, {}, parsed, args);

    expect(parsed.objectHint?.toLowerCase()).toBe("contact");
    expect(values).toMatchObject({
      first_name: "Sarah",
      last_name: "Chen",
      email: "sarah@acme.com",
    });
  });

  it("parses /create Annie as a contact as first name only", () => {
    const parsed = parseCreateCommandArgs("Annie as a contact", [contactsSchema]);

    expect(parsed.objectHint).toBe("contact");
    expect(parsed.freeText).toBe("Annie");

    const values = applyFreeTextAsName(parsed.freeText, contactsSchema, {});
    expect(values).toEqual({ first_name: "Annie" });
    expect(values.last_name).toBeUndefined();
  });
});
