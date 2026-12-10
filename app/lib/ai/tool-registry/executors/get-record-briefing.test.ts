import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetPilotRecord = vi.fn();
const mockListPilotRecords = vi.fn();
const mockBuildRecordAiContext = vi.fn();

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({}),
}));

vi.mock("@/lib/workspace/pilot-records", () => ({
  getPilotRecord: (...args: unknown[]) => mockGetPilotRecord(...args),
  listPilotRecords: (...args: unknown[]) => mockListPilotRecords(...args),
}));

vi.mock("@/lib/ai/build-record-ai-context", () => ({
  buildRecordAiContext: (...args: unknown[]) => mockBuildRecordAiContext(...args),
}));

import { executeGetRecordBriefing } from "@/lib/ai/tool-registry/executors/get-record-briefing";
import type { ToolRegistryContext } from "@/lib/ai/tool-registry/types";

const companies = {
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
    {
      name: "Website",
      apiName: "website",
      type: "url",
      maxLength: null,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};

const record = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "CULTIVEAU",
  customData: { website: "https://cultiveau.com/" },
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-08-21T08:00:00.000Z",
  createdBy: null,
  updatedBy: null,
};

function ctx(): ToolRegistryContext {
  return {
    organizationId: "org-1",
    userId: "user-1",
    schemas: [companies],
    locale: "en",
    mode: "chat",
    canCreate: true,
    canUpdate: true,
    canDelete: true,
  };
}

describe("executeGetRecordBriefing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetPilotRecord.mockResolvedValue({ ok: true, record });
    mockBuildRecordAiContext.mockResolvedValue({
      ok: true,
      context: {
        schemaName: "Companies",
        recordId: record.id,
        recordName: "CULTIVEAU",
        createdAt: record.createdAt,
        updatedAt: record.updatedAt,
        crmPrompt: "Companies: CULTIVEAU\nwebsite=https://cultiveau.com/",
        dateSignals: [],
        drivePrompt: "",
        gmailSharedPrompt: "",
        gmailActorPrompt: "",
        registryPrompt: "",
        websitePrompt: "",
        attachmentsPrompt: "",
        attachmentCount: 0,
        notesPrompt: "Called last Tuesday.",
        noteCount: 1,
        hasDriveSignal: false,
        hasGmailSignal: false,
        hasWebsiteSignal: false,
        hasAttachmentSignal: false,
        hasReadableAttachmentSignal: false,
        relatedRecordCount: 0,
      },
    });
  });

  it("returns chat-safe briefing plus record payload", async () => {
    const result = await executeGetRecordBriefing(ctx(), {
      object_name: "Companies",
      record_id: record.id,
    });

    expect(result.ok).toBe(true);
    const body = result.result as {
      briefing: string;
      record: { name: string; fields: { website?: string } };
      note_count: number;
    };
    expect(body.record.name).toBe("CULTIVEAU");
    expect(body.record.fields.website).toBe("https://cultiveau.com/");
    expect(body.briefing).toContain("CULTIVEAU");
    expect(body.briefing).toContain("Called last Tuesday.");
    expect(body.note_count).toBe(1);
    expect(mockBuildRecordAiContext).toHaveBeenCalled();
  });
});
