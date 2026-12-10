import * as XLSX from "xlsx";

import {
  IMPORT_MAX_FILE_BYTES,
  IMPORT_MAX_ROWS,
  type ParsedImportFile,
} from "@/lib/import/types";

function cellToString(value: unknown): string {
  if (value == null) {
    return "";
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  return String(value).trim();
}

export function parseImportFileBuffer(
  buffer: ArrayBuffer,
  fileName: string,
): { ok: true; data: ParsedImportFile } | { ok: false; error: string } {
  if (buffer.byteLength > IMPORT_MAX_FILE_BYTES) {
    return {
      ok: false,
      error: `File exceeds the ${Math.round(IMPORT_MAX_FILE_BYTES / (1024 * 1024))} MB limit.`,
    };
  }

  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: "array", cellDates: true });
  } catch {
    return { ok: false, error: "Could not read the file. Use a valid CSV or Excel workbook." };
  }

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    return { ok: false, error: "The file has no worksheets." };
  }

  const sheet = workbook.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: "",
    raw: false,
  }) as unknown[][];

  if (matrix.length < 2) {
    return { ok: false, error: "The file must include a header row and at least one data row." };
  }

  const headerRow = matrix[0] ?? [];
  const headers = headerRow
    .map((cell) => cellToString(cell))
    .map((header, index) => header || `Column ${index + 1}`);

  const uniqueHeaders = new Set(headers);
  if (uniqueHeaders.size !== headers.length) {
    return { ok: false, error: "Column headers must be unique." };
  }

  const rows: Record<string, string>[] = [];
  for (let rowIndex = 1; rowIndex < matrix.length; rowIndex += 1) {
    const cells = matrix[rowIndex] ?? [];
    const hasValue = cells.some((cell) => cellToString(cell) !== "");
    if (!hasValue) {
      continue;
    }

    const row: Record<string, string> = {};
    for (let colIndex = 0; colIndex < headers.length; colIndex += 1) {
      row[headers[colIndex]!] = cellToString(cells[colIndex]);
    }
    rows.push(row);

    if (rows.length > IMPORT_MAX_ROWS) {
      return {
        ok: false,
        error: `Import is limited to ${IMPORT_MAX_ROWS.toLocaleString()} data rows.`,
      };
    }
  }

  if (rows.length === 0) {
    return { ok: false, error: "No data rows found after the header." };
  }

  return {
    ok: true,
    data: {
      fileName,
      headers,
      rows,
    },
  };
}
