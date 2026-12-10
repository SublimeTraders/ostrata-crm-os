const DRIVE_FOLDER_ID = /^[A-Za-z0-9_-]{10,128}$/;

/** Escape a value embedded in a Google Drive `q` single-quoted string. */
export function escapeDriveQueryValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

export function isSafeDriveFolderId(folderId: string): boolean {
  return folderId === "root" || DRIVE_FOLDER_ID.test(folderId);
}

export function buildComposioDriveSearchQuery(input: {
  query?: string;
  folderId?: string;
}): { ok: true; q: string } | { ok: false; error: string } {
  const qParts = ["trashed = false"];
  const folderId = input.folderId?.trim();
  if (folderId) {
    if (!isSafeDriveFolderId(folderId)) {
      return { ok: false, error: "Invalid Drive folder id." };
    }
    qParts.push(`'${folderId}' in parents`);
  }
  const query = input.query?.trim();
  if (query) {
    const term = escapeDriveQueryValue(query);
    qParts.push(`(fullText contains '${term}' or name contains '${term}')`);
  }
  return { ok: true, q: qParts.join(" and ") };
}
