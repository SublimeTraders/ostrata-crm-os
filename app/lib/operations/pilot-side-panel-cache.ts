/** Short-lived in-memory cache for pilot related-list / attachment panels (per tab). */

const TTL_MS = 2 * 60 * 1000;

type Entry<T> = {
  value: T;
  fetchedAt: number;
};

const store = new Map<string, Entry<unknown>>();

export function readPilotPanelCache<T>(key: string): T | null {
  const entry = store.get(key);
  if (!entry) {
    return null;
  }
  if (Date.now() - entry.fetchedAt > TTL_MS) {
    store.delete(key);
    return null;
  }
  return entry.value as T;
}

export function writePilotPanelCache<T>(key: string, value: T) {
  store.set(key, { value, fetchedAt: Date.now() });
}

export function invalidatePilotPanelCache(key: string) {
  store.delete(key);
}

export const pilotPanelCacheKeys = {
  relations(schemaId: string, recordId: string) {
    return `relations:${schemaId}:${recordId}`;
  },
  relatedPanel(
    parentSchemaId: string,
    parentRecordId: string,
    childSchemaId: string,
    fieldApiName: string,
  ) {
    return `related-panel:${parentSchemaId}:${parentRecordId}:${childSchemaId}:${fieldApiName}`;
  },
  attachments(schemaId: string, recordId: string) {
    return `attachments:${schemaId}:${recordId}`;
  },
  attachmentCount(schemaId: string, recordId: string) {
    return `attachments-count:${schemaId}:${recordId}`;
  },
  notes(schemaId: string, recordId: string) {
    return `notes:${schemaId}:${recordId}`;
  },
};
