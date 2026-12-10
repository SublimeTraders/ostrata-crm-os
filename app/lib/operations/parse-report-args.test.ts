import { describe, expect, it } from "vitest";

import { parseReportArgs } from "@/lib/operations/parse-report-args";
import { resolveObjectSchema } from "@/lib/operations/resolve-object-schema";
import { makeTestCustomObjectSchema } from "@/lib/test-fixtures/workspace";

const schemas = [
  makeTestCustomObjectSchema({
    id: "contacts-id",
    name: "Contacts",
    apiName: "contacts",
  }),
  makeTestCustomObjectSchema({
    id: "deals-id",
    name: "Deals",
    apiName: "deals",
  }),
];

describe("parseReportArgs", () => {
  it("extracts Contacts from a French kanban view command", () => {
    const parsed = parseReportArgs("kanban pour les contacts", schemas);
    expect(parsed.objectHint?.toLowerCase()).toBe("contacts");
    expect(parsed.filterText).toBe("");
  });

  it("extracts Deals from affaires par étape", () => {
    const parsed = parseReportArgs("affaires par étape", schemas);
    expect(parsed.objectHint).toBe("affaires");
    expect(parsed.groupBy?.field).toBe("étape");
  });

  it("still parses English deals by stage", () => {
    const parsed = parseReportArgs("deals by stage", schemas);
    expect(parsed.objectHint?.toLowerCase()).toBe("deals");
    expect(parsed.groupBy?.field).toBe("stage");
  });
});

describe("resolveObjectSchema locale", () => {
  it("returns French not-found copy", () => {
    const result = resolveObjectSchema(schemas, "inconnu", "fr");
    expect(result).toHaveProperty("error");
    if ("error" in result) {
      expect(result.error).toContain("Aucun objet");
      expect(result.error).toContain("inconnu");
    }
  });
});
