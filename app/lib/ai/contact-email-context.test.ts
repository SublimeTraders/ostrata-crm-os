import { describe, expect, it } from "vitest";

import {
  formatContactEmailContextForPrompt,
  type ContactEmailContext,
} from "@/lib/ai/contact-email-context";
import {
  buildGmailSearchQueryForContact,
  extractEmailAddress,
} from "@/lib/ai/gmail-contact-search";

describe("contact-email-context helpers", () => {
  it("builds Gmail search query from contact email with quoting, cc, bcc, and in:anywhere", () => {
    expect(
      buildGmailSearchQueryForContact({
        email: "tony@example.com",
        name: "Tony Hawk",
      }),
    ).toBe(
      '(from:"tony@example.com" OR to:"tony@example.com" OR cc:"tony@example.com" OR bcc:"tony@example.com") in:anywhere newer_than:2y',
    );
  });

  it("falls back to name search when email missing", () => {
    const query = buildGmailSearchQueryForContact({
      email: "",
      name: "Tony Hawk",
    });
    expect(query).toContain('"Tony Hawk"');
    expect(query).toContain("from:");
    expect(query).toContain("to:");
    expect(query).toContain("bcc:");
    expect(query).toContain("in:anywhere");
    expect(query).toContain("newer_than:2y");
  });

  it("extracts email from display-name headers", () => {
    expect(extractEmailAddress("Tony Hawk <tony@example.com>")).toBe("tony@example.com");
    expect(extractEmailAddress("tony@example.com")).toBe("tony@example.com");
  });

  it("includes sender, recipient, and Gmail thread in prompt", () => {
    const context: ContactEmailContext = {
      contactId: "c1",
      contactName: "Tony Hawk",
      contactEmail: "tony@example.com",
      crmPrompt: "## Contact\nTony Hawk",
      referencePrompt: "",
      gmailHistory: [
        {
          date: "Mon, 1 Jan 2024",
          subject: "Re: Project",
          from: "Tony Hawk <tony@example.com>",
          to: "me@company.com",
          direction: "from_contact",
          excerpt: "Thanks for the update.",
        },
      ],
      gmailHistoryCount: 1,
      gmailConnected: true,
      gmailReadAvailable: true,
      gmailAccountEmail: "me@company.com",
    };

    const prompt = formatContactEmailContextForPrompt(context, "en");
    expect(prompt).toContain("## Sender (you — sign the email as this person)");
    expect(prompt).toContain("me@company.com");
    expect(prompt).toContain("## Recipient (do not sign as this person)");
    expect(prompt).toContain("tony@example.com");
    expect(prompt).toContain("Prior emails with this contact");
    expect(prompt).toContain("From: Tony Hawk <tony@example.com>");
    expect(prompt).toContain("received from contact");
    expect(prompt).toContain("Thanks for the update.");
  });

  it("surfaces Gmail history errors instead of empty-history copy", () => {
    const context: ContactEmailContext = {
      contactId: "c1",
      contactName: "Tony Hawk",
      contactEmail: "tony@example.com",
      crmPrompt: "## Contact\nTony Hawk",
      referencePrompt: "",
      gmailHistory: [],
      gmailHistoryCount: 0,
      gmailConnected: true,
      gmailReadAvailable: true,
      gmailAccountEmail: "me@company.com",
      gmailHistoryError: "Gmail list failed on all connected accounts.",
      gmailNeedsReconnect: true,
    };

    const prompt = formatContactEmailContextForPrompt(context, "en");
    expect(prompt).toContain("Gmail: history unavailable");
    expect(prompt).toContain("Gmail list failed on all connected accounts.");
    expect(prompt).toContain("Reconnect Gmail");
    expect(prompt).not.toContain("no Gmail threads found");
  });
});
