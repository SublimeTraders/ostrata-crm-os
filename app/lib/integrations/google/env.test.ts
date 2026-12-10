import { describe, expect, it } from "vitest";

import {
  GOOGLE_CALENDAR_EVENTS_SCOPE,
  GOOGLE_DRIVE_READONLY_SCOPE,
  GOOGLE_GMAIL_MODIFY_SCOPE,
  GOOGLE_GMAIL_READONLY_SCOPE,
  GOOGLE_GMAIL_SEND_SCOPE,
  GOOGLE_USERINFO_EMAIL_SCOPE,
  scopesForFlow,
} from "@/lib/integrations/google/env";

describe("scopesForFlow", () => {
  it("requests Drive read-only for the workspace connection", () => {
    expect(scopesForFlow("workspace")).toEqual([
      GOOGLE_DRIVE_READONLY_SCOPE,
      GOOGLE_USERINFO_EMAIL_SCOPE,
    ]);
  });

  it("requests calendar events plus Gmail read and send, not modify", () => {
    expect(scopesForFlow("calendar")).toEqual([
      GOOGLE_CALENDAR_EVENTS_SCOPE,
      GOOGLE_GMAIL_READONLY_SCOPE,
      GOOGLE_GMAIL_SEND_SCOPE,
      GOOGLE_USERINFO_EMAIL_SCOPE,
    ]);
    expect(scopesForFlow("calendar")).not.toContain(GOOGLE_GMAIL_MODIFY_SCOPE);
  });
});
