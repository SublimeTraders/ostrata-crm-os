import { describe, expect, it } from "vitest";

import {
  decodeGmailHeaderText,
  decodeMimeHeaderValue,
  encodeMimeHeaderValue,
  repairUtf8Mojibake,
} from "@/lib/integrations/google/gmail-text";

describe("gmail-text MIME headers", () => {
  const frenchSubject = "Réponse à votre demande : Problème de connexion";

  it("encodes non-ASCII subjects as RFC 2047", () => {
    const encoded = encodeMimeHeaderValue(frenchSubject);
    expect(encoded).toMatch(/^=\?UTF-8\?B\?/);
    expect(encoded).not.toContain("é");
    expect(encoded).not.toContain("à");
  });

  it("round-trips encoded subjects", () => {
    const encoded = encodeMimeHeaderValue(frenchSubject);
    expect(decodeMimeHeaderValue(encoded)).toBe(frenchSubject);
  });

  it("leaves ASCII subjects unchanged", () => {
    expect(encodeMimeHeaderValue("Hello world")).toBe("Hello world");
  });

  it("repairs double UTF-8 mojibake", () => {
    const once = Buffer.from(frenchSubject, "utf8").toString("latin1");
    const twice = Buffer.from(once, "utf8").toString("latin1");
    expect(repairUtf8Mojibake(twice)).toBe(frenchSubject);
  });

  it("decodes Gmail header text with mojibake repair", () => {
    const once = Buffer.from(frenchSubject, "utf8").toString("latin1");
    const twice = Buffer.from(once, "utf8").toString("latin1");
    expect(decodeGmailHeaderText(twice)).toBe(frenchSubject);
  });
});
