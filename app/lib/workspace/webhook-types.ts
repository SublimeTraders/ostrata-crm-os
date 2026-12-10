export type WebhookAuthMode = "header" | "basic" | "hmac";

export type WebhookRecordEvent = "created" | "updated" | "deleted";

export type WebhookEventSource =
  | "operations"
  | "api"
  | "mcp"
  | "pilot"
  | "import"
  | "web_form"
  | "live_view"
  | "inbound"
  | "test";

export type WebhookDeliveryDirection = "outbound" | "inbound";

export type WebhookDeliveryStatus = "pending" | "success" | "failed";

export type InboundWebhookAction = "create" | "update" | "upsert";

export type InboundActionResult = "created" | "updated" | "skipped" | "failed";

export type WebhookFieldMapping = Record<string, string>;

export const DEFAULT_WEBHOOK_HEADER_NAME = "X-OSTRATA-Webhook-Key";

export const WEBHOOK_USER_AGENT = "OSTRATA-Webhooks/1.0";
