import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/pilot/knowledge/retrieve", () => ({
  retrieveKnowledgeChunks: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/lib/integrations/google/google-drive-client", () => ({
  searchWorkspaceGoogleDrive: vi.fn().mockResolvedValue({ ok: false, error: "Drive not connected" }),
}));

vi.mock("@/lib/supabase/env", () => ({
  getSupabaseUrl: vi.fn(() => "http://localhost:54321"),
  getSupabaseAnonKey: vi.fn(() => "mock-anon-key"),
  getSupabaseServiceRoleKey: vi.fn(() => "mock-service-role-key"),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(() => ({
    rpc: vi.fn().mockResolvedValue({ data: [], error: null }),
  })),
}));

import {
  buildEmailComposeReferenceQuery,
  retrieveEmailComposeReferenceContext,
} from "@/lib/ai/email-compose-reference-context";
import { retrieveHelpContext } from "@/lib/help/retrieve-help-context";

describe("email compose reference context", () => {
  it("builds query from instructions, not only contact name", () => {
    expect(
      buildEmailComposeReferenceQuery({
        instructions: "procedure pour connecter l'email perso dans ostrata",
        contactName: "Andrei Stanciulescu",
      }),
    ).toBe("procedure pour connecter l'email perso dans ostrata");
  });

  it("retrieves personal connect help for French Gmail setup instructions", () => {
    const sections = retrieveHelpContext(
      "procedure pour connecter l'email perso dans ostrata",
      8,
      "fr",
    );
    expect(sections.some((section) => section.id === "personal-connect")).toBe(true);
  });

  it("includes OSTRATA help section in reference prompt", async () => {
    const prompt = await retrieveEmailComposeReferenceContext({
      organizationId: "00000000-0000-0000-0000-000000000000",
      locale: "fr",
      instructions: "procedure pour connecter l'email perso dans ostrata",
      contactName: "Andrei Stanciulescu",
      driveConnected: false,
    });
    expect(prompt).toContain("Documentation OSTRATA");
    expect(prompt.toLowerCase()).toMatch(/connecter|gmail|calendar/);
  });
});
