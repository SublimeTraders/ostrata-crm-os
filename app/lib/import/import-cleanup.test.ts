import { describe, expect, it } from "vitest";

import {
  canDeleteImportJob,
  isAbandonedImportJob,
} from "@/lib/import/types";

describe("import job cleanup helpers", () => {
  it("allows delete except running and pending", () => {
    expect(canDeleteImportJob("draft")).toBe(true);
    expect(canDeleteImportJob("validated")).toBe(true);
    expect(canDeleteImportJob("succeeded")).toBe(true);
    expect(canDeleteImportJob("failed")).toBe(true);
    expect(canDeleteImportJob("running")).toBe(false);
    expect(canDeleteImportJob("pending")).toBe(false);
  });

  it("treats draft and validated as abandoned", () => {
    expect(isAbandonedImportJob("draft")).toBe(true);
    expect(isAbandonedImportJob("validated")).toBe(true);
    expect(isAbandonedImportJob("succeeded")).toBe(false);
  });
});
