import { describe, expect, it } from "vitest";

import { computeDeterministicAiScore } from "@/lib/ai/compute-ai-score";
import type { RecordAiContext } from "@/lib/ai/build-record-ai-context";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";
import type { PilotRecordListItem } from "@/lib/workspace/pilot-records";

function baseContext(overrides: Partial<RecordAiContext> = {}): RecordAiContext {
  return {
    schemaName: "Contacts",
    recordId: "rec-1",
    recordName: "Jane Doe",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: new Date().toISOString(),
    crmPrompt: "contact data",
    dateSignals: [],
    drivePrompt: "",
    gmailSharedPrompt: "",
    gmailActorPrompt: "",
    registryPrompt: "",
    websitePrompt: "",
    attachmentsPrompt: "",
    attachmentCount: 0,
    notesPrompt: "",
    noteCount: 0,
    hasDriveSignal: false,
    hasGmailSignal: false,
    hasWebsiteSignal: false,
    hasAttachmentSignal: false,
    hasReadableAttachmentSignal: false,
    relatedRecordCount: 0,
    ...overrides,
  };
}

describe("computeDeterministicAiScore", () => {
  const schema: CustomObjectSchemaListItem = {
    id: "schema-1",
    name: "Contacts",
    apiName: "contacts",
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
    isDefault: true,
    attachmentsEnabled: true,
    fields: [
      {
        name: "First name",
        apiName: "first_name",
        type: "text_short",
        required: true,
        maxLength: 120,
        createdBy: "system",
        updatedBy: "system",
        createdAt: "",
        updatedAt: "",
      },
      {
        name: "Last name",
        apiName: "last_name",
        type: "text_short",
        required: true,
        maxLength: 120,
        createdBy: "system",
        updatedBy: "system",
        createdAt: "",
        updatedAt: "",
      },
      {
        name: "Email",
        apiName: "email",
        type: "email",
        required: false,
        maxLength: null,
        createdBy: "system",
        updatedBy: "system",
        createdAt: "",
        updatedAt: "",
      },
    ],
  };

  const record: PilotRecordListItem = {
    id: "rec-1",
    name: "Jane Doe",
    customData: {
      first_name: "Jane",
      last_name: "Doe",
      email: "jane@example.com",
    },
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: new Date().toISOString(),
    createdBy: "user-1",
    updatedBy: "user-1",
  };

  it("returns score between 0 and 100", () => {
    const score = computeDeterministicAiScore({
      schema,
      record,
      context: baseContext({ relatedRecordCount: 2, hasGmailSignal: true }),
    });
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(100);
  });

  it("scores higher with more signals", () => {
    const low = computeDeterministicAiScore({
      schema,
      record: {
        ...record,
        customData: { first_name: "Jane" },
      },
      context: baseContext(),
    });
    const high = computeDeterministicAiScore({
      schema,
      record,
      context: baseContext({
        relatedRecordCount: 4,
        hasDriveSignal: true,
        hasGmailSignal: true,
        attachmentCount: 3,
      }),
    });
    expect(high).toBeGreaterThan(low);
  });

  it("adds attachment bonus when files are present", () => {
    const without = computeDeterministicAiScore({
      schema,
      record,
      context: baseContext(),
    });
    const withOne = computeDeterministicAiScore({
      schema,
      record,
      context: baseContext({ attachmentCount: 1 }),
    });
    const withMany = computeDeterministicAiScore({
      schema,
      record,
      context: baseContext({ attachmentCount: 3 }),
    });
    expect(withOne).toBeGreaterThan(without);
    expect(withMany).toBeGreaterThan(withOne);
  });
});
