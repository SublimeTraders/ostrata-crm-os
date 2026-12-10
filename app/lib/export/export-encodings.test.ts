import { describe, expect, it } from "vitest";

import {
  DEFAULT_EXPORT_ENCODING,
  EXPORT_ENCODING_OPTIONS,
  normalizeExportEncoding,
} from "@/lib/export/export-encodings";

describe("export encodings", () => {
  it("defaults to utf-8", () => {
    expect(DEFAULT_EXPORT_ENCODING).toBe("utf-8");
    expect(normalizeExportEncoding(undefined)).toBe("utf-8");
    expect(normalizeExportEncoding("invalid")).toBe("utf-8");
  });

  it("lists supported encodings", () => {
    expect(EXPORT_ENCODING_OPTIONS.map((option) => option.id)).toEqual([
      "utf-8",
      "iso-8859-1",
      "windows-1252",
      "utf-16le",
    ]);
  });
});
