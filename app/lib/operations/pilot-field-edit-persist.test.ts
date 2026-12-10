import { describe, expect, it } from "vitest";

import { shouldPersistFieldEdit } from "@/lib/operations/pilot-field-edit-persist";

describe("shouldPersistFieldEdit", () => {
  it("returns false when there is no edit snapshot", () => {
    expect(shouldPersistFieldEdit({ title: "A" }, null)).toBe(false);
  });

  it("returns false when draft matches snapshot", () => {
    const draft = { title: "A", name: "B" };
    expect(shouldPersistFieldEdit(draft, JSON.stringify(draft))).toBe(false);
  });

  it("returns true when draft differs from snapshot", () => {
    const snapshot = JSON.stringify({ title: "A" });
    expect(shouldPersistFieldEdit({ title: "B" }, snapshot)).toBe(true);
  });
});
