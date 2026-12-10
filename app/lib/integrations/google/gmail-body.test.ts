import { describe, expect, it } from "vitest";

import {
  decodeGmailBase64Url,
  extractGmailBodyText,
  stripHtmlToText,
} from "@/lib/integrations/google/gmail-body";

function b64url(text: string): string {
  return Buffer.from(text, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

describe("extractGmailBodyText", () => {
  it("prefers text/plain from multipart/alternative payload.parts", () => {
    const plain = "Hello from plain";
    const html = "<p>Hello from <b>html</b></p>";
    const raw = {
      id: "msg1",
      payload: {
        mimeType: "multipart/alternative",
        parts: [
          {
            mimeType: "text/plain",
            body: { data: b64url(plain) },
          },
          {
            mimeType: "text/html",
            body: { data: b64url(html) },
          },
        ],
      },
    };

    const result = extractGmailBodyText(raw);
    expect(result.bodyText).toBe(plain);
    expect(result.bodyIsPartial).toBe(false);
  });

  it("strips HTML when only text/html part exists", () => {
    const html = "<div>Bonjour &amp; bienvenue</div><br/><p>Suite</p>";
    const raw = {
      payload: {
        mimeType: "multipart/alternative",
        parts: [
          {
            mimeType: "text/html",
            body: { data: b64url(html) },
          },
        ],
      },
    };

    const result = extractGmailBodyText(raw);
    expect(result.bodyIsPartial).toBe(false);
    expect(result.bodyText).toContain("Bonjour & bienvenue");
    expect(result.bodyText).toContain("Suite");
    expect(result.bodyText).not.toMatch(/<div|<p|<br/i);
  });

  it("marks snippet-only bodies as partial", () => {
    const result = extractGmailBodyText({
      id: "msg2",
      snippet: "Short preview only…",
      subject: "Hi",
    });
    expect(result.bodyText).toBe("Short preview only…");
    expect(result.bodyIsPartial).toBe(true);
  });

  it("reads flat body/bodyText/text fields without MIME", () => {
    expect(extractGmailBodyText({ bodyText: "Flat bodyText" })).toEqual({
      bodyText: "Flat bodyText",
      bodyIsPartial: false,
    });
    expect(extractGmailBodyText({ body_text: "Flat body_text" })).toEqual({
      bodyText: "Flat body_text",
      bodyIsPartial: false,
    });
    expect(extractGmailBodyText({ text: "Flat text" })).toEqual({
      bodyText: "Flat text",
      bodyIsPartial: false,
    });
    expect(extractGmailBodyText({ body: "Flat body" })).toEqual({
      bodyText: "Flat body",
      bodyIsPartial: false,
    });
  });

  it("walks nested multipart recursively", () => {
    const plain = "Nested plain wins";
    const raw = {
      payload: {
        mimeType: "multipart/mixed",
        parts: [
          {
            mimeType: "multipart/alternative",
            parts: [
              {
                mimeType: "text/plain",
                body: { data: b64url(plain) },
              },
              {
                mimeType: "text/html",
                body: { data: b64url("<p>html</p>") },
              },
            ],
          },
        ],
      },
    };
    expect(extractGmailBodyText(raw).bodyText).toBe(plain);
  });

  it("decodes single-part payload.body.data", () => {
    const text = "Single part body";
    const result = extractGmailBodyText({
      payload: {
        mimeType: "text/plain",
        body: { data: b64url(text) },
      },
    });
    expect(result).toEqual({ bodyText: text, bodyIsPartial: false });
  });
});

describe("gmail-body helpers", () => {
  it("decodes base64url", () => {
    expect(decodeGmailBase64Url(b64url("café"))).toBe("café");
  });

  it("strips tags and entities", () => {
    expect(stripHtmlToText("<p>A&nbsp;B &amp; C</p>")).toContain("A");
    expect(stripHtmlToText("<p>A&nbsp;B &amp; C</p>")).toContain("&");
    expect(stripHtmlToText("<p>A&nbsp;B &amp; C</p>")).not.toMatch(/<p>/);
  });
});
