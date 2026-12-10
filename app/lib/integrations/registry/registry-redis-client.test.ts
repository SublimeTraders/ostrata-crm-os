import { afterEach, describe, expect, it } from "vitest";

import { resolveRegistryRedisRestCredentials } from "./registry-redis-client";

const ENV_KEYS = [
  "KV_REST_API_URL",
  "KV_REST_API_TOKEN",
  "UPSTASH_REDIS_REST_URL",
  "UPSTASH_REDIS_REST_TOKEN",
] as const;

describe("resolveRegistryRedisRestCredentials", () => {
  afterEach(() => {
    for (const key of ENV_KEYS) {
      delete process.env[key];
    }
  });

  it("prefers Vercel KV_REST_API_* variables", () => {
    process.env.KV_REST_API_URL = "https://kv.example.upstash.io";
    process.env.KV_REST_API_TOKEN = "kv-token";
    process.env.UPSTASH_REDIS_REST_URL = "https://upstash.example.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "upstash-token";

    expect(resolveRegistryRedisRestCredentials()).toEqual({
      url: "https://kv.example.upstash.io",
      token: "kv-token",
    });
  });

  it("falls back to UPSTASH_REDIS_REST_* for local dev", () => {
    process.env.UPSTASH_REDIS_REST_URL = "https://upstash.example.io";
    process.env.UPSTASH_REDIS_REST_TOKEN = "upstash-token";

    expect(resolveRegistryRedisRestCredentials()).toEqual({
      url: "https://upstash.example.io",
      token: "upstash-token",
    });
  });

  it("returns null when credentials are incomplete", () => {
    process.env.KV_REST_API_URL = "https://kv.example.upstash.io";
    expect(resolveRegistryRedisRestCredentials()).toBeNull();
  });
});
