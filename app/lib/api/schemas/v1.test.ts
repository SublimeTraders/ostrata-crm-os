import { describe, expect, it } from "vitest";

import { normalizeIncomingFieldBody } from "./normalize-field-body";
import { createFieldBodySchema } from "./v1";

describe("normalizeIncomingFieldBody", () => {
  it("maps nested lookup to lookupTargetObjectApiName", () => {
    const normalized = normalizeIncomingFieldBody({
      name: "Dealer",
      apiName: "dealer",
      type: "lookup",
      lookup: { targetObjectApiName: "companies" },
    }) as Record<string, unknown>;

    expect(normalized.lookupTargetObjectApiName).toBe("companies");
    expect(normalized.lookup).toBeUndefined();
  });

  it("maps options.name to selectOptions.label", () => {
    const normalized = normalizeIncomingFieldBody({
      name: "Status",
      apiName: "statut",
      type: "select",
      options: [{ name: "Stock neuf", apiName: "stock_neuf" }],
    }) as Record<string, unknown>;

    expect(normalized.selectOptions).toEqual([
      { label: "Stock neuf", apiName: "stock_neuf" },
    ]);
    expect(normalized.options).toBeUndefined();
  });

  it("keeps REST selectOptions with label", () => {
    const normalized = normalizeIncomingFieldBody({
      name: "Status",
      type: "select",
      selectOptions: [{ label: "Open", apiName: "open" }],
    }) as Record<string, unknown>;

    expect(normalized.selectOptions).toEqual([{ label: "Open", apiName: "open" }]);
  });
});

describe("createFieldBodySchema", () => {
  it("accepts MCP nested lookup after preprocess", () => {
    const parsed = createFieldBodySchema.safeParse({
      name: "Dealer",
      apiName: "dealer",
      type: "lookup",
      lookup: { targetObjectApiName: "companies" },
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.lookupTargetObjectApiName).toBe("companies");
    }
  });

  it("accepts MCP options with name alias", () => {
    const parsed = createFieldBodySchema.safeParse({
      name: "Statut",
      apiName: "statut",
      type: "select",
      options: [{ name: "Stock neuf", apiName: "stock_neuf" }],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.selectOptions).toEqual([
        { label: "Stock neuf", apiName: "stock_neuf" },
      ]);
    }
  });

  it("accepts MCP options with label from describe_object", () => {
    const parsed = createFieldBodySchema.safeParse({
      name: "Statut",
      apiName: "statut",
      type: "select",
      options: [{ label: "Stock neuf", apiName: "stock_neuf" }],
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.selectOptions).toEqual([
        { label: "Stock neuf", apiName: "stock_neuf" },
      ]);
    }
  });

  it("still accepts flat REST lookupTargetObjectApiName", () => {
    const parsed = createFieldBodySchema.safeParse({
      name: "Dealer",
      type: "lookup",
      lookupTargetObjectApiName: "companies",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.lookupTargetObjectApiName).toBe("companies");
    }
  });
});
