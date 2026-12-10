import { describe, expect, it, vi } from "vitest";

vi.mock("@/app/[locale]/dashboard/operations/actions", () => ({
  searchLookupRecordsAction: vi.fn(),
}));

import {
  filterLookupOptions,
  LOOKUP_PAGE_SIZE,
  mergeLookupPage,
} from "@/lib/operations/lookup-options-cache";

describe("filterLookupOptions", () => {
  const records = [
    { id: "1", name: "Andrei Stanciulescu" },
    { id: "2", name: "Darren Moon" },
    { id: "3", name: "Elena Stan" },
  ];

  it("returns all rows when the query is empty", () => {
    expect(filterLookupOptions(records)).toEqual(records);
    expect(filterLookupOptions(records, "  ")).toEqual(records);
  });

  it("filters by name case-insensitively", () => {
    expect(filterLookupOptions(records, "dar")).toEqual([
      { id: "2", name: "Darren Moon" },
    ]);
  });
});

describe("mergeLookupPage", () => {
  it("appends the next page without duplicating ids", () => {
    const first = [
      { id: "1", name: "A" },
      { id: "2", name: "B" },
      { id: "3", name: "C" },
      { id: "4", name: "D" },
      { id: "5", name: "E" },
    ];
    const second = [
      { id: "5", name: "E" },
      { id: "6", name: "F" },
      { id: "7", name: "G" },
    ];
    expect(mergeLookupPage(first, second, LOOKUP_PAGE_SIZE)).toEqual([
      ...first,
      { id: "6", name: "F" },
      { id: "7", name: "G" },
    ]);
  });

  it("replaces from offset 0", () => {
    expect(
      mergeLookupPage(
        [{ id: "old", name: "Old" }],
        [{ id: "1", name: "A" }],
        0,
      ),
    ).toEqual([{ id: "1", name: "A" }]);
  });
});
