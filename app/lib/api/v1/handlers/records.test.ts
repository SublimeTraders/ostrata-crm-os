import { describe, expect, it, vi } from "vitest";

const mockListPilotRecords = vi.fn();
const mockLoadViewableObject = vi.fn();

vi.mock("@/lib/workspace/pilot-records", () => ({
  listPilotRecords: (...args: unknown[]) => mockListPilotRecords(...args),
}));

vi.mock("@/lib/api/v1/load-viewable-object", () => ({
  loadViewableObject: (...args: unknown[]) => mockLoadViewableObject(...args),
}));

vi.mock("@/lib/api/api-permissions", () => ({
  serializeApiRecord: (record: unknown) => record,
}));

import { handleListRecords } from "@/lib/api/v1/handlers/records";

const schema = {
  id: "schema-contacts",
  apiName: "contacts",
  name: "Contacts",
  fields: [],
};

describe("handleListRecords pagination", () => {
  it("passes offset and returns pagination metadata", async () => {
    mockLoadViewableObject.mockResolvedValue({
      supabase: {},
      schema,
    });
    mockListPilotRecords.mockResolvedValue({
      ok: true,
      records: [{ id: "rec-1", name: "Ada" }],
      hasMore: true,
    });

    const request = new Request(
      "https://app.example.com/api/v1/objects/contacts/records?limit=10&offset=20&q=Ada",
    );
    const response = await handleListRecords(
      {
        request,
        auth: { orgId: "org-1", capabilities: {} },
      } as never,
      "contacts",
    );

    expect(mockListPilotRecords).toHaveBeenCalledWith(
      {},
      expect.objectContaining({
        organizationId: "org-1",
        schema,
        limit: 10,
        offset: 20,
        filters: expect.objectContaining({
          textSearch: expect.objectContaining({
            phrases: ["Ada"],
          }),
        }),
      }),
    );

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.data).toMatchObject({
      records: [{ id: "rec-1", name: "Ada" }],
      count: 1,
      offset: 20,
      limit: 10,
      hasMore: true,
    });
  });
});
