import { describe, expect, it } from "vitest";

import {
  shouldShowThreadAttentionDot,
  threadRequiresPilotInput,
} from "@/lib/operations/pilot-thread-attention-logic";
import type { PilotChatThread } from "@/lib/operations/types";

function thread(overrides: Partial<PilotChatThread> = {}): PilotChatThread {
  return {
    id: "t1",
    title: "Test",
    messages: [],
    createdAt: 0,
    updatedAt: 0,
    ...overrides,
  };
}

describe("threadRequiresPilotInput", () => {
  it("returns true when createDraft is set", () => {
    expect(
      threadRequiresPilotInput(
        thread({
          createDraft: {
            schemaId: "s1",
            schemaName: "Contacts",
            values: {},
          },
        }),
      ),
    ).toBe(true);
  });

  it("returns true for pending email compose draft", () => {
    expect(
      threadRequiresPilotInput(
        thread({
          messages: [
            {
              id: "m1",
              role: "assistant",
              content: "Draft ready",
              createdAt: 1,
              meta: {
                type: "email_compose",
                status: "draft",
                contactId: "c1",
                contactName: "Ada",
                toEmail: "ada@example.com",
                cc: [],
                subject: "",
                body: "",
                gmailConnected: false,
              },
            },
          ],
        }),
      ),
    ).toBe(true);
  });

  it("returns true for unfinalized record_created review", () => {
    expect(
      threadRequiresPilotInput(
        thread({
          messages: [
            {
              id: "m1",
              role: "assistant",
              content: "Created",
              createdAt: 1,
              meta: {
                type: "record_created",
                schemaId: "s1",
                schemaName: "Contacts",
                recordId: "rec-1",
                recordName: "New contact",
                fields: [],
                records: [],
                reviewFinalized: false,
              },
            },
          ],
        }),
      ),
    ).toBe(true);
  });

  it("returns false when assistant turn is complete", () => {
    expect(
      threadRequiresPilotInput(
        thread({
          messages: [
            {
              id: "m1",
              role: "assistant",
              content: "Done",
              createdAt: 1,
            },
          ],
        }),
      ),
    ).toBe(false);
  });
});

describe("shouldShowThreadAttentionDot", () => {
  it("hides dot on active thread", () => {
    const item = thread({ createDraft: { schemaId: "s", schemaName: "X", values: {} } });
    expect(
      shouldShowThreadAttentionDot({
        threadId: "t1",
        activeThreadId: "t1",
        thread: item,
        hasUnreadCompletion: true,
      }),
    ).toBe(false);
  });

  it("shows dot for unread completion on background thread", () => {
    expect(
      shouldShowThreadAttentionDot({
        threadId: "t1",
        activeThreadId: "t2",
        thread: thread(),
        hasUnreadCompletion: true,
      }),
    ).toBe(true);
  });
});
