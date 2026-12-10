import { describe, expect, it } from "vitest";

import { buildEnrichmentDiff, patchFromDiffFields } from "./diff-builder";

describe("buildEnrichmentDiff", () => {
  it("applies incoming values for empty fields", () => {
    const diff = buildEnrichmentDiff({}, { siren: "552100554", name: "BNP" }, {});
    expect(diff.applied).toHaveLength(2);
    expect(diff.pending).toHaveLength(0);
    expect(diff.skipped).toHaveLength(0);
  });

  it("skips unchanged values", () => {
    const diff = buildEnrichmentDiff(
      { siren: "552100554" },
      { siren: "552100554", legal_form: "SAS" },
      { siren: "registry" },
    );
    expect(diff.skipped.map((field) => field.fieldApiName)).toEqual(["siren"]);
    expect(diff.applied.map((field) => field.fieldApiName)).toEqual(["legal_form"]);
  });

  it("defers manual fields with existing values to pending", () => {
    const diff = buildEnrichmentDiff(
      { industry: "software_technology" },
      { industry: "financial_services" },
      { industry: "manual" },
    );
    expect(diff.pending).toHaveLength(1);
    expect(diff.pending[0]?.fieldApiName).toBe("industry");
    expect(diff.applied).toHaveLength(0);
  });

  it("overwrites registry-sourced fields", () => {
    const diff = buildEnrichmentDiff(
      { employee_count: "50" },
      { employee_count: "75" },
      { employee_count: "registry" },
    );
    expect(diff.applied).toHaveLength(1);
    expect(diff.pending).toHaveLength(0);
  });
});

describe("patchFromDiffFields", () => {
  it("builds a patch object from diff entries", () => {
    const patch = patchFromDiffFields([
      { fieldApiName: "siren", current: null, incoming: "552100554" },
      { fieldApiName: "name", current: "Old", incoming: "New" },
    ]);
    expect(patch).toEqual({ siren: "552100554", name: "New" });
  });
});
