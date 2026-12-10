import { describe, expect, it } from "vitest";

import {
  buildRecordNameHaystack,
  buildTextSearchFilter,
  recordMatchesTextSearch,
} from "@/lib/operations/pilot-text-search";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

function field(apiName: string, type = "text_short", required = false) {
  return {
    name: apiName,
    apiName,
    type,
    required,
    maxLength: 120,
    createdBy: "system",
    updatedBy: "system",
    createdAt: "",
    updatedAt: "",
  };
}

function schema(
  name: string,
  apiName: string,
  fields: ReturnType<typeof field>[],
): CustomObjectSchemaListItem {
  return {
    id: `schema-${apiName}`,
    orgId: "o1",
    name,
    apiName,
    fields,
    createdAt: "",
    updatedAt: "",
  } as CustomObjectSchemaListItem;
}

const tasksSchema = schema("Tasks", "tasks", [
  field("title", "text_short", true),
  field("related_to"),
]);
const companiesSchema = schema("Companies", "companies", [
  field("name", "text_short", true),
]);
const dealsSchema = schema("Deals", "deals", [field("name", "text_short", true)]);
const contactsSchema = schema("Contacts", "contacts", [
  field("first_name", "text_short", true),
  field("last_name"),
]);

function row(
  name: string,
  customData: Record<string, unknown>,
): PilotRecordListItem {
  return {
    id: name || "id",
    name,
    customData,
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    createdBy: null,
    updatedBy: null,
  };
}

describe("cross-object name text search", () => {
  it("matches Tasks title / related_to when name is empty", () => {
    const record = row("", {
      title: "Test 1 contact julien pierrat",
      related_to: "Julien Pierrat",
    });
    expect(buildRecordNameHaystack(tasksSchema, record).toLowerCase()).toContain(
      "julien",
    );
    const filter = buildTextSearchFilter("julien pierrat", "matching", "record_name");
    expect(recordMatchesTextSearch(tasksSchema, record, filter!)).toBe(true);
  });

  it("matches Companies by primary name field", () => {
    const record = row("Acme Corp", { name: "Acme Corp" });
    const filter = buildTextSearchFilter("Acme", "matching", "record_name");
    expect(recordMatchesTextSearch(companiesSchema, record, filter!)).toBe(true);
  });

  it("matches Deals by display name", () => {
    const record = row("Acme expansion", { name: "Acme expansion" });
    const filter = buildTextSearchFilter("expansion", "matching", "record_name");
    expect(recordMatchesTextSearch(dealsSchema, record, filter!)).toBe(true);
  });

  it("matches Contacts by first + last name parts", () => {
    const record = row("Julien Pierrat", {
      first_name: "Julien",
      last_name: "Pierrat",
    });
    const filter = buildTextSearchFilter("julien", "matching", "record_name");
    expect(recordMatchesTextSearch(contactsSchema, record, filter!)).toBe(true);
  });

  it("does not match short stem over-matches", () => {
    const record = row("Follow up Acme", { title: "Follow up Acme" });
    const filter = buildTextSearchFilter("art", "matching", "record_name");
    expect(recordMatchesTextSearch(tasksSchema, record, filter!)).toBe(false);
  });
});
