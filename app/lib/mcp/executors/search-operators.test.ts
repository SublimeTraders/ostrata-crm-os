import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetMcpExecutorContext = vi.fn();
const mockListCustomObjectSchemasEnsuringDefaults = vi.fn();
const mockListPilotRecords = vi.fn();

vi.mock("@/lib/mcp/context", () => ({
  getMcpExecutorContext: () => mockGetMcpExecutorContext(),
}));

vi.mock("@/lib/workspace/custom-object-schemas", () => ({
  listCustomObjectSchemasEnsuringDefaults: (...args: unknown[]) =>
    mockListCustomObjectSchemasEnsuringDefaults(...args),
}));

vi.mock("@/lib/workspace/pilot-records", () => ({
  listPilotRecords: (...args: unknown[]) => mockListPilotRecords(...args),
}));

vi.mock("@/lib/api/api-permissions", () => ({
  filterVisibleSchemas: (schemas: unknown[]) => schemas,
  serializeApiRecord: (record: unknown) => record,
}));

import { mcpSearchRecords } from "@/lib/mcp/executors/records";

const tasksSchema = {
  id: "schema-tasks",
  apiName: "tasks",
  name: "Tasks",
  fields: [
    { name: "Name", apiName: "name", type: "text" },
    { name: "Due date", apiName: "due_date", type: "date" },
    { name: "Priority", apiName: "priority", type: "number" },
  ],
};

const companiesSchema = {
  id: "schema-companies",
  apiName: "companies",
  name: "Companies",
  fields: [
    { name: "Name", apiName: "name", type: "text" },
    { name: "Employee count", apiName: "employee_count", type: "number" },
    { name: "Annual revenue", apiName: "annual_revenue", type: "currency" },
  ],
};

describe("MCP search operators", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetMcpExecutorContext.mockReturnValue({
      supabase: {},
      orgId: "org-1",
      userId: "user-1",
      capabilities: {},
    });
  });

  describe("date field operators", () => {
    beforeEach(() => {
      mockListCustomObjectSchemasEnsuringDefaults.mockResolvedValue({
        data: [tasksSchema],
        error: null,
      });
    });

    it("eq operator filters tasks with exact due_date", async () => {
      // Mock returns only matching record (listPilotRecords applies filters)
      mockListPilotRecords.mockResolvedValue({
        ok: true,
        records: [
          {
            id: "task-1",
            name: "Pierre Cam Task-0002",
            customData: { due_date: "2026-08-05" },
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            createdBy: null,
            updatedBy: null,
          },
        ],
        hasMore: false,
      });

      const result = await mcpSearchRecords({
        object_name: "tasks",
        filters: {
          field_filters: [
            { field: "due_date", operator: "eq", value: "2026-08-05" },
          ],
        },
      });

      const payload = JSON.parse(result.content[0]!.text);
      expect(payload.count).toBe(1);
      expect(payload.records[0]?.id).toBe("task-1");
      expect(payload.filterDescription).toContain("Due date");
      expect(payload.filterDescription).toContain("2026-08-05");
    });

    it("lt operator filters tasks with due_date before anchor", async () => {
      // Mock returns only matching records (listPilotRecords applies filters)
      mockListPilotRecords.mockResolvedValue({
        ok: true,
        records: [
          {
            id: "task-1",
            name: "Pierre Cam Task-0002",
            customData: { due_date: "2026-08-05" },
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            createdBy: null,
            updatedBy: null,
          },
        ],
        hasMore: false,
      });

      const result = await mcpSearchRecords({
        object_name: "tasks",
        filters: {
          field_filters: [
            { field: "due_date", operator: "lt", value: "2026-09-01" },
          ],
        },
      });

      // Verify the filters passed to listPilotRecords include dateOp: "lt"
      expect(mockListPilotRecords).toHaveBeenCalledWith(
        {},
        expect.objectContaining({
          filters: expect.objectContaining({
            fieldFilters: expect.arrayContaining([
              expect.objectContaining({
                fieldApiName: "due_date",
                dateOp: "lt",
                dateValue: "2026-09-01",
              }),
            ]),
          }),
        }),
      );

      const payload = JSON.parse(result.content[0]!.text);
      expect(payload.count).toBe(1);
      expect(payload.records[0]?.id).toBe("task-1");
      expect(payload.filterDescription).toContain("Due date");
      expect(payload.filterDescription).toContain("before");
      expect(payload.filterDescription).toContain("2026-09-01");
    });

    it("lte operator filters tasks with due_date on or before anchor", async () => {
      // Mock returns only matching records (listPilotRecords applies filters)
      mockListPilotRecords.mockResolvedValue({
        ok: true,
        records: [
          {
            id: "task-1",
            name: "Pierre Cam Task-0002",
            customData: { due_date: "2026-08-05" },
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            createdBy: null,
            updatedBy: null,
          },
          {
            id: "task-2",
            name: "On anchor",
            customData: { due_date: "2026-09-01" },
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            createdBy: null,
            updatedBy: null,
          },
        ],
        hasMore: false,
      });

      const result = await mcpSearchRecords({
        object_name: "tasks",
        filters: {
          field_filters: [
            { field: "due_date", operator: "lte", value: "2026-09-01" },
          ],
        },
      });

      const payload = JSON.parse(result.content[0]!.text);
      expect(payload.count).toBe(2);
      expect(payload.records.map((r: { id: string }) => r.id)).toEqual(["task-1", "task-2"]);
      expect(payload.filterDescription).toContain("Due date");
      expect(payload.filterDescription).toMatch(/on or before|<=|lte/i);
      expect(payload.filterDescription).toContain("2026-09-01");
    });

    it("gt operator filters tasks with due_date after anchor", async () => {
      // Mock returns only matching records (listPilotRecords applies filters)
      mockListPilotRecords.mockResolvedValue({
        ok: true,
        records: [
          {
            id: "task-2",
            name: "Later task",
            customData: { due_date: "2026-09-02" },
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            createdBy: null,
            updatedBy: null,
          },
          {
            id: "task-3",
            name: "Even later task",
            customData: { due_date: "2027-01-05" },
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            createdBy: null,
            updatedBy: null,
          },
        ],
        hasMore: false,
      });

      const result = await mcpSearchRecords({
        object_name: "tasks",
        filters: {
          field_filters: [
            { field: "due_date", operator: "gt", value: "2026-09-01" },
          ],
        },
      });

      const payload = JSON.parse(result.content[0]!.text);
      expect(payload.count).toBe(2);
      expect(payload.records.map((r: { id: string }) => r.id)).toEqual(["task-2", "task-3"]);
      expect(payload.filterDescription).toContain("Due date");
      expect(payload.filterDescription).toContain("after");
      expect(payload.filterDescription).toContain("2026-09-01");
    });

    it("gte operator filters tasks with due_date on or after anchor", async () => {
      // Mock returns only matching records (listPilotRecords applies filters)
      mockListPilotRecords.mockResolvedValue({
        ok: true,
        records: [
          {
            id: "task-2",
            name: "On anchor",
            customData: { due_date: "2026-09-01" },
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            createdBy: null,
            updatedBy: null,
          },
          {
            id: "task-3",
            name: "After anchor",
            customData: { due_date: "2026-09-02" },
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            createdBy: null,
            updatedBy: null,
          },
        ],
        hasMore: false,
      });

      const result = await mcpSearchRecords({
        object_name: "tasks",
        filters: {
          field_filters: [
            { field: "due_date", operator: "gte", value: "2026-09-01" },
          ],
        },
      });

      const payload = JSON.parse(result.content[0]!.text);
      expect(payload.count).toBe(2);
      expect(payload.records.map((r: { id: string }) => r.id)).toEqual(["task-2", "task-3"]);
      expect(payload.filterDescription).toContain("Due date");
      expect(payload.filterDescription).toMatch(/on or after|>=|gte/i);
      expect(payload.filterDescription).toContain("2026-09-01");
    });
  });

  describe("numeric field operators", () => {
    beforeEach(() => {
      mockListCustomObjectSchemasEnsuringDefaults.mockResolvedValue({
        data: [companiesSchema],
        error: null,
      });
    });

    it("gt operator filters companies with employee_count greater than value", async () => {
      // Mock returns only matching records (listPilotRecords applies filters)
      mockListPilotRecords.mockResolvedValue({
        ok: true,
        records: [
          {
            id: "company-2",
            name: "Big Corp",
            customData: { employee_count: "200" },
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            createdBy: null,
            updatedBy: null,
          },
        ],
        hasMore: false,
      });

      const result = await mcpSearchRecords({
        object_name: "companies",
        filters: {
          field_filters: [
            { field: "employee_count", operator: "gt", value: "100" },
          ],
        },
      });

      const payload = JSON.parse(result.content[0]!.text);
      expect(payload.count).toBe(1);
      expect(payload.records[0]?.id).toBe("company-2");
      expect(payload.filterDescription).toContain("Employee count");
      expect(payload.filterDescription).toMatch(/>|greater/i);
      expect(payload.filterDescription).toContain("100");
    });

    it("lt operator filters companies with annual_revenue less than value", async () => {
      // Mock returns only matching records (listPilotRecords applies filters)
      mockListPilotRecords.mockResolvedValue({
        ok: true,
        records: [
          {
            id: "company-1",
            name: "Small Revenue",
            customData: { annual_revenue: "50000" },
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            createdBy: null,
            updatedBy: null,
          },
        ],
        hasMore: false,
      });

      const result = await mcpSearchRecords({
        object_name: "companies",
        filters: {
          field_filters: [
            { field: "annual_revenue", operator: "lt", value: "100000" },
          ],
        },
      });

      const payload = JSON.parse(result.content[0]!.text);
      expect(payload.count).toBe(1);
      expect(payload.records[0]?.id).toBe("company-1");
      expect(payload.filterDescription).toContain("Annual revenue");
      expect(payload.filterDescription).toMatch(/<|less/i);
      expect(payload.filterDescription).toContain("100000");
    });
  });

  describe("empty result set with hasMore", () => {
    beforeEach(() => {
      mockListCustomObjectSchemasEnsuringDefaults.mockResolvedValue({
        data: [companiesSchema],
        error: null,
      });
    });

    it("returns hasMore=false when filtered results are empty", async () => {
      // Mock returns no matching records (filter eliminated all)
      mockListPilotRecords.mockResolvedValue({
        ok: true,
        records: [],
        hasMore: false,
      });

      const result = await mcpSearchRecords({
        object_name: "companies",
        filters: {
          field_filters: [
            { field: "employee_count", operator: "gt", value: "100" },
          ],
        },
      });

      const payload = JSON.parse(result.content[0]!.text);
      expect(payload.count).toBe(0);
      expect(payload.records).toEqual([]);
      expect(payload.hasMore).toBe(false);
    });

    it("returns hasMore=false for text search with no matches", async () => {
      // Mock returns no matching records (text search found nothing)
      mockListPilotRecords.mockResolvedValue({
        ok: true,
        records: [],
        hasMore: false,
      });

      const result = await mcpSearchRecords({
        object_name: "companies",
        query: "Acme",
      });

      const payload = JSON.parse(result.content[0]!.text);
      expect(payload.count).toBe(0);
      expect(payload.records).toEqual([]);
      expect(payload.hasMore).toBe(false);
    });
  });

  describe("operator preservation through MCP path", () => {
    beforeEach(() => {
      mockListCustomObjectSchemasEnsuringDefaults.mockResolvedValue({
        data: [tasksSchema],
        error: null,
      });
    });

    it("passes operator through to filter matching logic, not defaulting to eq", async () => {
      // This is the regression test for the production bug where operator was dropped.
      // The structured filter has operator=lt, which must reach listPilotRecords as dateOp=lt.
      // Previously, buildFilterInputsFromStructured would drop the operator and
      // parsePilotRecordFilters would default to eq, causing the filter to fail.
      
      mockListPilotRecords.mockImplementation(async (_, input) => {
        // Verify the filter passed to listPilotRecords has dateOp preserved
        const fieldFilter = input.filters?.fieldFilters?.[0];
        expect(fieldFilter).toBeDefined();
        expect(fieldFilter?.fieldApiName).toBe("due_date");
        expect(fieldFilter?.dateOp).toBe("lt");
        expect(fieldFilter?.dateValue).toBe("2026-09-01");
        
        // If operator was lost (dateOp === "eq"), this would match no records
        // With correct dateOp="lt", it should match task-1 (2026-08-05 < 2026-09-01)
        return {
          ok: true,
          records: [
            {
              id: "task-1",
              name: "Pierre Cam Task-0002",
              customData: { due_date: "2026-08-05" },
              createdAt: "2026-01-01T00:00:00Z",
              updatedAt: "2026-01-01T00:00:00Z",
              createdBy: null,
              updatedBy: null,
            },
          ],
          hasMore: false,
        };
      });

      const result = await mcpSearchRecords({
        object_name: "tasks",
        filters: {
          field_filters: [
            { field: "due_date", operator: "lt", value: "2026-09-01" },
          ],
        },
      });

      const payload = JSON.parse(result.content[0]!.text);
      expect(payload.count).toBeGreaterThan(0);
      expect(payload.filterDescription).toMatch(/before|</);
    });
  });

  describe("is_empty operator", () => {
    beforeEach(() => {
      mockListCustomObjectSchemasEnsuringDefaults.mockResolvedValue({
        data: [tasksSchema],
        error: null,
      });
    });

    it("filters tasks with empty due_date", async () => {
      // Mock returns only records with empty due_date
      mockListPilotRecords.mockResolvedValue({
        ok: true,
        records: [
          {
            id: "task-2",
            name: "Task without date",
            customData: {},
            createdAt: "2026-01-01T00:00:00Z",
            updatedAt: "2026-01-01T00:00:00Z",
            createdBy: null,
            updatedBy: null,
          },
        ],
        hasMore: false,
      });

      const result = await mcpSearchRecords({
        object_name: "tasks",
        filters: {
          field_filters: [
            { field: "due_date", operator: "is_empty" },
          ],
        },
      });

      const payload = JSON.parse(result.content[0]!.text);
      expect(payload.count).toBe(1);
      expect(payload.records[0]?.id).toBe("task-2");
      expect(payload.filterDescription).toContain("Due date");
      expect(payload.filterDescription).toContain("empty");
    });
  });
});
