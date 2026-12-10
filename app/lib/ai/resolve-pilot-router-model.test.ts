import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/ai/pilot-ai-config", () => ({
  getPilotAiConfiguredProviders: vi.fn(() => []),
}));

import { getPilotAiConfiguredProviders } from "@/lib/ai/pilot-ai-config";
import { resolvePilotRouterModel } from "@/lib/ai/resolve-pilot-router-model";

describe("resolvePilotRouterModel", () => {
  beforeEach(() => {
    vi.mocked(getPilotAiConfiguredProviders).mockReset();
    vi.mocked(getPilotAiConfiguredProviders).mockReturnValue([]);
  });

  it("auto mode prefers same provider as Pilot model (OpenAI Pilot → gpt-4.1-mini, not Qwen)", () => {
    vi.mocked(getPilotAiConfiguredProviders).mockReturnValue(["qwen", "openai", "google"]);
    expect(
      resolvePilotRouterModel({
        routerModel: null,
        routerModelMode: "auto",
        pilotModel: "gpt-5.6-luna",
      }),
    ).toBe("gpt-4.1-mini");
  });

  it("auto mode prefers non-Qwen router when Pilot is Qwen but others configured", () => {
    vi.mocked(getPilotAiConfiguredProviders).mockReturnValue(["qwen", "anthropic"]);
    expect(
      resolvePilotRouterModel({
        routerModel: null,
        routerModelMode: "auto",
        pilotModel: "qwen3.6-flash",
      }),
    ).toBe("claude-haiku-4-5");
  });

  it("auto mode falls back to Qwen flash when only Qwen is configured", () => {
    vi.mocked(getPilotAiConfiguredProviders).mockReturnValue(["qwen"]);
    expect(
      resolvePilotRouterModel({
        routerModel: null,
        routerModelMode: "auto",
        pilotModel: "qwen3.6-plus",
      }),
    ).toBe("qwen3.6-flash");
  });

  it("auto mode falls back through the priority list by configured provider when Pilot provider missing", () => {
    vi.mocked(getPilotAiConfiguredProviders).mockReturnValue(["anthropic"]);
    expect(
      resolvePilotRouterModel({
        routerModel: null,
        routerModelMode: "auto",
        pilotModel: null,
      }),
    ).toBe("claude-haiku-4-5");

    vi.mocked(getPilotAiConfiguredProviders).mockReturnValue(["google"]);
    expect(
      resolvePilotRouterModel({
        routerModel: null,
        routerModelMode: "auto",
        pilotModel: null,
      }),
    ).toBe("gemini-3.5-flash-lite");

    vi.mocked(getPilotAiConfiguredProviders).mockReturnValue(["openai"]);
    expect(
      resolvePilotRouterModel({
        routerModel: null,
        routerModelMode: "auto",
        pilotModel: null,
      }),
    ).toBe("gpt-4.1-mini");
  });

  it("auto mode falls back to the org model when no priority provider is configured", () => {
    expect(
      resolvePilotRouterModel({
        routerModel: null,
        routerModelMode: "auto",
        pilotModel: "claude-sonnet-4-6",
      }),
    ).toBe("claude-sonnet-4-6");
  });

  it("fixed mode honors the admin-assigned router model", () => {
    vi.mocked(getPilotAiConfiguredProviders).mockReturnValue(["qwen"]);
    expect(
      resolvePilotRouterModel({
        routerModel: "gpt-4o-mini",
        routerModelMode: "fixed",
        pilotModel: "qwen3.6-flash",
      }),
    ).toBe("gpt-4o-mini");
  });

  it("fixed mode without a model behaves like auto", () => {
    vi.mocked(getPilotAiConfiguredProviders).mockReturnValue(["qwen"]);
    expect(
      resolvePilotRouterModel({
        routerModel: null,
        routerModelMode: "fixed",
        pilotModel: null,
      }),
    ).toBe("qwen3.6-flash");
  });

  it("auto mode with no pilot falls through ROUTER_AUTO_PRIORITY (gemini flash-lite first)", () => {
    vi.mocked(getPilotAiConfiguredProviders).mockReturnValue(["qwen", "google"]);
    expect(
      resolvePilotRouterModel({
        routerModel: null,
        routerModelMode: "auto",
        pilotModel: null,
      }),
    ).toBe("gemini-3.5-flash-lite");
  });
});
