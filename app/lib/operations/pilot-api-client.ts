"use client";

import type { PilotHandlerResult } from "@/lib/operations/pilot-message-handler";
import type { PilotThreadListItem } from "@/lib/operations/pilot-threads-db";
import type {
  PilotChatThread,
  PilotCreateDraft,
  PilotMessage,
  PilotThreadListMode,
} from "@/lib/operations/types";

type PilotApiJsonResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string; status: number };

async function readPilotApiResponse<T>(response: Response): Promise<PilotApiJsonResult<T>> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return {
      ok: false,
      error: `Pilot API failed (${response.status})`,
      status: response.status,
    };
  }

  if (!response.ok) {
    const error =
      typeof payload === "object" &&
      payload != null &&
      "error" in payload &&
      typeof (payload as { error?: unknown }).error === "string"
        ? (payload as { error: string }).error
        : `Pilot API failed (${response.status})`;
    return { ok: false, error, status: response.status };
  }

  return { ok: true, data: payload as T };
}

export async function fetchPilotThreadListsPrefetch(): Promise<
  | { ok: true; personal: PilotThreadListItem[]; shared: PilotThreadListItem[] }
  | { ok: false; error: string }
> {
  try {
    const response = await fetch("/api/pilot/threads?prefetch=1", {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    const parsed = await readPilotApiResponse<{
      ok: true;
      personal: PilotThreadListItem[];
      shared: PilotThreadListItem[];
    }>(response);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    return parsed.data;
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "fetch_failed",
    };
  }
}

export async function fetchPilotThreadList(
  mode: PilotThreadListMode,
): Promise<{ ok: true; threads: PilotThreadListItem[] } | { ok: false; error: string }> {
  try {
    const response = await fetch(`/api/pilot/threads?mode=${mode}`, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    const parsed = await readPilotApiResponse<{ ok: true; threads: PilotThreadListItem[] }>(
      response,
    );
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    return parsed.data;
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "fetch_failed",
    };
  }
}

export async function fetchPilotThread(
  threadId: string,
): Promise<{ ok: true; thread: PilotChatThread } | { ok: false; error: string }> {
  try {
    const response = await fetch(`/api/pilot/threads/${encodeURIComponent(threadId)}`, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
    });
    const parsed = await readPilotApiResponse<{ ok: true; thread: PilotChatThread }>(response);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    return parsed.data;
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "fetch_failed",
    };
  }
}

export async function createPilotThreadViaApi(): Promise<
  { ok: true; thread: PilotChatThread } | { ok: false; error: string }
> {
  try {
    const response = await fetch("/api/pilot/threads", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
    });
    const parsed = await readPilotApiResponse<{ ok: true; thread: PilotChatThread }>(response);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    return parsed.data;
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "fetch_failed",
    };
  }
}

export async function savePilotThreadViaApi(input: {
  threadId: string;
  title: string;
  titleManuallySet: boolean;
  messages: PilotMessage[];
  createDraft: PilotCreateDraft | null;
}): Promise<{ ok: true; thread: PilotChatThread } | { ok: false; error: string }> {
  try {
    const response = await fetch(
      `/api/pilot/threads/${encodeURIComponent(input.threadId)}`,
      {
        method: "PUT",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
      },
    );
    const parsed = await readPilotApiResponse<{ ok: true; thread: PilotChatThread }>(response);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    return parsed.data;
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "fetch_failed",
    };
  }
}

export async function deletePilotThreadViaApi(
  threadId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const response = await fetch(`/api/pilot/threads/${encodeURIComponent(threadId)}`, {
      method: "DELETE",
      credentials: "same-origin",
      cache: "no-store",
    });
    const parsed = await readPilotApiResponse<{ ok: true }>(response);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    return parsed.data;
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "fetch_failed",
    };
  }
}

export async function togglePilotThreadPinViaApi(input: {
  threadId: string;
  pinned: boolean;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const response = await fetch(
      `/api/pilot/threads/${encodeURIComponent(input.threadId)}/pin`,
      {
        method: "PUT",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pinned: input.pinned }),
      },
    );
    const parsed = await readPilotApiResponse<{ ok: true }>(response);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    return parsed.data;
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "fetch_failed",
    };
  }
}

export async function markPilotThreadShareOpenedViaApi(
  threadId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const response = await fetch(
      `/api/pilot/threads/${encodeURIComponent(threadId)}/share-opened`,
      {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
      },
    );
    const parsed = await readPilotApiResponse<{ ok: true }>(response);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    return parsed.data;
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "fetch_failed",
    };
  }
}

export async function refreshAiFieldsViaApi(input: {
  schemaId: string;
  recordId: string;
  threadId?: string;
  fieldApiNames?: string[];
  includeActorGmail?: boolean;
}): Promise<
  | { ok: true; record: import("@/lib/operations/types").PilotRecordCard }
  | { ok: false; error: string }
> {
  try {
    const response = await fetch("/api/pilot/ai-fields/refresh", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const parsed = await readPilotApiResponse<{
      ok: boolean;
      record?: import("@/lib/operations/types").PilotRecordCard;
      error?: string;
    }>(response);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    if (!parsed.data.ok || !parsed.data.record) {
      return {
        ok: false,
        error:
          typeof parsed.data.error === "string"
            ? parsed.data.error
            : "AI field refresh failed.",
      };
    }
    return { ok: true, record: parsed.data.record };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "fetch_failed",
    };
  }
}

export async function runPilotTurnViaApi(input: {
  userText: string;
  thread: Pick<PilotChatThread, "messages" | "createDraft">;
  threadId?: string;
  onStep?: (step: import("@/lib/ai/tool-registry/types").AgentStepEvent) => void;
  signal?: AbortSignal;
}): Promise<PilotHandlerResult> {
  try {
    const response = await fetch("/api/pilot/turn/stream", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userText: input.userText,
        thread: input.thread,
        threadId: input.threadId,
      }),
      signal: input.signal,
    });

    if (!response.ok || !response.body) {
      // Fallback to blocking JSON endpoint
      const fallback = await fetch("/api/pilot/turn", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userText: input.userText,
          thread: input.thread,
          threadId: input.threadId,
        }),
        signal: input.signal,
      });
      const parsed = await readPilotApiResponse<PilotHandlerResult>(fallback);
      if (!parsed.ok) {
        return {
          content:
            parsed.error === "not_found"
              ? "This conversation is no longer available. Start a new thread."
              : parsed.error,
          createDraft: null,
          meta: { type: "error" },
        };
      }
      return parsed.data;
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let finalResult: PilotHandlerResult | null = null;

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;
        try {
          const event = JSON.parse(trimmed) as {
            type: string;
            step?: import("@/lib/ai/tool-registry/types").AgentStepEvent;
            result?: PilotHandlerResult;
            error?: string;
          };
          if (event.type === "step" && event.step) {
            input.onStep?.(event.step);
          } else if (event.type === "result" && event.result) {
            finalResult = event.result;
          } else if (event.type === "error") {
            return {
              content: event.error ?? "Pilot turn failed.",
              createDraft: null,
              meta: { type: "error" },
            };
          }
        } catch {
          // skip malformed lines
        }
      }
    }

    if (finalResult) {
      return finalResult;
    }

    return {
      content: "Pilot turn returned no result.",
      createDraft: null,
      meta: { type: "error" },
    };
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      return {
        content: "",
        createDraft: null,
      };
    }
    const message = error instanceof Error ? error.message : "Pilot turn failed.";
    return {
      content: message,
      createDraft: null,
      meta: { type: "error" },
    };
  }
}
