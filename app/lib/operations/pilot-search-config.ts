/**
 * Pilot search limits — tune here before moving filters to Postgres (full-text / RPC).
 * Cross-schema search uses in-memory filtering after bounded fetches per object type.
 */
export const PILOT_SEARCH_LIMITS = {
  /** Max cards shown in one combined list. */
  globalDisplayLimit: 25,
  /**
   * Rows loaded per object type when post-filters (text, picklist, date, etc.) apply.
   * Aligned with CRM standard-view scan so older overdue tasks are not missed.
   */
  perSchemaFilteredFetch: 500,
  /** Rows loaded per type for unfiltered browse (rare; cross-schema “show everything”). */
  perSchemaBrowseFetch: 15,
} as const;

/** Shared list/search pagination caps (REST + MCP + Pilot). */
export const RECORD_LIST_LIMITS = {
  maxOffset: 10_000,
  /** Max rows scanned per object when filters need in-memory matching. */
  maxScanRows: 500,
  /** Per-type fetch cap for cross-schema pagination. */
  crossSchemaMaxPerType: 100,
} as const;

/** MCP search_records pagination limits. */
export const MCP_SEARCH_LIMITS = {
  defaultLimit: 25,
  maxLimit: 50,
  maxOffset: RECORD_LIST_LIMITS.maxOffset,
  maxScanRows: RECORD_LIST_LIMITS.maxScanRows,
  crossSchemaMaxPerType: RECORD_LIST_LIMITS.crossSchemaMaxPerType,
} as const;

/** REST GET …/records pagination limits. */
export const API_LIST_LIMITS = {
  defaultLimit: 25,
  maxLimit: 100,
  maxOffset: RECORD_LIST_LIMITS.maxOffset,
  maxScanRows: RECORD_LIST_LIMITS.maxScanRows,
} as const;

/** Reserved for a future `search_records` RPC / tsvector path — not wired yet. */
export type PilotSearchBackend = "memory" | "postgres_fulltext";

export const PILOT_SEARCH_BACKEND: PilotSearchBackend = "memory";
