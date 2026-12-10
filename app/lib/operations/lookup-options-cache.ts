import { searchLookupRecordsAction } from "@/app/[locale]/dashboard/operations/actions";

export type LookupOption = { id: string; name: string };

export const LOOKUP_PAGE_SIZE = 5;
const TTL_MS = 45_000;

type CacheEntry = {
  records: LookupOption[];
  hasMore: boolean;
  fetchedAt: number;
};

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<{ records: LookupOption[]; hasMore: boolean }>>();

function cacheKey(targetSchemaId: string, fieldApiName: string | undefined, query?: string) {
  return `${targetSchemaId}\0${fieldApiName ?? ""}\0${query?.trim().toLowerCase() ?? ""}`;
}

export function filterLookupOptions(
  records: LookupOption[],
  query?: string,
): LookupOption[] {
  const needle = query?.trim().toLowerCase() ?? "";
  if (!needle) {
    return records;
  }
  return records.filter((row) => row.name.toLowerCase().includes(needle));
}

export function mergeLookupPage(
  existing: LookupOption[],
  page: LookupOption[],
  offset: number,
): LookupOption[] {
  const prefix = existing.slice(0, Math.max(0, offset));
  const seen = new Set(prefix.map((row) => row.id));
  const next = [...prefix];
  for (const row of page) {
    if (seen.has(row.id)) {
      continue;
    }
    seen.add(row.id);
    next.push(row);
  }
  return next;
}

export function peekLookupPage(input: {
  targetSchemaId: string;
  fieldApiName?: string;
  query?: string;
}): CacheEntry | null {
  return cache.get(cacheKey(input.targetSchemaId, input.fieldApiName, input.query)) ?? null;
}

export function invalidateLookupOptions(targetSchemaId?: string) {
  if (!targetSchemaId) {
    cache.clear();
    return;
  }
  const prefix = `${targetSchemaId}\0`;
  for (const key of [...cache.keys()]) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
    }
  }
}

export function prefetchLookupOptions(input: {
  targetSchemaId: string;
  fieldApiName?: string;
  query?: string;
}) {
  void loadLookupPage({ ...input, offset: 0 });
}

export async function loadLookupPage(input: {
  targetSchemaId: string;
  fieldApiName?: string;
  query?: string;
  offset?: number;
}): Promise<{ records: LookupOption[]; hasMore: boolean }> {
  const offset = Math.max(0, input.offset ?? 0);
  const key = cacheKey(input.targetSchemaId, input.fieldApiName, input.query);
  const entry = cache.get(key);
  const fresh = Boolean(entry && Date.now() - entry.fetchedAt <= TTL_MS);

  if (fresh && entry) {
    const havePage = entry.records.length >= offset + LOOKUP_PAGE_SIZE;
    const exhausted = !entry.hasMore && offset <= entry.records.length;
    if (havePage || exhausted) {
      return { records: entry.records, hasMore: entry.hasMore };
    }
  }

  const inflightKey = `${key}\0${offset}`;
  const existing = inflight.get(inflightKey);
  if (existing) {
    return existing;
  }

  const promise = searchLookupRecordsAction({
    targetSchemaId: input.targetSchemaId,
    query: input.query,
    limit: LOOKUP_PAGE_SIZE,
    offset,
    fieldApiName: input.fieldApiName,
  })
    .then((result) => {
      if (!result.ok) {
        return {
          records: entry?.records ?? [],
          hasMore: entry?.hasMore ?? false,
        };
      }
      const merged =
        offset === 0
          ? result.records
          : mergeLookupPage(entry?.records ?? [], result.records, offset);
      const next = {
        records: merged,
        hasMore: result.hasMore,
        fetchedAt: Date.now(),
      };
      cache.set(key, next);
      return { records: next.records, hasMore: next.hasMore };
    })
    .finally(() => {
      inflight.delete(inflightKey);
    });

  inflight.set(inflightKey, promise);
  return promise;
}
