import { describe, expect, it } from "vitest";

import {
  listWebhookMappableFields,
  listWebhookMatchFields,
} from "@/lib/workspace/webhook-field-rules";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import { EVENT_GOOGLE_CALENDAR_EVENT_ID_FIELD } from "@/lib/workspace/events-schema";

function makeSchema(
  name: string,
  fields: CustomObjectSchemaListItem["fields"],
): Pick<CustomObjectSchemaListItem, "name" | "fields"> {
  return { name, fields };
}

const baseField = {
  required: false,
  maxLength: null,
  createdBy: "system",
  updatedBy: "system",
  createdAt: "",
  updatedAt: "",
};

describe("webhook field rules", () => {
  it("excludes auto_number and computed quote totals", () => {
    const schema = makeSchema("Quotes", [
      {
        ...baseField,
        name: "Total",
        apiName: "total",
        type: "currency",
      },
      {
        ...baseField,
        name: "Quote number",
        apiName: "quote_number",
        type: "auto_number",
      },
      {
        ...baseField,
        name: "Name",
        apiName: "name",
        type: "text_short",
      },
    ]);

    const fields = listWebhookMappableFields(schema).map((field) => field.apiName);
    expect(fields).toContain("name");
    expect(fields).not.toContain("total");
    expect(fields).not.toContain("quote_number");
  });

  it("hides events integration metadata fields", () => {
    const schema = makeSchema("Events", [
      {
        ...baseField,
        name: "Subject",
        apiName: "subject",
        type: "text_short",
      },
      {
        ...baseField,
        name: "Google event id",
        apiName: EVENT_GOOGLE_CALENDAR_EVENT_ID_FIELD,
        type: "text_short",
      },
    ]);

    const fields = listWebhookMappableFields(schema).map((field) => field.apiName);
    expect(fields).toContain("subject");
    expect(fields).not.toContain(EVENT_GOOGLE_CALENDAR_EVENT_ID_FIELD);
  });

  it("limits match fields to scalar identifiers", () => {
    const schema = makeSchema("Contacts", [
      {
        ...baseField,
        name: "Email",
        apiName: "email",
        type: "email",
      },
      {
        ...baseField,
        name: "Mailing address",
        apiName: "mailing_address",
        type: "address",
      },
      {
        ...baseField,
        name: "Active",
        apiName: "active",
        type: "checkbox",
      },
    ]);

    const matchFields = listWebhookMatchFields(schema).map((field) => field.apiName);
    expect(matchFields).toContain("email");
    expect(matchFields).not.toContain("mailing_address");
    expect(matchFields).not.toContain("active");
  });
});
