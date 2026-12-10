import { describe, expect, it } from "vitest";

import {
  compactSearchHitsForModel,
  serializeRecordForModel,
} from "@/lib/ai/serialize-record-for-model";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import {
  aiFieldGeneratedAtKey,
  aiFieldNextActionKey,
  aiFieldStatusKey,
  aiFieldSummaryKey,
} from "@/lib/workspace/ai-field";

function field(
  name: string,
  apiName: string,
  type: string,
): CustomObjectSchemaListItem["fields"][number] {
  return {
    name,
    apiName,
    type,
    maxLength: null,
    createdBy: "system",
    updatedBy: "system",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  };
}

const companies: CustomObjectSchemaListItem = {
  id: "schema-companies",
  name: "Companies",
  apiName: "companies",
  createdBy: null,
  updatedBy: null,
  createdAt: null,
  updatedAt: null,
  isDefault: true,
  attachmentsEnabled: true,
  fields: [
    field("Website", "website", "url"),
    field("SIREN", "siren", "text"),
    field("AI Insights", "ai_insights", "ai_long_text"),
    field("AI Score", "ai_score", "ai_score"),
  ],
};

describe("serializeRecordForModel", () => {
  it("includes CRM fields plus stored AI insights", () => {
    const payload = serializeRecordForModel(
      companies,
      {
        id: "rec-1",
        name: "CULTIVEAU",
        customData: {
          website: "https://cultiveau.com/",
          siren: "891046199",
          [aiFieldSummaryKey("ai_insights")]: "SaaS for agriculture.",
          [aiFieldNextActionKey("ai_insights")]: "Book a demo.",
          [aiFieldStatusKey("ai_insights")]: "ready",
          [aiFieldGeneratedAtKey("ai_insights")]: "2026-08-21T08:00:00.000Z",
          ai_score: "72",
          [aiFieldStatusKey("ai_score")]: "ready",
        },
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-08-21T08:00:00.000Z",
        createdBy: null,
        updatedBy: null,
      },
      { includeAi: true },
    );

    expect(payload.fields.website).toBe("https://cultiveau.com/");
    expect(payload.fields.siren).toBe("891046199");
    expect(payload.fields.ai_insights).toBeUndefined();
    expect(payload.ai_insights).toEqual({
      summary: "SaaS for agriculture.",
      next_action: "Book a demo.",
      score: 72,
      generated_at: "2026-08-21T08:00:00.000Z",
    });
  });

  it("omits AI blobs from compact search hits", () => {
    const hits = compactSearchHitsForModel(
      [
        {
          id: "rec-1",
          name: "CULTIVEAU",
          schemaId: "schema-companies",
          schemaName: "Companies",
          customData: {
            website: "https://cultiveau.com/",
            [aiFieldSummaryKey("ai_insights")]: "long insight text",
            ai_score: "72",
          },
        },
      ],
      [companies],
    );

    expect(hits).toHaveLength(1);
    expect(hits[0]?.fields.website).toBe("https://cultiveau.com/");
    expect(hits[0]?.ai_insights).toBeUndefined();
  });
});
