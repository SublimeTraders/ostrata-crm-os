import { describe, expect, it } from "vitest";

import {
  buildEmailComposeReferenceQuery,
  retrieveEmailComposeReferenceContext,
} from "@/lib/ai/email-compose-reference-context";
import { retrieveHelpContext } from "@/lib/help/retrieve-help-context";

describe("email compose reference context", () => {
  it("builds query from instructions, not only contact name", () => {
    expect(
      buildEmailComposeReferenceQuery({
        instructions: "procedure pour connecter l'email perso dans ostrata",
        contactName: "Andrei Stanciulescu",
      }),
    ).toBe("procedure pour connecter l'email perso dans ostrata");
  });

  it("retrieves personal connect help for French Gmail setup instructions", () => {
    const sections = retrieveHelpContext(
      "procedure pour connecter l'email perso dans ostrata",
      8,
      "fr",
    );
    expect(sections.some((section) => section.id === "personal-connect")).toBe(true);
  });

  it("includes OSTRATA help section in reference prompt", async () => {
    const prompt = await retrieveEmailComposeReferenceContext({
      organizationId: "00000000-0000-0000-0000-000000000000",
      locale: "fr",
      instructions: "procedure pour connecter l'email perso dans ostrata",
      contactName: "Andrei Stanciulescu",
      driveConnected: false,
    });
    expect(prompt).toContain("Documentation OSTRATA");
    expect(prompt.toLowerCase()).toMatch(/connecter|gmail|calendar/);
  });
});
