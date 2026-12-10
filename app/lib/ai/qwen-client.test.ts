import { describe, expect, it } from "vitest";

import { normalizeDashScopeRequestBody } from "@/lib/ai/qwen-client";

describe("normalizeDashScopeRequestBody", () => {
  it("maps developer role to system", () => {
    const body: Record<string, unknown> = {
      messages: [{ role: "developer", content: "You are Pilot." }],
    };
    normalizeDashScopeRequestBody(body);
    expect((body.messages as { role: string }[])?.[0]?.role).toBe("system");
  });

  it("disables thinking when tool_choice forces a specific tool", () => {
    const body: Record<string, unknown> = {
      tool_choice: {
        type: "function",
        function: { name: "list_gmail_messages" },
      },
    };
    normalizeDashScopeRequestBody(body);
    expect(body.enable_thinking).toBe(false);
  });

  it("disables thinking when tool_choice is required", () => {
    const body: Record<string, unknown> = { tool_choice: "required" };
    normalizeDashScopeRequestBody(body);
    expect(body.enable_thinking).toBe(false);
  });

  it("leaves enable_thinking unset for auto tool_choice", () => {
    const body: Record<string, unknown> = { tool_choice: "auto" };
    normalizeDashScopeRequestBody(body);
    expect(body.enable_thinking).toBeUndefined();
  });
});
