import JSZip from "jszip";

import { encodeExportText } from "@/lib/export/encode-export-text";
import type { ExportEncodingId } from "@/lib/export/export-encodings";

export type ExportZipEntry = {
  fileName: string;
  csvText: string;
};

export async function buildExportZip(
  entries: ExportZipEntry[],
  encoding: ExportEncodingId,
): Promise<Buffer> {
  const zip = new JSZip();
  for (const entry of entries) {
    zip.file(entry.fileName, encodeExportText(entry.csvText, encoding));
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}
