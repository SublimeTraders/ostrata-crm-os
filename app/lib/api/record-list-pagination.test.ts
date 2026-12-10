import { describe, expect, it } from "vitest";

import {
  normalizeApiRecordListPagination,
  normalizeMcpRecordListPagination,
} from "@/lib/api/record-list-pagination";

describe("record list pagination", () => {
  it("normalizes API limits", () => {
    expect(normalizeApiRecordListPagination({ limit: 200, offset: -5 })).toEqual({
      limit: 100,
      offset: 0,
    });
  });

  it("normalizes MCP limits", () => {
    expect(normalizeMcpRecordListPagination({ limit: 80, offset: 25 })).toEqual({
      limit: 50,
      offset: 25,
    });
  });
});
