import { describe, expect, it } from "vitest";

import {
  calendarConnectionHasGmailReadScope,
  calendarConnectionHasGmailScope,
  calendarConnectionHasWriteScope,
} from "@/lib/integrations/google/user-calendar-connection";

describe("Composio Gmail/Calendar grant helpers", () => {
  it("treats Composio connections as full-access (scopes unused)", () => {
    expect(calendarConnectionHasWriteScope([])).toBe(true);
    expect(calendarConnectionHasGmailScope([])).toBe(true);
    expect(calendarConnectionHasGmailReadScope([])).toBe(true);
  });
});
