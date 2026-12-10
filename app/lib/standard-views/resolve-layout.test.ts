import { describe, expect, it } from "vitest";

import type {
  EffectiveStandardViewLayout,
  StandardViewRecord,
  StandardViewStoredFilter,
  StandardViewType,
  StandardViewUserPreferences,
} from "@/lib/standard-views/types";
import { resolveEffectiveLayout } from "@/lib/standard-views/resolve-layout";

describe("resolveEffectiveLayout", () => {
  const baseView: StandardViewRecord = {
    id: "v1",
    organizationId: "o1",
    schemaId: "s1",
    title: "Deals",
    viewType: "kanban",
    allowedTypes: ["list", "kanban"],
    kanbanFieldApiName: "stage",
    columns: ["name", "amount"],
    filters: [],
    searchFields: ["name"],
    isSeeded: true,
    showInOperations: true,
    operationsSortOrder: 0,
    createdBy: null,
    createdAt: "",
    updatedAt: "",
  };

  it("uses view defaults when prefs are null", () => {
    const layout = resolveEffectiveLayout(baseView, null);
    expect(layout.columns).toEqual(["name", "amount"]);
    expect(layout.viewType).toBe("kanban");
  });

  it("applies user column and type overrides", () => {
    const prefs: StandardViewUserPreferences = {
      id: "p1",
      userId: "u1",
      viewId: "v1",
      columns: ["name", "stage"],
      filters: [{ fieldApiName: "stage", matchValues: ["negotiation"] }],
      preferredViewType: "list",
    };
    const layout = resolveEffectiveLayout(baseView, prefs);
    expect(layout.columns).toEqual(["name", "stage"]);
    expect(layout.viewType).toBe("list");
    expect(layout.filters).toHaveLength(1);
  });

  it("falls back when preferred type is not allowed", () => {
    const listOnly: StandardViewRecord = {
      ...baseView,
      viewType: "list",
      allowedTypes: ["list"],
    };
    const prefs: StandardViewUserPreferences = {
      id: "p1",
      userId: "u1",
      viewId: "v1",
      columns: null,
      filters: null,
      preferredViewType: "kanban",
    };
    const layout: EffectiveStandardViewLayout = resolveEffectiveLayout(listOnly, prefs);
    expect(layout.viewType).toBe("list");
  });
});

describe("parseStoredFilters via resolve", () => {
  it("keeps empty filter arrays from view", () => {
    const filters: StandardViewStoredFilter[] = [];
    const layout = resolveEffectiveLayout(
      {
        id: "v1",
        organizationId: "o1",
        schemaId: "s1",
        title: "Companies",
        viewType: "list" as StandardViewType,
        allowedTypes: ["list"],
        kanbanFieldApiName: null,
        columns: ["name"],
        filters,
        searchFields: ["name"],
        isSeeded: true,
        showInOperations: true,
        operationsSortOrder: 0,
        createdBy: null,
        createdAt: "",
        updatedAt: "",
      },
      null,
    );
    expect(layout.filters).toEqual([]);
  });
});
