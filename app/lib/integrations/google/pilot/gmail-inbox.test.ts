import { describe, expect, it } from "vitest";

import {
  formatGmailListUserMessage,
  isGmailInboxIntent,
  isGmailListIntent,
  mightMentionEmailCommunication,
  resolveGmailListTimeRange,
} from "@/lib/integrations/google/pilot/gmail-inbox";
import type { PilotGmailListMeta } from "@/lib/operations/types";

describe("gmail-inbox locale", () => {
  it("detects French inbox list intent", () => {
    expect(isGmailListIntent("j'ai des mails aujourd'hui?")).toBe(true);
    expect(isGmailListIntent("est-ce que j'ai des courriels hier")).toBe(true);
  });

  it("resolves French time windows", () => {
    expect(resolveGmailListTimeRange("mails aujourd'hui")).toBe("today");
    expect(resolveGmailListTimeRange("courriels hier")).toBe("yesterday");
  });

  it("formats empty French inbox message", () => {
    const meta: PilotGmailListMeta = {
      type: "gmail_list",
      timeRange: "today",
      messages: [],
    };
    const message = formatGmailListUserMessage(meta, "fr");
    expect(message).toContain("Aucun e-mail");
    expect(message).toContain("aujourd'hui");
    expect(message).not.toContain("No emails");
  });

  it("flags email-related messages for LLM classification", () => {
    expect(mightMentionEmailCommunication("ecris un email à julien pierrat")).toBe(true);
    expect(mightMentionEmailCommunication("check my email today")).toBe(true);
    expect(mightMentionEmailCommunication("show me contacts")).toBe(false);
  });

  it("does not treat outbound compose phrasing as inbox list fallback", () => {
    const request = "ecris un email à julien pierrat pour les prochaines etapes";
    expect(isGmailListIntent(request)).toBe(false);
    expect(isGmailInboxIntent(request)).toBe(false);
  });

  it("keeps inbox list fallback for read requests", () => {
    expect(isGmailListIntent("check my email today")).toBe(true);
    expect(isGmailInboxIntent("check my email today")).toBe(true);
  });
});
