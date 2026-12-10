import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";

import {
  buildBasicAuthHeader,
  hashWebhookToken,
  signWebhookPayloadHmac,
  webhookTokenDisplayPrefix,
} from "@/lib/workspace/webhook-crypto";

describe("webhook crypto", () => {
  it("produces stable sha256 token hashes", () => {
    const token = "whk_test_secret_value_12345";
    expect(hashWebhookToken(token)).toBe(hashWebhookToken(token));
    expect(hashWebhookToken(token)).toHaveLength(64);
  });

  it("builds display prefix from token", () => {
    expect(webhookTokenDisplayPrefix("whk_abcdefghijklmnop", 12)).toBe("whk_abcdefgh");
  });

  it("signs payload with HMAC-SHA256 hex digest", () => {
    const secret = "signing-secret";
    const body = '{"type":"webhook.test"}';
    const signature = signWebhookPayloadHmac(secret, body);
    const expected = createHmac("sha256", secret).update(body, "utf8").digest("hex");

    expect(signature).toBe(expected);
    expect(signature).not.toBe(signWebhookPayloadHmac("other-secret", body));
  });

  it("builds Basic auth header from credentials", () => {
    const header = buildBasicAuthHeader("n8n-user", "n8n-pass");
    const encoded = Buffer.from("n8n-user:n8n-pass", "utf8").toString("base64");

    expect(header).toBe(`Basic ${encoded}`);
  });
});
