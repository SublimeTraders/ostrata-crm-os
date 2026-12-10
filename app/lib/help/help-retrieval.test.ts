import { describe, expect, it, vi } from "vitest";

// FR/EN help index build CPU-bound
vi.setConfig({ testTimeout: 15000 });

// Mock knowledge retrieval to return empty arrays immediately
vi.mock("@/lib/pilot/knowledge/retrieve", () => ({
  retrieveKnowledgeChunks: vi.fn(() => Promise.resolve([])),
}));

// Mock Supabase environment to avoid missing env var errors
vi.mock("@/lib/supabase/env", () => ({
  getSupabaseUrl: vi.fn(() => "http://localhost:54321"),
  getSupabaseAnonKey: vi.fn(() => "mock-anon-key"),
  getSupabaseServiceRoleKey: vi.fn(() => "mock-service-role-key"),
}));

// Mock Supabase client to return empty results immediately
vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    rpc: vi.fn(() => Promise.resolve({ data: [], error: null })),
  })),
}));

import { retrieveHelpContext } from "@/lib/help/retrieve-help-context";
import { getHelpSectionByIdForLocale } from "@/lib/help/help-locale";
import { isUnhelpfulGuideAnswer, resolvePinnedGuideSectionIds } from "@/lib/help/resolve-guide-query";
import { retrieveHelpSectionsForQuery } from "@/lib/help/search-registry";
import { matchesHelpQuery } from "@/lib/help/search-utils";

describe("help retrieval", () => {
  it("matches create-contact how-to queries", () => {
    expect(matchesHelpQuery(["Create contact name: Sarah Chen"], "how do i create a contact")).toBe(
      true,
    );
  });

  it("retrieves create-record docs for /guide create contact", () => {
    const sections = retrieveHelpSectionsForQuery("how do i create a contact");
    expect(sections.length).toBeGreaterThan(0);
    expect(
      sections.some(
        (section) =>
          section.id === "operations-create-records" ||
          section.id === "operations-natural-language" ||
          section.id === "operations-commands",
      ),
    ).toBe(true);
  });

  it("retrieves French create-record docs for comment créer un contact", () => {
    const sections = retrieveHelpContext("comment créer un contact", 8, "fr");
    expect(sections.length).toBeGreaterThan(0);
    expect(sections.some((section) => section.id === "operations-create-records")).toBe(true);
    expect(
      sections.some((section) => section.title.toLowerCase().includes("créer")),
    ).toBe(true);
  });

  it("matches invite members on members doc, not threads", () => {
    const membersTerms = [
      "members",
      "invite",
      "invite members",
      "Members",
      "Invite people by email",
    ];
    const threadTerms = [
      "thread",
      "Share — invite colleagues to continue the same conversation",
      "workspace members",
    ];

    expect(matchesHelpQuery(membersTerms, "Invite members")).toBe(true);
    expect(matchesHelpQuery(threadTerms, "Invite members")).toBe(false);
  });

  it("ranks setup-members first for invite members preset", () => {
    const sections = retrieveHelpSectionsForQuery("Invite members");
    expect(sections[0]?.id).toBe("setup-members");
  });

  it("retrieves live views docs for usage questions", () => {
    const sections = retrieveHelpSectionsForQuery("what do i use live views for");
    expect(sections.length).toBeGreaterThan(0);
    expect(sections.some((section) => section.id.startsWith("views-"))).toBe(true);
  });

  it("pins live views section for guide queries", () => {
    expect(resolvePinnedGuideSectionIds("what do i use live views for")).toContain("views-overview");
    const sections = retrieveHelpContext("what do i use live views for");
    expect(sections[0]?.id).toBe("views-overview");
  });

  it("detects unhelpful guide denials", () => {
    expect(
      isUnhelpfulGuideAnswer(
        "I don't currently have the help documentation for Live Views loaded.",
      ),
    ).toBe(true);
    expect(
      isUnhelpfulGuideAnswer("Live views are AI-generated HTML mini-apps over your CRM data."),
    ).toBe(false);
  });

  it("pins claude and mcp guide sections", () => {
    const ids = resolvePinnedGuideSectionIds("how do I connect claude to my crm");
    expect(ids).toContain("personal-mcp");
  });

  it("retrieves personal-mcp docs for claude mcp query", () => {
    const sections = retrieveHelpSectionsForQuery("omk mcp claude cursor connect ai tools", 24);
    expect(sections.some((section) => section.id === "personal-mcp")).toBe(true);
  });

  it("retrieves registry docs for siren enrichment query", () => {
    const sections = retrieveHelpSectionsForQuery("how do I enrich a company from siren registry");
    expect(sections.length).toBeGreaterThan(0);
    expect(
      sections.some(
        (section) =>
          section.id === "integrations-registry" ||
          section.id === "operations-registry-enrichment",
      ),
    ).toBe(true);
  });

  it("pins registry guide sections for bodacc query", () => {
    const ids = resolvePinnedGuideSectionIds("what is bodacc for companies");
    expect(ids).toContain("integrations-registry");
    expect(ids).toContain("operations-registry-enrichment");
  });

  it("retrieves registry create-company docs", () => {
    const sections = retrieveHelpSectionsForQuery("create company with french registry enriched");
    expect(
      sections.some((section) => section.id === "operations-registry-enrichment"),
    ).toBe(true);
    const pinned = resolvePinnedGuideSectionIds("how do I create a company with registry");
    expect(pinned).toContain("operations-registry-enrichment");
  });

  it("provides French help overrides for new registry section ids", () => {
    for (const id of ["integrations-registry", "operations-registry-enrichment"]) {
      const section = getHelpSectionByIdForLocale(id, "fr");
      expect(section).toBeDefined();
      expect(section?.title).toMatch(/registre|Registre|BODACC|enrichissement/i);
    }
  });

  it("retrieves email compose docs for write email queries", () => {
    expect(
      retrieveHelpSectionsForQuery("write email to contact").some(
        (section) => section.id === "operations-email-compose",
      ),
    ).toBe(true);
    expect(
      retrieveHelpContext("rédiger un email", 8, "fr").some(
        (section) => section.id === "operations-email-compose",
      ),
    ).toBe(true);
  });

  it("retrieves record notes docs", () => {
    expect(
      retrieveHelpSectionsForQuery("add a note on a contact").some(
        (section) => section.id === "operations-notes",
      ),
    ).toBe(true);
    expect(
      retrieveHelpContext("ajouter une note sur un contact", 8, "fr").some(
        (section) => section.id === "operations-notes",
      ),
    ).toBe(true);
  });

  it("pins record notes for how-to-use-notes, not the /guide usage page", () => {
    expect(resolvePinnedGuideSectionIds("comment utiliser les notes")).toEqual([
      "operations-notes",
    ]);
    expect(resolvePinnedGuideSectionIds("how to use notes")).toEqual(["operations-notes"]);
    expect(resolvePinnedGuideSectionIds("comment utiliser")[0]).toBe("operations-guide-command");

    const fr = retrieveHelpContext("comment utiliser les notes", 8, "fr");
    expect(fr[0]?.id).toBe("operations-notes");
    expect(fr.some((section) => section.id === "operations-guide-command")).toBe(false);

    const en = retrieveHelpContext("how to use notes", 8, "en");
    expect(en[0]?.id).toBe("operations-notes");
  });

  it("retrieves personal connect docs for French personal email setup", () => {
    const sections = retrieveHelpContext(
      "procedure pour connecter l'email perso dans ostrata",
      8,
      "fr",
    );
    expect(sections.some((section) => section.id === "personal-connect")).toBe(true);
  });
});
