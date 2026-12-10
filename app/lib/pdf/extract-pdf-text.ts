import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { CanvasFactory } from "pdf-parse/worker";

let pdfWorkerReady: Promise<void> | null = null;

async function ensurePdfWorker(): Promise<void> {
  if (pdfWorkerReady) {
    return pdfWorkerReady;
  }

  pdfWorkerReady = (async () => {
    const { PDFParse } = await import("pdf-parse");
    const require = createRequire(path.join(process.cwd(), "package.json"));
    const workerPath = require.resolve("pdfjs-dist/legacy/build/pdf.worker.mjs");
    PDFParse.setWorker(pathToFileURL(workerPath).href);
  })();

  return pdfWorkerReady;
}

export async function extractPdfText(bytes: Uint8Array): Promise<string> {
  await ensurePdfWorker();
  const { PDFParse } = await import("pdf-parse");
  const parser = new PDFParse({ data: bytes, CanvasFactory });
  try {
    const result = await parser.getText();
    return (result.text ?? "").trim();
  } finally {
    await parser.destroy();
  }
}
