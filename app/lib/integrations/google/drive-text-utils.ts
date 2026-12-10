export function isPdfMime(mimeType: string, name: string): boolean {
  return mimeType === "application/pdf" || name.toLowerCase().endsWith(".pdf");
}

export function isReadableTextExcerpt(text: string): boolean {
  if (!text.trim()) {
    return false;
  }
  if (text.includes("%PDF-")) {
    return false;
  }
  const nonPrintable = (text.match(/[\x00-\x08\x0E-\x1F]/g) ?? []).length;
  return nonPrintable / text.length < 0.05;
}
