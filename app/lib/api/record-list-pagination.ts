import { API_LIST_LIMITS, MCP_SEARCH_LIMITS } from "@/lib/operations/pilot-search-config";

export type RecordListPagination = {
  limit: number;
  offset: number;
};

export function normalizeRecordListPagination(input: {
  limit?: number | null;
  offset?: number | null;
  defaultLimit: number;
  maxLimit: number;
  maxOffset: number;
}): RecordListPagination {
  const limit = Math.min(
    Math.max(input.limit ?? input.defaultLimit, 1),
    input.maxLimit,
  );
  const offset = Math.min(Math.max(input.offset ?? 0, 0), input.maxOffset);
  return { limit, offset };
}

export function normalizeApiRecordListPagination(input: {
  limit?: number | null;
  offset?: number | null;
}): RecordListPagination {
  return normalizeRecordListPagination({
    ...input,
    defaultLimit: API_LIST_LIMITS.defaultLimit,
    maxLimit: API_LIST_LIMITS.maxLimit,
    maxOffset: API_LIST_LIMITS.maxOffset,
  });
}

export function normalizeMcpRecordListPagination(input: {
  limit?: number | null;
  offset?: number | null;
}): RecordListPagination {
  return normalizeRecordListPagination({
    ...input,
    defaultLimit: MCP_SEARCH_LIMITS.defaultLimit,
    maxLimit: MCP_SEARCH_LIMITS.maxLimit,
    maxOffset: MCP_SEARCH_LIMITS.maxOffset,
  });
}

export function parseOptionalQueryInt(value: string | null): number | undefined {
  if (value == null || value.trim() === "") return undefined;
  const parsed = parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
}
