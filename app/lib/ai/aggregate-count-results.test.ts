import { describe, expect, it } from "vitest";

import {
  appendCountToRunState,
  formatAggregatedCountMessage,
} from "@/lib/ai/aggregate-count-results";
import type { ToolRunState } from "@/lib/ai/tool-registry/types";

describe("formatAggregatedCountMessage", () => {
  it("formats a single object total", () => {
    expect(
      formatAggregatedCountMessage(
        [{ objectLabel: "sociétés", count: 3 }],
        "fr",
      ),
    ).toBe("Vous avez **3** sociétés au total.");
  });

  it("sums multiple object totals with a breakdown", () => {
    const message = formatAggregatedCountMessage(
      [
        { objectLabel: "sociétés", count: 3 },
        { objectLabel: "contacts", count: 10 },
        { objectLabel: "testobj", count: 0 },
      ],
      "fr",
    );
    expect(message).toContain("Vous avez **13** enregistrements au total");
    expect(message).toContain("- **10** contacts");
    expect(message).toContain("- **3** sociétés");
    expect(message).toContain("- **0** testobj");
  });

  it("formats English multi-object totals", () => {
    const message = formatAggregatedCountMessage(
      [
        { objectLabel: "Companies", count: 2 },
        { objectLabel: "Contacts", count: 5 },
      ],
      "en",
    );
    expect(message).toContain("You have **7** records in total");
    expect(message).toContain("- **5** Contacts");
    expect(message).toContain("- **2** Companies");
  });
});

describe("appendCountToRunState", () => {
  it("aggregates successive count tool results instead of last-wins", () => {
    const state: ToolRunState = { toolCalls: [] };
    appendCountToRunState(state, { objectLabel: "Companies", count: 3 }, "en");
    appendCountToRunState(state, { objectLabel: "testobj", count: 0 }, "en");

    expect(state.countResults).toHaveLength(2);
    expect(state.countResultMessage).toContain("**3** records in total");
    expect(state.countResultMessage).toContain("testobj");
    expect(state.countResultMessage).not.toBe(
      "You have **0** testobj in total.",
    );
  });
});
