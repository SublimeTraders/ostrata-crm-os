import { createOpenAI } from "@ai-sdk/openai";
import type { FetchFunction } from "@ai-sdk/provider-utils";
import { Agent } from "undici";

/** International DashScope endpoint (Singapore). */
export const QWEN_INTL_BASE_URL =
  "https://dashscope-intl.aliyuncs.com/compatible-mode/v1";

/** @deprecated Use QWEN_INTL_BASE_URL */
export const QWEN_DEFAULT_BASE_URL = QWEN_INTL_BASE_URL;

export const QWEN_REGION_BASE_URLS = {
  intl: QWEN_INTL_BASE_URL,
  us: "https://dashscope-us.aliyuncs.com/compatible-mode/v1",
  cn: "https://dashscope.aliyuncs.com/compatible-mode/v1",
} as const;

export type DashScopeRegion = keyof typeof QWEN_REGION_BASE_URLS;

export function buildDashScopeEuBaseUrl(workspaceId: string): string {
  const id = workspaceId.trim().replace(/^https?:\/\//, "").split(".")[0]!;
  return `https://${id}.eu-central-1.maas.aliyuncs.com/compatible-mode/v1`;
}

const DEFAULT_CONNECT_TIMEOUT_MS = 60_000;
const DEFAULT_HEADERS_TIMEOUT_MS = 300_000;
const DEFAULT_BODY_TIMEOUT_MS = 300_000;

let dashScopeAgent: Agent | undefined;

function getDashScopeAgent(): Agent {
  if (!dashScopeAgent) {
    const connectTimeout = Number.parseInt(
      process.env.DASHSCOPE_CONNECT_TIMEOUT_MS ?? "",
      10,
    );
    dashScopeAgent = new Agent({
      connectTimeout: Number.isFinite(connectTimeout)
        ? connectTimeout
        : DEFAULT_CONNECT_TIMEOUT_MS,
      headersTimeout: DEFAULT_HEADERS_TIMEOUT_MS,
      bodyTimeout: DEFAULT_BODY_TIMEOUT_MS,
    });
  }
  return dashScopeAgent;
}

/**
 * DashScope API key. Accepts Alibaba's standard name or QWEN_API_KEY for convenience.
 */
export function getQwenApiKey(): string | undefined {
  const key =
    process.env.DASHSCOPE_API_KEY?.trim() ||
    process.env.QWEN_API_KEY?.trim();
  return key || undefined;
}

export function isDashScopeEuRegion(): boolean {
  const region = process.env.DASHSCOPE_REGION?.trim().toLowerCase();
  return region === "eu" || region === "europe" || region === "frankfurt";
}

export function getDashScopeRegion(): DashScopeRegion | null {
  const region = process.env.DASHSCOPE_REGION?.trim().toLowerCase();
  if (region === "intl" || region === "international" || region === "sg") {
    return "intl";
  }
  if (region === "us" || region === "usa" || region === "virginia") {
    return "us";
  }
  if (region === "cn" || region === "china" || region === "beijing") {
    return "cn";
  }
  return null;
}

export function getQwenBaseUrl(): string {
  const explicit = process.env.QWEN_BASE_URL?.trim();
  if (explicit) return explicit;

  if (isDashScopeEuRegion()) {
    const workspaceId = process.env.DASHSCOPE_WORKSPACE_ID?.trim();
    if (!workspaceId) {
      throw new Error(
        "DASHSCOPE_WORKSPACE_ID is required when DASHSCOPE_REGION=eu (from Model Studio → API key details).",
      );
    }
    return buildDashScopeEuBaseUrl(workspaceId);
  }

  const region = getDashScopeRegion();
  if (region) return QWEN_REGION_BASE_URLS[region];

  return QWEN_INTL_BASE_URL;
}

/** Turn AI SDK / fetch failures into actionable DashScope guidance. */
export function formatDashScopeFetchError(error: unknown): string {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "Unknown DashScope error";

  const isConnectFailure =
    message.includes("Connect Timeout") ||
    message.includes("Cannot connect to API") ||
    message.includes("fetch failed");

  if (!isConnectFailure) {
    return message;
  }

  let baseUrl = "(unknown)";
  try {
    baseUrl = getQwenBaseUrl();
  } catch {
    // getQwenBaseUrl may throw when EU workspace id is missing.
  }

  const hints: string[] = [
    `DashScope endpoint ${baseUrl} is unreachable from this server (connect timeout).`,
  ];

  if (isDashScopeEuRegion()) {
    hints.push(
      "Verify DASHSCOPE_WORKSPACE_ID and that DASHSCOPE_API_KEY is the EU-region key from Model Studio.",
    );
  } else if (getDashScopeRegion() === "intl" || !process.env.DASHSCOPE_REGION?.trim()) {
    hints.push(
      "If Singapore is blocked, use DASHSCOPE_REGION=eu with DASHSCOPE_WORKSPACE_ID + EU key, or DASHSCOPE_REGION=us with a US key (keys are region-specific).",
    );
  }

  hints.push(
    "You can also set QWEN_BASE_URL to a reachable regional compatible-mode URL.",
  );

  return `${hints.join(" ")} Original error: ${message}`;
}

type DashScopeChatMessage = {
  role?: string;
  content?: unknown;
  tool_calls?: Array<{
    id?: string;
    type?: string;
    function?: { name?: string; arguments?: unknown };
  }>;
};

/** DashScope rejects tool calls unless function.arguments is valid JSON (often `{}`). */
function normalizeDashScopeToolArguments(argumentsValue: unknown): string {
  if (argumentsValue === undefined || argumentsValue === null) {
    return "{}";
  }
  if (typeof argumentsValue === "object") {
    return JSON.stringify(argumentsValue);
  }
  if (typeof argumentsValue !== "string") {
    return "{}";
  }
  const trimmed = argumentsValue.trim();
  if (!trimmed) {
    return "{}";
  }
  try {
    JSON.parse(trimmed);
    return trimmed;
  } catch {
    return "{}";
  }
}

function normalizeDashScopeMessages(
  messages: DashScopeChatMessage[],
): DashScopeChatMessage[] {
  return messages.map((message) => {
    if (message.role === "developer") {
      return { ...message, role: "system" };
    }
    if (!Array.isArray(message.tool_calls) || message.tool_calls.length === 0) {
      return message;
    }
    return {
      ...message,
      tool_calls: message.tool_calls.map((toolCall) => {
        if (!toolCall.function) {
          return toolCall;
        }
        return {
          ...toolCall,
          function: {
            ...toolCall.function,
            arguments: normalizeDashScopeToolArguments(toolCall.function.arguments),
          },
        };
      }),
    };
  });
}

type DashScopeRequestBody = {
  messages?: DashScopeChatMessage[];
  tool_choice?: unknown;
  enable_thinking?: boolean;
};

function isForcedDashScopeToolChoice(toolChoice: unknown): boolean {
  if (toolChoice === "required") {
    return true;
  }
  return typeof toolChoice === "object" && toolChoice !== null;
}

/** Normalize DashScope chat-completions payloads before they leave the server. */
export function normalizeDashScopeRequestBody(body: DashScopeRequestBody): void {
  if (Array.isArray(body.messages)) {
    body.messages = normalizeDashScopeMessages(body.messages);
  }

  // Qwen thinking models only accept tool_choice "auto" | "none". Forced tool
  // calls (object or "required") need thinking disabled per DashScope docs.
  if (isForcedDashScopeToolChoice(body.tool_choice)) {
    body.enable_thinking = false;
  }
}

/**
 * DashScope only allows system|user|assistant|tool|function roles. The OpenAI
 * provider treats unknown model ids as "reasoning" and emits `developer` for system.
 */
const dashScopeCompatibleFetch: FetchFunction = async (input, init) => {
  if (init?.body && typeof init.body === "string") {
    try {
      const body = JSON.parse(init.body) as DashScopeRequestBody;
      normalizeDashScopeRequestBody(body);
      init = { ...init, body: JSON.stringify(body) };
    } catch {
      // Non-JSON body — pass through unchanged.
    }
  }

  return fetch(input, {
    ...init,
    dispatcher: getDashScopeAgent(),
  } as RequestInit);
};

export function createQwenLanguageModel(modelId: string) {
  const apiKey = getQwenApiKey();
  if (!apiKey) {
    throw new Error(
      "DASHSCOPE_API_KEY (or QWEN_API_KEY) is not configured.",
    );
  }

  const qwen = createOpenAI({
    apiKey,
    baseURL: getQwenBaseUrl(),
    name: "qwen",
    fetch: dashScopeCompatibleFetch,
  });

  // DashScope compatible-mode only supports chat completions, not OpenAI Responses API.
  return qwen.chat(modelId);
}
