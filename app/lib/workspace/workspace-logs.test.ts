import { describe, expect, it } from "vitest";

import {
  buildPilotTurnQueryMetadata,
  formatWorkspaceActivitySummary,
  summarizeMcpToolInput,
  trimWorkspaceLogMetadata,
  workspaceLogDateFromIso,
  workspaceLogDateToIso,
} from "@/lib/workspace/workspace-logs";

function mockSummaryTranslate(
  key: string,
  values?: Record<string, string>,
): string {
  const templates: Record<string, string> = {
    created: "Created {object} · {target}",
    updated: "Updated {object} · {target}",
    updatedWithFields: "Updated {object} ({fields}) · {target}",
    deleted: "Deleted {object} · {target}",
    pilotSlash: "{command} · {query}",
    pilotSlashNoQuery: "{command}",
    pilotSlashWithTools: "{command} · {query} · {tools}",
    pilotNl: "“{query}”",
    pilotNlWithTools: "“{query}” · {tools}",
    pilotTurn: "{kind} via {channel}",
    pilotTurnNoChannel: "Pilot turn · {kind}",
    pilotTurnWithTools: "{kind} via {channel} · {tools}",
  };
  let text = templates[key] ?? key;
  for (const [name, value] of Object.entries(values ?? {})) {
    text = text.replaceAll(`{${name}}`, value);
  }
  return text;
}

describe("trimWorkspaceLogMetadata", () => {
  it("truncates long string values", () => {
    const long = "x".repeat(300);
    const result = trimWorkspaceLogMetadata({ note: long });
    expect((result.note as string).length).toBe(200);
  });

  it("caps array length", () => {
    const result = trimWorkspaceLogMetadata({
      items: Array.from({ length: 20 }, (_, i) => `item-${i}`),
    });
    expect(Array.isArray(result.items)).toBe(true);
    expect((result.items as unknown[]).length).toBe(10);
  });

  it("falls back when serialized metadata exceeds budget", () => {
    const nested: Record<string, unknown> = {};
    for (let i = 0; i < 80; i += 1) {
      nested[`key_${i}`] = "value-with-enough-padding-to-grow-json";
    }
    const result = trimWorkspaceLogMetadata(nested);
    expect(result).toHaveProperty("summary");
  });
});

describe("summarizeMcpToolInput", () => {
  it("summarizes mutation tools with object and record", () => {
    const summary = summarizeMcpToolInput("create_record", {
      objectApiName: "contacts",
      recordId: "00000000-0000-4000-8000-000000000001",
      fields: { name: "Should not appear" },
    });
    expect(summary).toMatchObject({
      tool: "create_record",
      objectApiName: "contacts",
      recordId: "00000000-0000-4000-8000-000000000001",
    });
    expect(summary).not.toHaveProperty("fields");
  });

  it("summarizes high-volume read tools without filters", () => {
    const summary = summarizeMcpToolInput("search_records", {
      object_name: "contacts",
      limit: 25,
      filters: { text_search: "secret query" },
    });
    expect(summary).toMatchObject({
      tool: "search_records",
      objectApiName: "contacts",
      limit: 25,
    });
    expect(summary).not.toHaveProperty("filters");
  });

  it("summarizes targeted read tools", () => {
    const summary = summarizeMcpToolInput("get_record", {
      objectApiName: "deals",
      recordId: "00000000-0000-4000-8000-000000000099",
    });
    expect(summary).toEqual({
      tool: "get_record",
      objectApiName: "deals",
      recordId: "00000000-0000-4000-8000-000000000099",
    });
  });
});

describe("workspaceLogDateFromIso / workspaceLogDateToIso", () => {
  it("uses local calendar day boundaries", () => {
    const from = workspaceLogDateFromIso("2026-06-29");
    const to = workspaceLogDateToIso("2026-06-29");
    expect(new Date(from).getHours()).toBe(0);
    expect(new Date(to).getHours()).toBe(23);
    expect(new Date(to).getMinutes()).toBe(59);
  });
});

describe("buildPilotTurnQueryMetadata", () => {
  it("parses slash commands with args", () => {
    expect(buildPilotTurnQueryMetadata("/find contacts in paris")).toEqual({
      slashCommand: "find",
      slashArgs: "contacts in paris",
      userQuery: "contacts in paris",
    });
  });

  it("parses slash commands without args", () => {
    expect(buildPilotTurnQueryMetadata("/help")).toEqual({
      slashCommand: "help",
      userQuery: undefined,
    });
  });

  it("stores natural language queries", () => {
    expect(buildPilotTurnQueryMetadata("show open deals")).toEqual({
      userQuery: "show open deals",
    });
  });
});

describe("formatWorkspaceActivitySummary", () => {
  it("prefers record name for CRUD summaries", () => {
    const summary = formatWorkspaceActivitySummary(
      "record.update",
      {
        objectApiName: "contacts",
        recordId: "00000000-0000-4000-8000-000000000099",
        recordName: "Ada Lovelace",
        operation: "update",
        changedFields: ["email"],
      },
      mockSummaryTranslate,
    );
    expect(summary).toBe("Updated contacts (email) · Ada Lovelace");
  });

  it("falls back to full record id when name is missing", () => {
    const recordId = "00000000-0000-4000-8000-000000000099";
    const summary = formatWorkspaceActivitySummary(
      "record.delete",
      { objectApiName: "contacts", recordId, operation: "delete" },
      mockSummaryTranslate,
    );
    expect(summary).toBe(`Deleted contacts · ${recordId}`);
  });

  it("includes slash command and query for pilot turns", () => {
    const summary = formatWorkspaceActivitySummary(
      "pilot.turn",
      {
        turnKind: "slash",
        slashCommand: "find",
        userQuery: "contacts created this month",
        tools: ["resolve_schema", "query_records"],
        channel: "operations",
      },
      mockSummaryTranslate,
    );
    expect(summary).toBe(
      "/find · contacts created this month · resolve_schema, query_records",
    );
  });

  it("includes natural language query for non-slash turns", () => {
    const summary = formatWorkspaceActivitySummary(
      "pilot.turn",
      {
        turnKind: "ai",
        userQuery: "list my deals",
        channel: "operations",
      },
      mockSummaryTranslate,
    );
    expect(summary).toBe("“list my deals”");
  });
});
