import { describe, expect, it } from "vitest";

import { validateOutboundWebhookUrl } from "@/lib/workspace/webhook-url-validator";

describe("validateOutboundWebhookUrl", () => {
  it("accepts public https urls", () => {
    const result = validateOutboundWebhookUrl("https://n8n.example/webhook/abc", {
      requireHttps: true,
    });
    expect(result.ok).toBe(true);
  });

  it("rejects empty urls", () => {
    expect(validateOutboundWebhookUrl("  ", { requireHttps: true }).ok).toBe(false);
  });

  it("rejects invalid urls", () => {
    expect(validateOutboundWebhookUrl("not-a-url", { requireHttps: true }).ok).toBe(false);
  });

  it("rejects localhost hostnames", () => {
    const result = validateOutboundWebhookUrl("https://localhost/hook", {
      requireHttps: true,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects metadata hostnames", () => {
    const result = validateOutboundWebhookUrl("https://metadata.google.internal/hook", {
      requireHttps: true,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects private ipv4 addresses", () => {
    expect(
      validateOutboundWebhookUrl("https://10.0.0.5/hook", { requireHttps: true }).ok,
    ).toBe(false);
    expect(
      validateOutboundWebhookUrl("https://192.168.1.20/hook", { requireHttps: true }).ok,
    ).toBe(false);
    expect(
      validateOutboundWebhookUrl("https://169.254.169.254/hook", { requireHttps: true }).ok,
    ).toBe(false);
  });

  it("requires https in production mode", () => {
    const result = validateOutboundWebhookUrl("http://example.com/hook", {
      requireHttps: true,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain("HTTPS");
    }
  });
});
