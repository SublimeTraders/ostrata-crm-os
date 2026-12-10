import { describe, expect, it } from "vitest";

import { lookupDisplayKey } from "@/lib/operations/record-display";
import {
  aiFieldNextActionKey,
  aiFieldStatusKey,
  aiFieldSummaryKey,
} from "@/lib/workspace/ai-field";
import {
  sanitizeRecordValues,
  stripUnreadableCustomData,
} from "@/lib/workspace/permission-resolution";
import type { SchemaFieldDefinition } from "@/lib/workspace/schema-definition";

const fullAccess = {
  canViewAll: true,
  canCreateAll: true,
  canUpdateAll: true,
  canDeleteAll: true,
  fieldOverrides: {},
  schemaOverrides: {},
} as never;

describe("sanitizeRecordValues lookup display hints", () => {
  const fields: SchemaFieldDefinition[] = [
    {
      apiName: "company",
      name: "Company",
      type: "lookup",
      required: true,
      lookup: { targetSchemaId: "companies", cardinality: "one" },
      createdBy: "system",
      updatedBy: "system",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      maxLength: null,
    },
  ];

  it("keeps company__display when company id is absent", () => {
    const sanitized = sanitizeRecordValues(
      "schema-deals",
      fields,
      {
        [lookupDisplayKey("company")]: "bnp paribas",
      },
      fullAccess,
    );

    expect(sanitized.company).toBeUndefined();
    expect(sanitized.company__display).toBe("bnp paribas");
  });
});

describe("stripUnreadableCustomData AI fields", () => {
  const fields: SchemaFieldDefinition[] = [
    {
      apiName: "ai_insights",
      name: "AI Insights",
      type: "ai_long_text",
      required: false,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      maxLength: null,
    },
  ];

  it("keeps ai long text meta keys when field is readable", () => {
    const stripped = stripUnreadableCustomData(
      "schema-companies",
      fields,
      {
        [aiFieldSummaryKey("ai_insights")]: "Résumé",
        [aiFieldNextActionKey("ai_insights")]: "Action",
        [aiFieldStatusKey("ai_insights")]: "ready",
      },
      fullAccess,
    );

    expect(stripped[aiFieldSummaryKey("ai_insights")]).toBe("Résumé");
    expect(stripped[aiFieldNextActionKey("ai_insights")]).toBe("Action");
    expect(stripped[aiFieldStatusKey("ai_insights")]).toBe("ready");
  });
});
