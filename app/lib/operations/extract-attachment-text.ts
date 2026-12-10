import mammoth from "mammoth";
import * as XLSX from "xlsx";

import { extractPdfText } from "@/lib/pdf/extract-pdf-text";

export async function extractTextFromAttachmentBytes(
  fileName: string,
  mimeType: string,
  bytes: Uint8Array,
): Promise<string> {
  const lower = fileName.toLowerCase();
  if (mimeType === "application/pdf" || lower.endsWith(".pdf")) {
    return extractPdfText(bytes);
  }
  if (
    mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    lower.endsWith(".docx")
  ) {
    const parsed = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return parsed.value ?? "";
  }
  if (
    mimeType === "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" ||
    mimeType === "application/vnd.ms-excel" ||
    lower.endsWith(".xlsx") ||
    lower.endsWith(".xls") ||
    lower.endsWith(".csv")
  ) {
    const workbook = XLSX.read(Buffer.from(bytes), { type: "buffer", cellDates: false });
    const sheets = workbook.SheetNames.map((sheetName) => {
      const sheet = workbook.Sheets[sheetName];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as unknown[][];
      const serializedRows = rows
        .slice(0, 200)
        .map((row) => row.map((cell) => String(cell ?? "")).join(" | "))
        .join("\n");
      return `# ${sheetName}\n${serializedRows}`;
    });
    return sheets.join("\n\n");
  }
  return "";
}
