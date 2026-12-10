import { describe, expect, it } from "vitest";

import { isPilotAiQuotaError } from "@/lib/ai/pilot-ai-quota-error";

describe("isPilotAiQuotaError", () => {
  it("detects OpenAI credit exhaustion copy", () => {
    expect(
      isPilotAiQuotaError(
        "You have no credits remaining. Add credits to continue using the API",
      ),
    ).toBe(true);
    expect(
      isPilotAiQuotaError(
        new Error("Failed after 3 attempts. Last error: credit_balance_exhausted"),
      ),
    ).toBe(true);
  });

  it("ignores unrelated model errors", () => {
    expect(isPilotAiQuotaError("No object generated: response did not match schema.")).toBe(
      false,
    );
    expect(isPilotAiQuotaError(new Error("Network timeout"))).toBe(false);
  });
});
