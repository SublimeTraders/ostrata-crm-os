import { describe, expect, it, vi } from "vitest";
import { z } from "zod";

import {
  detectReplyLanguageFromText,
  resolveReplyLanguage,
  buildUserContextSection,
} from "@/lib/ai/user-context/build-user-context";
import { toolObjectSuffix } from "@/lib/ai/tool-registry/build-crm-tools";
import { buildCrmToolEntries } from "@/lib/ai/tool-registry/build-crm-tools";
import { createToolRegistry, PILOT_PRELOADED_TOOL_NAMES } from "@/lib/ai/tool-registry/catalog";
import {
  rankDeferredTools,
  toolResultForModel,
} from "@/lib/ai/tool-registry/model-facing";
import { listActiveSkills } from "@/lib/ai/skills/catalog";

describe("detectReplyLanguageFromText", () => {
  it("detects French count questions", () => {
    expect(detectReplyLanguageFromText("j'ai combien de contacts")).toBe("fr");
    expect(
      detectReplyLanguageFromText(
        "combien de contacts avec la contact source webform",
      ),
    ).toBe("fr");
  });

  it("detects French dossier and create phrasing without classic function words", () => {
    expect(detectReplyLanguageFromText("donne moi tout sur ASPTT")).toBe("fr");
    expect(
      detectReplyLanguageFromText(
        "Cree un contact Benjamin Foulquier associé à la société cultiveau, son mail est hello@example.org",
      ),
    ).toBe("fr");
    expect(
      detectReplyLanguageFromText(
        "cree le contact Benjamin avec email hello@example.org et associe le à la société cultivea",
      ),
    ).toBe("fr");
  });

  it("detects English questions", () => {
    expect(detectReplyLanguageFromText("how many contacts do I have?")).toBe("en");
    expect(
      detectReplyLanguageFromText("how many contacts with contact source webform"),
    ).toBe("en");
  });
});

describe("resolveReplyLanguage", () => {
  it("honors preferred_reply_language over detection", () => {
    expect(
      resolveReplyLanguage({
        displayName: "Ada",
        locale: "fr",
        currentDateLabel: "Tue",
        timeZone: "UTC",
        detectedReplyLanguage: "fr",
        preferences: {
          jobRole: null,
          addressAs: null,
          tone: null,
          preferredReplyLanguage: "en",
          extraContext: null,
        },
      }),
    ).toBe("en");
  });

  it("auto follows the UI locale even when the message language differs", () => {
    expect(
      resolveReplyLanguage({
        displayName: "Ada",
        locale: "en",
        currentDateLabel: "Tue",
        timeZone: "UTC",
        detectedReplyLanguage: "fr",
        preferences: {
          jobRole: null,
          addressAs: null,
          tone: null,
          preferredReplyLanguage: "auto",
          extraContext: null,
        },
      }),
    ).toBe("en");
  });

  it("auto falls back to UI locale when detection is other", () => {
    expect(
      resolveReplyLanguage({
        displayName: "Ada",
        locale: "fr",
        currentDateLabel: "Tue",
        timeZone: "UTC",
        detectedReplyLanguage: "other",
        preferences: {
          jobRole: null,
          addressAs: null,
          tone: null,
          preferredReplyLanguage: "auto",
          extraContext: null,
        },
      }),
    ).toBe("fr");
  });
});

describe("buildUserContextSection", () => {
  it("includes reply language and optional prefs", () => {
    const section = buildUserContextSection({
      displayName: "andrei stanciulescu",
      locale: "en",
      currentDateLabel: "Tuesday, August 11, 2026",
      timeZone: "Europe/Paris",
      detectedReplyLanguage: "en",
      preferences: {
        jobRole: "AE",
        addressAs: "Andrei",
        tone: "concise",
        preferredReplyLanguage: "auto",
        extraContext: "Focus on pipeline.",
      },
    });
    expect(section).toContain("User: andrei stanciulescu");
    expect(section).toContain("Job role: AE");
    expect(section).toContain("Reply language: en");
    expect(section).toContain("Focus on pipeline.");
  });
});

describe("schema-driven CRM tools", () => {
  const contactsSchema = {
    id: "1",
    name: "Contacts",
    apiName: "contacts",
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
    isDefault: true,
    attachmentsEnabled: true,
    fields: [],
  };

  it("emits only generic object_name tools — no per-object duplicates", () => {
    const entries = buildCrmToolEntries(
      [contactsSchema],
      { canCreate: true, canUpdate: true, canDelete: true, allowWrites: true },
    );
    expect(toolObjectSuffix({ apiName: "contacts", name: "Contacts" })).toBe("contacts");
    const names = entries.map((e) => e.name);
    expect(names.some((n) => /_contacts$/.test(n))).toBe(false);
    expect(names).toEqual(
      expect.arrayContaining([
        "count_records",
        "search_records",
        "get_record",
        "get_record_briefing",
        "group_by_records",
        "resolve_datetime",
        "query_notes",
        "create_note",
        "create_record",
        "update_record",
        "delete_record",
      ]),
    );
    const noteTool = entries.find((e) => e.name === "create_note");
    expect(noteTool?.displayLabel).toBe("Note");
    expect(noteTool?.description).toMatch(/NOTE TOOL/i);
    expect(noteTool?.description).toMatch(/NEVER Description/i);
    expect(noteTool?.description).toMatch(/from:EMAIL OR to:EMAIL/);
  });

  it("omits write tools when permissions or allowWrites are false", () => {
    const noWrites = buildCrmToolEntries(
      [contactsSchema],
      { canCreate: false, canUpdate: false, canDelete: false, allowWrites: true },
    );
    expect(noWrites.some((e) => e.name === "create_record")).toBe(false);
    expect(noWrites.some((e) => e.name === "create_note")).toBe(false);
    expect(noWrites.some((e) => e.name === "query_notes")).toBe(true);

    const readOnlyMode = buildCrmToolEntries(
      [contactsSchema],
      { canCreate: true, canUpdate: true, canDelete: true, allowWrites: false },
    );
    expect(readOnlyMode.some((e) => e.name === "delete_record")).toBe(false);
    expect(readOnlyMode.some((e) => e.name === "create_note")).toBe(false);
    expect(readOnlyMode.some((e) => e.name === "group_by_records")).toBe(true);
    expect(readOnlyMode.some((e) => e.name === "query_notes")).toBe(true);
  });

  it("preloads get_record and get_record_briefing", () => {
    expect(PILOT_PRELOADED_TOOL_NAMES).toEqual(
      expect.arrayContaining(["search_records", "get_record", "get_record_briefing"]),
    );
  });
});

describe("tool catalog section", () => {
  const deferredEntry = (name: string, toolkit: string) => ({
    name,
    category: "google" as const,
    description: `[${toolkit}] ${name}`,
    displayLabel: name,
    isWrite: false,
    inputSchema: z.object({}),
    deferred: true,
    execute: vi.fn(),
  });

  it("is empty when every tool is sent directly", () => {
    const entries = buildCrmToolEntries([], {
      canCreate: true,
      canUpdate: true,
      canDelete: true,
      allowWrites: true,
    });
    expect(createToolRegistry({ entries }).catalogSection).toBe("");
  });

  it("announces deferred integrations by toolkit with search_tools guidance", () => {
    const registry = createToolRegistry({
      entries: [
        deferredEntry("composio_outlook_list_messages", "outlook"),
        deferredEntry("composio_outlook_send_email", "outlook"),
        deferredEntry("composio_googledrive_find_file", "googledrive"),
      ],
    });
    expect(registry.catalogSection).toContain("googledrive (1), outlook (2)");
    expect(registry.catalogSection).toContain("search_tools");
    expect(registry.catalogSection).not.toContain("composio_outlook_send_email");
  });
});

describe("rankDeferredTools", () => {
  it("ranks name matches above description matches and drops misses", () => {
    const tools = [
      { name: "composio_googledrive_list_files", description: "[googledrive] List files" },
      { name: "composio_outlook_list_messages", description: "[outlook] List mailbox messages" },
      { name: "composio_outlook_send_email", description: "[outlook] Send messages" },
      { name: "composio_googlecalendar_events_list", description: "[googlecalendar] Events" },
    ];
    const ranked = rankDeferredTools("outlook list messages", tools);
    expect(ranked[0]).toBe("composio_outlook_list_messages");
    expect(ranked).toContain("composio_outlook_send_email");
    expect(ranked).not.toContain("composio_googlecalendar_events_list");

    expect(rankDeferredTools("calendar list events", tools)).toEqual([
      "composio_googlecalendar_events_list",
    ]);
    expect(rankDeferredTools("list", tools)).toHaveLength(3);
  });
});

describe("toolResultForModel", () => {
  it("drops the UI meta payload and keeps a compact snapshot of what was shown", () => {
    const records = Array.from({ length: 8 }, (_, index) => ({
      id: `r${index}`,
      name: `Task ${index}`,
      schemaId: "1",
      schemaName: "Tasks",
      customData: { notes: "x".repeat(2_000) },
    }));
    const out = toolResultForModel(
      {
        ok: true,
        result: { count: 8, message: "Found 8 tasks." },
        userMessage: "Found 8 tasks.",
        meta: {
          type: "record_list",
          schemaId: "1",
          schemaName: "Tasks",
          records,
          fields: [],
        } as never,
      },
      { schemas: [] },
    );
    expect(out).not.toHaveProperty("meta");
    expect(out).not.toHaveProperty("user_message");
    expect(out.result).toEqual({ count: 8, message: "Found 8 tasks." });
    expect(String(out.shown_to_user)).toContain("Task 7 (id=r7)");
    expect(JSON.stringify(out).length).toBeLessThan(1_000);
  });
});

describe("skills catalog", () => {
  it("includes data-manipulation and proactive-outreach", () => {
    const names = listActiveSkills().map((s) => s.name);
    expect(names).toContain("data-manipulation");
    expect(names).toContain("notes");
    expect(names).toContain("proactive-outreach");
    const data = listActiveSkills().find((s) => s.name === "data-manipulation");
    expect(data?.content).toMatch(/get_record_briefing/);
    const notes = listActiveSkills().find((s) => s.name === "notes");
    expect(notes?.content).toMatch(/create_note/);
    expect(notes?.content).toMatch(/from:EMAIL OR to:EMAIL/);
    expect(notes?.content).toMatch(/NEVER \*\*update_record\*\*/);
  });
});
