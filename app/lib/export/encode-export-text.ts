import iconv from "iconv-lite";

import type { ExportEncodingId } from "@/lib/export/export-encodings";

export function encodeExportText(text: string, encoding: ExportEncodingId): Buffer {
  if (encoding === "utf-8") {
    const bom = Buffer.from([0xef, 0xbb, 0xbf]);
    return Buffer.concat([bom, Buffer.from(text, "utf8")]);
  }

  return iconv.encode(text, encoding === "utf-16le" ? "utf16-le" : encoding);
}

export function sanitizeExportCellValue(
  value: string,
  replaceCarriageReturns: boolean,
): string {
  if (!replaceCarriageReturns) {
    return value;
  }
  return value.replace(/\r\n/g, " ").replace(/\r/g, " ").replace(/\n/g, " ");
}
