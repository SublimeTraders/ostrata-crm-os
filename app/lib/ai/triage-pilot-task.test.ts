import { beforeEach, describe, expect, it, vi } from "vitest";

const generateTextMock = vi.fn();
const debitMock = vi.fn();
const recordUsageMock = vi.fn();

vi.mock("ai", () => ({
  generateText: (...args: unknown[]) => generateTextMock(...args),
  Output: { object: (options: unknown) => options },
}));

vi.mock("@/lib/ai/gateway", () => ({
  resolveGatewayLanguageModel: (slug: string) => ({ slug }),
}));

vi.mock("@/lib/ai/ai-credits", () => ({
  debitOrganizationAiCredits: (...args: unknown[]) => debitMock(...args),
}));

vi.mock("@/lib/ai/record-ai-usage", () => ({
  recordOrganizationAiUsage: (...args: unknown[]) => recordUsageMock(...args),
  usageFromAiSdkResult: () => ({ inputTokens: 120, outputTokens: 4 }),
}));

import { PILOT_TRIAGE_MODEL_SLUG } from "@/lib/ai/quality-presets";
import { triagePilotTaskTier } from "@/lib/ai/triage-pilot-task";

const ORG = "11111111-1111-4111-8111-111111111111";

describe("triagePilotTaskTier", () => {
  beforeEach(() => {
    generateTextMock.mockReset();
    debitMock.mockReset();
    recordUsageMock.mockReset();
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("uses the fixed triage model regardless of preset and debits under the turn preset", async () => {
    generateTextMock.mockResolvedValue({ output: { tier: "simple" } });

    const result = await triagePilotTaskTier({
      organizationId: ORG,
      userText: "Montre-moi la tâche Kiesow.",
      preset: "cheapest",
    });

    expect(result).toMatchObject({
      tier: "simple",
      outcome: "classified",
      triageModelId: PILOT_TRIAGE_MODEL_SLUG,
      timedOut: false,
    });
    expect(generateTextMock.mock.calls[0][0].model).toEqual({
      slug: PILOT_TRIAGE_MODEL_SLUG,
    });
    expect(debitMock).toHaveBeenCalledWith(
      expect.objectContaining({
        callSite: "task_triage",
        modelId: PILOT_TRIAGE_MODEL_SLUG,
        qualityPreset: "cheapest",
      }),
    );
  });

  it("falls back to standard on timeout without debiting", async () => {
    const timeout = new Error("The operation was aborted due to timeout");
    timeout.name = "TimeoutError";
    generateTextMock.mockRejectedValue(timeout);

    const result = await triagePilotTaskTier({
      organizationId: ORG,
      userText: "show contact X",
      preset: "balanced",
    });

    expect(result).toMatchObject({
      tier: "standard",
      outcome: "timeout",
      triageModelId: null,
      timedOut: true,
    });
    expect(debitMock).not.toHaveBeenCalled();
  });

  it("falls back to standard on provider errors and reports the outcome", async () => {
    generateTextMock.mockRejectedValue(new Error("schema mismatch"));

    const result = await triagePilotTaskTier({
      organizationId: ORG,
      userText: "show contact X",
      preset: "best",
    });

    expect(result).toMatchObject({ tier: "standard", outcome: "error", timedOut: false });
    expect(console.warn).toHaveBeenCalledWith(
      "[pilot-triage] fell back to standard",
      expect.objectContaining({ outcome: "error", error: "schema mismatch" }),
    );
  });
});
