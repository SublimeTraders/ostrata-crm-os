import { describe, expect, it } from "vitest";

import {
  extractWorkspaceEntities,
  primarySearchPhrase,
} from "@/lib/pilot/workspace-context/entity-extract";
import {
  isPlausibleDriveSearchQuery,
  resolveDriveSearchQuery,
  resolveDriveToolQuery,
} from "@/lib/integrations/google/pilot/drive-search";

describe("extractWorkspaceEntities", () => {
  it("extracts Compta from dossier phrasing", () => {
    const entities = extractWorkspaceEntities(
      "summarize everything you know about Compta",
    );
    expect(entities.namedPhrases).toContain("Compta");
    expect(primarySearchPhrase(entities)).toBe("Compta");
  });

  it("extracts Compta from folder-in-drive phrasing", () => {
    const entities = extractWorkspaceEntities("i have a compta folder in drive");
    expect(primarySearchPhrase(entities)).toBe("compta");
  });

  it("extracts ALL-CAPS acronyms for workspace retrieval", () => {
    const entities = extractWorkspaceEntities(
      "j'ai combien de factures MALT sur le drive, donne moi une liste",
    );
    expect(entities.namedPhrases).toContain("MALT");
  });

  it("gates Gmail on entity presence (option B)", () => {
    const noEntity = extractWorkspaceEntities("what's our pipeline looking like?");
    expect(noEntity.includeGmail).toBe(false);

    const withEntity = extractWorkspaceEntities("status of Compta");
    expect(withEntity.includeGmail).toBe(true);
  });

  it("includes Gmail for explicit email tokens", () => {
    const entities = extractWorkspaceEntities("forward this to jane@acme.com");
    expect(entities.includeGmail).toBe(true);
    expect(entities.emailTokens[0]).toMatch(/jane@acme.com/i);
  });
});

describe("resolveDriveSearchQuery (legacy browse/retry helper)", () => {
  it("never uses full dossier sentence as query", () => {
    const query = resolveDriveSearchQuery(
      "summarize everything you know about Compta",
    );
    expect(query).toBe("Compta");
  });

  it("strips i have a from drive folder messages", () => {
    const query = resolveDriveSearchQuery("i have a compta folder in drive");
    expect(query).toBe("compta");
  });

  it("returns undefined for generic drive browse", () => {
    expect(resolveDriveSearchQuery("can you read my google drive?")).toBeUndefined();
  });
});

describe("resolveDriveToolQuery", () => {
  const frenchRequest =
    "j'ai combien de factures MALT sur le drive, donne moi une liste";

  it("uses the LLM query when it is short and distinct", () => {
    const resolved = resolveDriveToolQuery({
      llmQuery: "factures MALT",
      userMessage: frenchRequest,
    });
    expect(resolved).toEqual({ ok: true, query: "factures MALT" });
  });

  it("rejects when the LLM echoes the full user sentence", () => {
    const resolved = resolveDriveToolQuery({
      llmQuery: "j'ai combien de factures MALT sur le",
      userMessage: frenchRequest,
    });
    expect(resolved.ok).toBe(false);
    if (!resolved.ok) {
      expect(resolved.error).toMatch(/short search keywords/i);
    }
  });

  it("allows browse when query is omitted", () => {
    expect(resolveDriveToolQuery({ userMessage: frenchRequest })).toEqual({
      ok: true,
      query: undefined,
    });
  });
});

describe("isPlausibleDriveSearchQuery", () => {
  it("rejects near-full-sentence queries", () => {
    const user =
      "j'ai combien de factures MALT sur le drive, donne moi une liste";
    expect(isPlausibleDriveSearchQuery("j'ai combien de factures MALT sur le", user)).toBe(
      false,
    );
    expect(isPlausibleDriveSearchQuery("factures MALT", user)).toBe(true);
  });
});
