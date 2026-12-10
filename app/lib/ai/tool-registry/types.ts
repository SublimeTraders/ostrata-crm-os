import type { z } from "zod";

import type { AppLocale } from "@/i18n/config";
import type { PilotChatThread, PilotMessageMeta, PilotToolCall } from "@/lib/operations/types";
import type { CustomObjectSchemaListItem } from "@/lib/workspace/custom-object-schemas";

/** Agent run mode — chat streams; proactive uses delivery adapter. */
export type AgentRunMode = "chat" | "proactive";

export type ToolCategory =
  | "meta"
  | "database"
  | "action"
  | "google"
  | "registry"
  | "document"
  | "live_view"
  | "metadata";

/**
 * Minimal shared shape of PilotToolRunState (lib/ai/pilot-tools.ts) needed by
 * registry write/aggregate executors. Kept separate (not imported from
 * pilot-tools.ts) to avoid a circular dependency — pilot-tools.ts imports
 * ToolRegistryContext from this file.
 */
export type ToolRunState = {
  toolCalls: { name: string; status: "done" }[];
  meta?: PilotMessageMeta;
  /** Authoritative assistant line from the best search_records call. */
  searchResultMessage?: string;
  /** Highest record count stored from search_records this turn. */
  bestSearchCount?: number;
  /** Authoritative assistant line from count_records (exact SQL total). */
  countResultMessage?: string;
  /** Per-object totals accumulated this turn (multi count_* → summed message). */
  countResults?: Array<{
    objectLabel: string;
    count: number;
    truncated?: boolean;
  }>;
  /** Authoritative assistant line from report/dashboard tools. */
  reportResultMessage?: string;
  /** Authoritative assistant line from create/update/delete tools. */
  writeResultMessage?: string;
  /** Authoritative assistant line from list_gmail_messages. */
  gmailResultMessage?: string;
  /** Authoritative assistant line from search_google_drive. */
  driveResultMessage?: string;
  /** Authoritative assistant line from registry tools. */
  registryResultMessage?: string;
  /** True only when a record write succeeded this turn. */
  writeSucceeded?: boolean;
};

export type ToolRegistryContext = {
  organizationId: string;
  userId: string;
  schemas: CustomObjectSchemaListItem[];
  /** All schemas (incl. those without list permission) for relation resolution. */
  allSchemas?: CustomObjectSchemaListItem[];
  locale: AppLocale;
  /** Reply language for tool-authored copy (fr/en). Falls back to locale + message detect. */
  replyLanguage?: string | null;
  mode: AgentRunMode;
  canCreate: boolean;
  canUpdate: boolean;
  canDelete: boolean;
  userMessage?: string;
  thread?: Pick<PilotChatThread, "messages">;
  pilotModel?: string | null;
  googleDriveConnected?: boolean;
  registryEnabled?: boolean;
  liveViewModel?: string | null;
  liveViewModelMode?: string | null;
  sourceThreadId?: string | null;
  /** When proactive, prefer read-only CRM tools. */
  allowWrites?: boolean;
  /** Shared run-state bag (meta, result messages) mirrored back to the caller's turn. */
  runState?: ToolRunState;
};

export type ToolExecuteResult = {
  ok: boolean;
  /** Compact text/JSON for the model. */
  result: unknown;
  /** Optional UI meta for Operations chat cards. */
  meta?: PilotMessageMeta | null;
  /** Human-facing message for chat when tools drive the reply. */
  userMessage?: string;
  error?: string;
};

export type ToolIndexEntry = {
  name: string;
  category: ToolCategory;
  description: string;
  /** Short label for step UI (Thought / Learned / Ran). */
  displayLabel: string;
  /** Object apiName when this is a per-object CRM tool. */
  objectApiName?: string;
  /** Whether the tool mutates data. */
  isWrite: boolean;
  /** Zod schema for learn_tools / execute_tool validation. */
  inputSchema: z.ZodType;
  /** Provider JSON schema shown to the model instead of `inputSchema` (integration tools). */
  modelInputJsonSchema?: Record<string, unknown> | null;
  /**
   * Not sent to the model up front — discovered on demand via the tool search
   * tool. Large integration catalogs (Composio) would otherwise dominate every step.
   */
  deferred?: boolean;
  execute: (
    ctx: ToolRegistryContext,
    args: unknown,
  ) => Promise<ToolExecuteResult>;
};

export type ToolRegistry = {
  /** All discoverable tools (permission-filtered). */
  entries: Map<string, ToolIndexEntry>;
  /** Names the model may call directly without learn_tools. */
  preloadedNames: string[];
  /** Catalog text for system prompt (index only, not full schemas). */
  catalogSection: string;
};

export type AgentStepEvent =
  | { type: "thought"; label: string }
  | { type: "loaded_skill"; skillNames: string[] }
  | { type: "learned_tools"; toolNames: string[] }
  | { type: "ran_tool"; toolName: string; displayLabel: string }
  | { type: "text_delta"; text: string }
  | { type: "done"; toolCalls: PilotToolCall[] };
