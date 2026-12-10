/** postMessage bridge between sandboxed live-view iframe and OSTRATA parent. */

export const LIVE_VIEW_BRIDGE_CHANNEL = "ostrata-live-view-bridge" as const;

export type LiveViewBridgeFetchRecords = {
  type: "fetch_records";
  requestId: string;
  schemaId: string;
  filters?: Record<string, unknown>;
  limit?: number;
};

export type LiveViewBridgeUpdateRecord = {
  type: "update_record";
  requestId: string;
  recordId: string;
  schemaId: string;
  values: Record<string, string>;
};

export type LiveViewBridgeCreateRecord = {
  type: "create_record";
  requestId: string;
  schemaId: string;
  values: Record<string, string>;
};

export type LiveViewBridgeDeleteRecord = {
  type: "delete_record";
  requestId: string;
  recordId: string;
  schemaId: string;
};

export type LiveViewBridgeSearchLookupRecords = {
  type: "search_lookup_records";
  requestId: string;
  targetSchemaId: string;
  query?: string;
  limit?: number;
  offset?: number;
  fieldApiName?: string;
};

export type LiveViewBridgeFetchRelatedRecords = {
  type: "fetch_related_records";
  requestId: string;
  parentRecordId: string;
  parentSchemaId: string;
  childSchemaId: string;
  fieldApiName: string;
  limit?: number;
};

export type LiveViewBridgeComposeEmail = {
  type: "compose_email";
  contactId: string;
  instructions?: string;
  sourceSchemaId?: string;
  sourceRecordId?: string;
};

export type LiveViewBridgeRequest =
  | LiveViewBridgeFetchRecords
  | LiveViewBridgeFetchRelatedRecords
  | LiveViewBridgeSearchLookupRecords
  | LiveViewBridgeUpdateRecord
  | LiveViewBridgeCreateRecord
  | LiveViewBridgeDeleteRecord;

export type LiveViewBridgeResponse = {
  channel: typeof LIVE_VIEW_BRIDGE_CHANNEL;
  requestId: string;
  ok: boolean;
  data?: unknown;
  error?: string;
};

export function isLiveViewBridgeRequest(value: unknown): value is LiveViewBridgeRequest {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  if (record.channel !== LIVE_VIEW_BRIDGE_CHANNEL) return false;
  return (
    record.type === "fetch_records" ||
    record.type === "fetch_related_records" ||
    record.type === "search_lookup_records" ||
    record.type === "update_record" ||
    record.type === "create_record" ||
    record.type === "delete_record"
  );
}

export function buildBridgeResponse(
  requestId: string,
  result: { ok: true; data?: unknown } | { ok: false; error: string },
): LiveViewBridgeResponse {
  return {
    channel: LIVE_VIEW_BRIDGE_CHANNEL,
    requestId,
    ...result,
  };
}
