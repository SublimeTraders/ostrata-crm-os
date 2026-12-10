import { afterEach, describe, expect, it } from "vitest";

import {
  isComposioConfigured,
  isComposioPersonalToolkit,
  isComposioToolkit,
  composioUserIdForDrive,
  composioUserIdForPersonal,
} from "./env";

const KEYS = [
  "COMPOSIO_API_KEY",
  "COMPOSIO_AUTH_CONFIG_GMAIL",
  "COMPOSIO_AUTH_CONFIG_GOOGLECALENDAR",
  "COMPOSIO_AUTH_CONFIG_OUTLOOK",
  "COMPOSIO_AUTH_CONFIG_GOOGLEDRIVE",
] as const;

const saved: Record<string, string | undefined> = {};

afterEach(() => {
  for (const key of KEYS) {
    if (key in saved) {
      const value = saved[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
      delete saved[key];
    }
  }
});

function setEnv(partial: Partial<Record<(typeof KEYS)[number], string | undefined>>) {
  for (const key of KEYS) {
    if (!(key in saved)) saved[key] = process.env[key];
    const value = partial[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

describe("composio env", () => {
  it("detects configured when all keys set", () => {
    setEnv({
      COMPOSIO_API_KEY: "ck_test",
      COMPOSIO_AUTH_CONFIG_GMAIL: "ac_g",
      COMPOSIO_AUTH_CONFIG_GOOGLECALENDAR: "ac_c",
      COMPOSIO_AUTH_CONFIG_OUTLOOK: "ac_o",
      COMPOSIO_AUTH_CONFIG_GOOGLEDRIVE: "ac_d",
    });
    expect(isComposioConfigured()).toBe(true);
  });

  it("is not configured when a key is missing", () => {
    setEnv({
      COMPOSIO_API_KEY: "ck_test",
      COMPOSIO_AUTH_CONFIG_GMAIL: "ac_g",
      COMPOSIO_AUTH_CONFIG_GOOGLECALENDAR: "ac_c",
      COMPOSIO_AUTH_CONFIG_OUTLOOK: undefined,
      COMPOSIO_AUTH_CONFIG_GOOGLEDRIVE: "ac_d",
    });
    expect(isComposioConfigured()).toBe(false);
  });

  it("validates toolkit helpers", () => {
    expect(isComposioPersonalToolkit("gmail")).toBe(true);
    expect(isComposioPersonalToolkit("googledrive")).toBe(false);
    expect(isComposioToolkit("googledrive")).toBe(true);
    expect(composioUserIdForPersonal("u1")).toBe("u1");
    expect(composioUserIdForDrive("org1")).toBe("ostrata_org_org1_drive");
  });
});
