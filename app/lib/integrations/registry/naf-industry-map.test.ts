import { describe, expect, it } from "vitest";

import {
  industryApiNameFromNaf,
  isStandardIndustryApiName,
  nafSectionFromCode,
  NAF_SECTION_TO_INDUSTRY,
  STANDARD_INDUSTRY_API_NAMES,
} from "./naf-industry-map";

describe("naf industry map", () => {
  it("maps NAF division codes to section letters", () => {
    expect(nafSectionFromCode("62.02A")).toBe("J");
    expect(nafSectionFromCode("J")).toBe("J");
    expect(nafSectionFromCode("01.11Z")).toBe("A");
  });

  it("maps section letters to standard industry apiNames", () => {
    expect(industryApiNameFromNaf("J")).toBe("software_technology");
    expect(industryApiNameFromNaf("62.02A")).toBe("software_technology");
    expect(industryApiNameFromNaf("64.19Z")).toBe("financial_services");
    expect(industryApiNameFromNaf("86.10Z")).toBe("healthcare_life_sciences");
  });

  it("covers every NAF section with a standard industry option", () => {
    for (const section of Object.keys(NAF_SECTION_TO_INDUSTRY)) {
      const apiName = NAF_SECTION_TO_INDUSTRY[section]!;
      expect(isStandardIndustryApiName(apiName)).toBe(true);
      expect(STANDARD_INDUSTRY_API_NAMES).toContain(apiName);
    }
  });

  it("returns null for unknown codes", () => {
    expect(industryApiNameFromNaf("")).toBeNull();
    expect(industryApiNameFromNaf("ZZZ")).toBeNull();
  });
});
