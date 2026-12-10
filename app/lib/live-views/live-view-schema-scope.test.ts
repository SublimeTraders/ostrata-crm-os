import { describe, expect, it } from "vitest";

import { resolveSchemasForLiveView } from "@/lib/live-views/live-view-schema-scope";
import { stripViewCommandNoise } from "@/lib/operations/object-hint-locale";
import { makeTestCustomObjectSchema } from "@/lib/test-fixtures/workspace";

const schemas = [
  makeTestCustomObjectSchema({
    id: "deals-id",
    name: "Deals",
    apiName: "deals",
  }),
  makeTestCustomObjectSchema({
    id: "contacts-id",
    name: "Contacts",
    apiName: "contacts",
  }),
];

describe("stripViewCommandNoise", () => {
  it("strips French view creation phrasing down to object hint", () => {
    expect(
      stripViewCommandNoise("cree une vue liste et kanban pour mes affaires"),
    ).toBe("affaires");
  });

  it("extracts opportunités from kanban + list combo phrasing", () => {
    expect(
      stripViewCommandNoise(
        "cree moi une vue kanban et une liste pour mes opportunités",
      ),
    ).toBe("opportunités");
  });
});

describe("resolveSchemasForLiveView", () => {
  it("resolves mes affaires to Deals for French live view prompts", () => {
    const resolved = resolveSchemasForLiveView(
      schemas,
      { prompt: "cree une vue liste et kanban pour mes affaires" },
      "cree une vue liste et kanban pour mes affaires",
      "fr",
    );
    expect("error" in resolved).toBe(false);
    if (!("error" in resolved)) {
      expect(resolved[0]?.apiName).toBe("deals");
    }
  });

  it("resolves mes opportunités to Deals for French live view prompts", () => {
    const resolved = resolveSchemasForLiveView(
      schemas,
      {
        prompt: "cree moi une vue kanban et une liste pour mes opportunités",
      },
      "cree moi une vue kanban et une liste pour mes opportunités",
      "fr",
    );
    expect("error" in resolved).toBe(false);
    if (!("error" in resolved)) {
      expect(resolved[0]?.apiName).toBe("deals");
    }
  });

  it("returns French error when object cannot be inferred", () => {
    const resolved = resolveSchemasForLiveView(
      schemas,
      { prompt: "cree une vue kanban" },
      "cree une vue kanban",
      "fr",
    );
    expect("error" in resolved).toBe(true);
    if ("error" in resolved) {
      expect(resolved.error).toContain("Je n'ai pas pu identifier");
    }
  });
});
