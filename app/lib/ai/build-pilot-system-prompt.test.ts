import { describe, expect, it, vi } from "vitest";

import { buildPilotSystemPromptParts } from "@/lib/ai/build-pilot-system-prompt";

vi.mock("@/lib/ai/pilot-schema-context-cache", () => ({
  getCachedPilotSchemaContext: vi.fn().mockResolvedValue("Contacts, Deals"),
}));

vi.mock("@/lib/ai/platform-ai-prompts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/platform-ai-prompts")>()),
  loadPlatformAiPromptOverrides: vi.fn().mockResolvedValue({}),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: vi.fn().mockResolvedValue({
    from: () => ({
      select: () => ({
        eq: () => ({
          eq: () => ({
            maybeSingle: vi.fn().mockResolvedValue({
              data: { first_name: "Test", last_name: "User" },
              error: null,
            }),
          }),
        }),
      }),
    }),
  }),
}));

vi.mock("@/lib/ai/user-context/member-ai-preferences", () => ({
  loadMemberAiPreferences: vi.fn().mockResolvedValue(null),
}));

vi.mock("@/lib/workspace/member-timezone", () => ({
  getResolvedMemberTimezone: vi.fn().mockResolvedValue("Europe/Paris"),
}));

vi.mock("@/lib/ai/pilot-date-context", () => ({
  buildPilotDateContext: vi.fn().mockReturnValue("TODAY is 2026-06-19."),
}));

vi.mock("@/lib/integrations/google/pilot/server", () => ({
  buildPilotGoogleConnectionContext: vi.fn().mockResolvedValue("Google: not connected."),
  PILOT_GOOGLE_RULES: "Google rules",
}));

vi.mock("@/lib/operations/pilot-thread-context", () => ({
  buildThreadContextPrompt: vi.fn().mockReturnValue(""),
}));

const baseInput = {
  organizationId: "org-1",
  userId: "user-1",
  schemas: [],
  thread: { messages: [] },
  userText: "liste mes contacts",
  pilotName: "Pilot",
  attachmentContext: "",
};

describe("buildPilotSystemPromptParts", () => {
  it("mirrors the user's message language with the fr interface as fallback", async () => {
    const parts = await buildPilotSystemPromptParts({
      ...baseInput,
      locale: "fr",
      userText: "j'ai combien de contacts",
    });

    expect(parts.combined).toContain(
      "answer in the language the user's latest message is written in",
    );
    expect(parts.combined).toContain("answer in French — the interface language");
    expect(parts.combined).toContain("## Comportement supplémentaire");
    expect(parts.combined).toContain("## Objets de l'espace de travail");
  });

  it("mirrors the user's message language with the en interface as fallback", async () => {
    const parts = await buildPilotSystemPromptParts({
      ...baseInput,
      locale: "en",
      userText: "list my contacts",
    });

    expect(parts.combined).toContain(
      "answer in the language the user's latest message is written in",
    );
    expect(parts.combined).toContain("answer in English — the interface language");
    expect(parts.combined).toContain("## Additional behavior");
  });

  it("includes platform base, response format, and skill catalog sections", async () => {
    const parts = await buildPilotSystemPromptParts({
      ...baseInput,
      locale: "en",
      userText: "list my contacts",
      toolCatalogSection: "## Tool Catalog\n\ncount_records ✓",
    });

    expect(parts.combined).toContain("Tools first, fewest steps");
    expect(parts.combined).toContain("ask_questions");
    expect(parts.combined).toMatch(/A, B, C, D/);
    expect(parts.combined).toContain("## Tool Catalog");
    expect(parts.combined).toContain("count_records");
    expect(parts.combined).toMatch(/Skill Catalog|Available Skills/i);
    expect(parts.combined).toMatch(/you extract the name/i);
    expect(parts.combined).toContain("do not require a canned phrase");
    expect(parts.combined).toContain("get_record_briefing");
    expect(parts.combined).toMatch(/Never for counts, searches, briefings/);
  });
});
