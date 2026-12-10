import { describe, expect, it } from "vitest";

import { resolveSearchFilters } from "@/lib/ai/augment-search-filters";
import { parseSchemaFieldEqualsValue } from "@/lib/operations/pilot-record-filters";
import {
  makeTestSchemaField,
  makeTestSchemaFromDefaults,
} from "@/lib/test-fixtures/workspace";

const contacts = makeTestSchemaFromDefaults("Contacts");

describe("FR filtered count with field value (avec / =)", () => {
  const messages = [
    "combien de contacts avec la contact source webform",
    "combien de contacts avec la contact source = webform",
    "j'ai combien de contacts avec la contact source webform",
  ];

  it("does not throw when a field has no display name", () => {
    const schema = {
      ...contacts,
      fields: [makeTestSchemaField({ name: "Name", apiName: "name", type: "text" })],
    };
    expect(() => parseSchemaFieldEqualsValue(schema, "Ada")).not.toThrow();
  });

  it("parses contact_source = webform from avec phrases", () => {
    for (const phrase of [
      "avec la contact source webform",
      "la contact source = webform",
      "contact source webform",
    ]) {
      const parsed = parseSchemaFieldEqualsValue(contacts, phrase);
      expect(parsed?.fieldApiName).toBe("contact_source");
      expect(parsed?.matchValues.some((v) => /web.?form/i.test(v))).toBe(true);
    }
  });

  it("resolveSearchFilters applies contact_source filter on FR combien+avec", () => {
    for (const msg of messages) {
      const filters = resolveSearchFilters(contacts, undefined, msg, {
        trustStructuredFilters: true,
        schemas: [contacts],
      });
      expect(filters.fields, msg).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            fieldApiName: "contact_source",
          }),
        ]),
      );
      expect(filters.fields.some((f) => f.empty), msg).toBeFalsy();
    }
  });
});
