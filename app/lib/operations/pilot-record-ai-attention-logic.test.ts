import { describe, expect, it } from "vitest";

import {
  collectAiFieldsRefreshedMessageIds,
  findNewSuccessfulAiFieldsRefreshed,
  recordAiAttentionKey,
} from "@/lib/operations/pilot-record-ai-attention-logic";

describe("pilot-record-ai-attention-logic", () => {
  it("builds stable attention keys", () => {
    expect(recordAiAttentionKey("thread-1", "rec-1")).toBe("thread-1:rec-1");
  });

  it("collects ai_fields_refreshed message ids", () => {
    const ids = collectAiFieldsRefreshedMessageIds([
      { id: "m1", meta: { type: "error" } },
      {
        id: "m2",
        meta: {
          type: "ai_fields_refreshed",
          schemaId: "s1",
          schemaName: "Cases",
          recordId: "r1",
          recordName: "CASE-1",
          fieldApiNames: ["ai_insights"],
          success: true,
        },
      },
    ]);

    expect([...ids]).toEqual(["m2"]);
  });

  it("finds new successful ai field refresh notifications", () => {
    const processed = new Set(["m1"]);
    const updates = findNewSuccessfulAiFieldsRefreshed(
      [
        {
          id: "m1",
          meta: {
            type: "ai_fields_refreshed",
            schemaId: "s1",
            schemaName: "Cases",
            recordId: "r-old",
            recordName: "Old",
            fieldApiNames: ["ai_insights"],
            success: true,
          },
        },
        {
          id: "m2",
          meta: {
            type: "ai_fields_refreshed",
            schemaId: "s1",
            schemaName: "Cases",
            recordId: "r-new",
            recordName: "New",
            fieldApiNames: ["ai_score"],
            success: true,
          },
        },
        {
          id: "m3",
          meta: {
            type: "ai_fields_refreshed",
            schemaId: "s1",
            schemaName: "Cases",
            recordId: "r-fail",
            recordName: "Fail",
            fieldApiNames: ["ai_score"],
            success: false,
          },
        },
      ],
      processed,
    );

    expect(updates).toEqual([{ messageId: "m2", recordId: "r-new" }]);
  });
});
