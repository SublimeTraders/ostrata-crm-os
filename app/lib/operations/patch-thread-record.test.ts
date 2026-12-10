import { describe, expect, it } from "vitest";

import {
  patchRecordCreateReviewDiscarded,
  patchRecordCreateReviewConfirmed,
} from "@/lib/operations/patch-thread-record";
import type { PilotMessage } from "@/lib/operations/types";

function createReviewMessage(): PilotMessage {
  return {
    id: "msg-1",
    role: "assistant",
    content: "Review the new contact.",
    createdAt: Date.now(),
    meta: {
      type: "record_created",
      schemaId: "schema-1",
      schemaName: "contacts",
      recordId: "rec-1",
      recordName: "E2E Cancel",
      fields: [],
      records: [
        {
          id: "rec-1",
          name: "E2E Cancel",
          customData: { name: "E2E Cancel" },
          updatedAt: null,
        },
      ],
    },
  };
}

describe("patchRecordCreateReviewDiscarded", () => {
  it("marks create-review meta as discarded", () => {
    const next = patchRecordCreateReviewDiscarded([createReviewMessage()], "msg-1");
    expect(next[0]?.meta?.type).toBe("record_created");
    if (next[0]?.meta?.type !== "record_created") {
      throw new Error("expected record_created meta");
    }
    expect(next[0].meta.reviewDiscarded).toBe(true);
    expect(next[0].meta.reviewFinalized).toBe(false);
  });

  it("leaves confirmed messages unchanged when discarding another id", () => {
    const confirmed = patchRecordCreateReviewConfirmed(
      [createReviewMessage()],
      "msg-1",
      {
        id: "rec-1",
        name: "E2E Cancel",
        customData: { name: "E2E Cancel" },
        updatedAt: null,
      },
      "en",
    );
    const next = patchRecordCreateReviewDiscarded(confirmed, "other");
    expect(next[0]?.meta?.type).toBe("record_created");
    if (next[0]?.meta?.type !== "record_created") {
      throw new Error("expected record_created meta");
    }
    expect(next[0].meta.reviewFinalized).toBe(true);
    expect(next[0].meta.reviewDiscarded).toBe(false);
  });
});
