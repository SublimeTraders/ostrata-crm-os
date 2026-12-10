import { APICallError } from "@ai-sdk/provider";

/** User-facing Pilot error text with API detail when available. */
export function formatPilotAiError(err: unknown): string {
  if (APICallError.isInstance(err)) {
    const body = err.responseBody?.trim();
    if (body) {
      try {
        const parsed = JSON.parse(body) as {
          message?: string;
          code?: string;
          error?: { message?: string; code?: string };
        };
        const apiMessage = parsed.error?.message ?? parsed.message;
        const apiCode = parsed.error?.code ?? parsed.code;
        if (apiMessage) {
          return apiCode ? `${apiMessage} (${apiCode})` : apiMessage;
        }
      } catch {
        if (body.length <= 200) return body;
      }
    }
    return err.message;
  }

  return err instanceof Error
    ? err.message
    : "Something went wrong calling the AI.";
}
