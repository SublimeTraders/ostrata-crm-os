import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";

import { parseImportFileBuffer } from "@/lib/import/parse-file";

describe("parseImportFileBuffer", () => {
  it("parses csv content with headers and rows", () => {
    const csv = "first_name,last_name,email\nAda,Lovelace,ada@example.com\n";
    const buffer = new TextEncoder().encode(csv).buffer;

    const result = parseImportFileBuffer(buffer, "contacts.csv");
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.data.headers).toEqual(["first_name", "last_name", "email"]);
    expect(result.data.rows).toHaveLength(1);
    expect(result.data.rows[0]).toEqual({
      first_name: "Ada",
      last_name: "Lovelace",
      email: "ada@example.com",
    });
  });

  it("parses xlsx workbooks", () => {
    const sheet = XLSX.utils.aoa_to_sheet([
      ["Name", "Email"],
      ["Acme", "ops@acme.test"],
    ]);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, sheet, "Sheet1");
    const buffer = XLSX.write(workbook, { type: "array", bookType: "xlsx" });

    const result = parseImportFileBuffer(buffer, "companies.xlsx");
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.data.rows[0]?.Name).toBe("Acme");
    expect(result.data.rows[0]?.Email).toBe("ops@acme.test");
  });
});
