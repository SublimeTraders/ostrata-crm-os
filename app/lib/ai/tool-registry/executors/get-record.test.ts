import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetPilotRecord = vi.fn();
const mockListPilotRecords = vi.fn();

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({}),
}));

vi.mock("@/lib/workspace/pilot-records", () => ({
  getPilotRecord: (...args: unknown[]) => mockGetPilotRecord(...args),
  listPilotRecords: (...args: unknown[]) => mockListPilotRecords(...args),
}));

import { executeGetRecord } from "@/lib/ai/tool-registry/executors/get-record";
import type { ToolRegistryContext } from "@/lib/ai/tool-registry/types";
import {
  aiFieldNextActionKey,
  aiFieldStatusKey,
  aiFieldSummaryKey,
} from "@/lib/workspace/ai-field";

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
    {
      name: "AI Insights",
      apiName: "ai_insights",
      type: "ai_long_text",
      maxLength: null,
      createdBy: "system",
      updatedBy: "system",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  ],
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

describe("executeGetRecord", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns full fields including AI insights", async () => {
    mockGetPilotRecord.mockResolvedValue({
      ok: true,
      record: {
        id: "11111111-1111-4111-8111-111111111111",
        name: "CULTIVEAU",
        customData: {
          website: "https://cultiveau.com/",
          [aiFieldSummaryKey("ai_insights")]: "Agri SaaS.",
          [aiFieldNextActionKey("ai_insights")]: "Follow up.",
          [aiFieldStatusKey("ai_insights")]: "ready",
        },
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-08-21T08:00:00.000Z",
        createdBy: null,
        updatedBy: null,
      },
    });

    const result = await executeGetRecord(ctx(), {
      object_name: "Companies",
      record_id: "11111111-1111-4111-8111-111111111111",
    });

    expect(result.ok).toBe(true);
    const record = (result.result as { record: { fields: Record<string, string>; ai_insights?: { summary: string } } })
      .record;
    expect(record.fields.website).toBe("https://cultiveau.com/");
    expect(record.ai_insights?.summary).toBe("Agri SaaS.");
  });

  it("resolves by record_name when id is missing", async () => {
    mockListPilotRecords.mockResolvedValue({
      ok: true,
      records: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          name: "CULTIVEAU",
          customData: { website: "https://cultiveau.com/" },
          createdAt: null,
          updatedAt: null,
          createdBy: null,
          updatedBy: null,
        },
      ],
    });

    const result = await executeGetRecord(ctx(), {
      object_name: "Companies",
      record_name: "CULTIVEAU",
    });

    expect(result.ok).toBe(true);
    expect(mockListPilotRecords).toHaveBeenCalled();
    expect(mockGetPilotRecord).not.toHaveBeenCalled();
  });
});
