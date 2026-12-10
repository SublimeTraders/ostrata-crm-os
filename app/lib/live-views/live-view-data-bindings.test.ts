import { describe, expect, it } from "vitest";

import {
  finalizeLiveViewHtml,
  repairLiveViewSchemaIds,
  resolveRepairSchemaIds,
} from "@/lib/live-views/live-view-data-bindings";

describe("repairLiveViewSchemaIds", () => {
  const validId = "bd9562bf-a6c6-4ed4-91c4-3979df7fca76";
  const hallucinatedId = "2094e3ca-ad34-4a6f-b7d2-e6bc47dacbfb";

  it("replaces unknown schema ids when the view has one schema", () => {
    const html = `<button data-create-record data-schema-id="${hallucinatedId}">Créer</button>`;
    const repaired = repairLiveViewSchemaIds(html, [validId]);
    expect(repaired).toContain(`data-schema-id="${validId}"`);
    expect(repaired).not.toContain(hallucinatedId);
  });

  it("leaves known schema ids unchanged", () => {
    const html = `<div data-schema-id="${validId}"></div>`;
    expect(repairLiveViewSchemaIds(html, [validId])).toBe(html);
  });

  it("does not rewrite when multiple schemas are in scope", () => {
    const html = `<button data-schema-id="${hallucinatedId}"></button>`;
    expect(repairLiveViewSchemaIds(html, [validId, hallucinatedId])).toBe(html);
  });
});

describe("resolveRepairSchemaIds", () => {
  it("prefers a single view context schema over broader target scope", () => {
    expect(
      resolveRepairSchemaIds({
        contextSchemaIds: ["context-id"],
        targetSchemaIds: ["context-id", "other-id"],
      }),
    ).toEqual(["context-id"]);
  });
});

describe("finalizeLiveViewHtml", () => {
  it("applies schema repair after binding normalization", () => {
    const validId = "bd9562bf-a6c6-4ed4-91c4-3979df7fca76";
    const html = `<button data-create-record data-schema-id="2094e3ca-ad34-4a6f-b7d2-e6bc47dacbfb"></button>`;
    const out = finalizeLiveViewHtml(html, [validId]);
    expect(out).toContain(`data-schema-id="${validId}"`);
  });
});
