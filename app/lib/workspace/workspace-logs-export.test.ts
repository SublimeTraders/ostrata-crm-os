import { describe, expect, it } from "vitest";

import {
  buildCsv,
  buildMcpInteractionLogsCsv,
  buildWorkspaceActivityLogsCsv,
  escapeCsvCell,
  type WorkspaceLogCsvLabels,
} from "@/lib/workspace/workspace-logs-export";

const labels: WorkspaceLogCsvLabels = {
  unknownMember: "Unknown member",
  columns: {
    time: "Time",
    member: "Member",
    userId: "User ID",
    category: "Category",
    action: "Action",
    source: "Source",
    summary: "Summary",
    metadata: "Metadata",
    connection: "Connection",
    tool: "Tool",
    status: "Status",
    duration: "Duration",
    error: "Error",
    inputSummary: "Input summary",
  },
};

describe("escapeCsvCell", () => {
  it("quotes values with commas or newlines", () => {
    expect(escapeCsvCell("hello, world")).toBe('"hello, world"');
    expect(escapeCsvCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCsvCell("line\nbreak")).toBe('"line\nbreak"');
  });

  it("leaves plain values unquoted", () => {
    expect(escapeCsvCell("plain")).toBe("plain");
  });
});

describe("buildCsv", () => {
  it("builds a header row and escaped data rows", () => {
    const csv = buildCsv(["Name", "Note"], [["Ada", "hello, world"]]);
    expect(csv).toBe('Name,Note\r\nAda,"hello, world"');
  });
});

describe("buildWorkspaceActivityLogsCsv", () => {
  it("includes localized summary and metadata json", () => {
    const csv = buildWorkspaceActivityLogsCsv(
      [
        {
          id: "log-1",
          userId: "user-1",
          userDisplayName: "Ada Lovelace",
          category: "crud",
          action: "record.create",
          source: "operations",
          metadata: {
            objectApiName: "contacts",
            recordName: "Ada",
            operation: "create",
          },
          createdAt: "2026-06-29T10:00:00.000Z",
        },
      ],
      labels,
      (key, values) => {
        if (key === "created") {
          return `Created ${values?.object} · ${values?.target}`;
        }
        return key;
      },
    );

    expect(csv).toContain("2026-06-29T10:00:00.000Z");
    expect(csv).toContain("Ada Lovelace");
    expect(csv).toContain("Created contacts · Ada");
    expect(csv).toContain('""objectApiName"":""contacts""');
  });
});

describe("buildMcpInteractionLogsCsv", () => {
  it("includes tool, status, and input summary json", () => {
    const csv = buildMcpInteractionLogsCsv(
      [
        {
          id: "mcp-1",
          userId: "user-1",
          userDisplayName: "Ada Lovelace",
          connectionId: "conn-1",
          connectionName: "Claude Desktop",
          toolName: "search_records",
          status: "success",
          durationMs: 42,
          error: null,
          inputSummary: { tool: "search_records", objectApiName: "contacts", limit: 10 },
          createdAt: "2026-06-29T11:00:00.000Z",
        },
      ],
      labels,
    );

    expect(csv).toContain("Claude Desktop");
    expect(csv).toContain("search_records");
    expect(csv).toContain("contacts · limit 10");
    expect(csv).toContain('""tool"":""search_records""');
  });
});
