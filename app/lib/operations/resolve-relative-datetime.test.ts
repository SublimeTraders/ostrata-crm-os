import { describe, expect, it } from "vitest";

import { extractScheduleDateTimeFromText } from "@/lib/operations/resolve-relative-datetime";

describe("extractScheduleDateTimeFromText", () => {
  it("parses tomorrow at 15h00 from a meeting sentence", () => {
    const reference = new Date("2026-07-09T12:00:00");
    const result = extractScheduleDateTimeFromText(
      "create a meet for me tomorrow with andrei stanciulescu at 15h00",
      reference,
    );

    expect(result).toBe("2026-07-10T15:00:00");
  });

  it("parses demain 14h from a French meeting sentence", () => {
    const reference = new Date("2026-07-09T12:00:00");
    const result = extractScheduleDateTimeFromText(
      "cree un meet avec andrei stanciulescu demain 14h",
      reference,
    );

    expect(result).toBe("2026-07-10T14:00:00");
  });

  it("parses demain without a clock time as 9:00", () => {
    const reference = new Date("2026-08-18T12:00:00");
    const result = extractScheduleDateTimeFromText(
      "cree une tache pour demain",
      reference,
    );

    expect(result).toBe("2026-08-19T09:00:00");
  });
});
