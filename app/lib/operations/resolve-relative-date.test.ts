import { describe, expect, it } from "vitest";

import {
  applyDateFieldsFromUserMessage,
  extractRelativeDateFromText,
  resolveDatetimeSnapshot,
  resolveRelativeDatePhrase,
} from "@/lib/operations/resolve-relative-date";

const REF = new Date("2026-08-18T12:00:00+02:00");
const TZ = "Europe/Paris";

describe("resolveRelativeDatePhrase", () => {
  it("resolves English tomorrow from a known clock", () => {
    expect(resolveRelativeDatePhrase("tomorrow", REF, TZ)).toBe("2026-08-19");
  });

  it("resolves French demain / aujourd'hui / hier", () => {
    expect(resolveRelativeDatePhrase("demain", REF, TZ)).toBe("2026-08-19");
    expect(resolveRelativeDatePhrase("aujourd'hui", REF, TZ)).toBe("2026-08-18");
    expect(resolveRelativeDatePhrase("hier", REF, TZ)).toBe("2026-08-17");
  });

  it("resolves dans N jours and vendredi prochain", () => {
    expect(resolveRelativeDatePhrase("dans 3 jours", REF, TZ)).toBe("2026-08-21");
    expect(resolveRelativeDatePhrase("vendredi prochain", REF, TZ)).toBe("2026-08-21");
  });

  it("leaves already-ISO dates unchanged", () => {
    expect(resolveRelativeDatePhrase("2026-08-19", REF, TZ)).toBe("2026-08-19");
  });
});

describe("extractRelativeDateFromText", () => {
  it("pulls demain out of a French task-create sentence", () => {
    expect(
      extractRelativeDateFromText(
        "cree une nouvelle tache pour demain prio high, statut open",
        REF,
        TZ,
      ),
    ).toBe("2026-08-19");
  });

  it("pulls English tomorrow out of a task-create sentence", () => {
    expect(
      extractRelativeDateFromText("create a new task for tomorrow prio high", REF, TZ),
    ).toBe("2026-08-19");
  });
});

describe("applyDateFieldsFromUserMessage", () => {
  const fields = [
    { apiName: "title", type: "text" },
    { apiName: "due_date", type: "date" },
    { apiName: "status", type: "select" },
  ];

  it("overwrites a hallucinated due_date ISO with demain from the message", () => {
    const next = applyDateFieldsFromUserMessage(
      fields,
      { title: "Nouvelle tâche", due_date: "2023-10-06", status: "open" },
      "cree une nouvelle tache pour demain prio high, statut open",
      REF,
      TZ,
      "create",
    );
    expect(next.due_date).toBe("2026-08-19");
  });

  it("does not invent a date when the message has none", () => {
    const next = applyDateFieldsFromUserMessage(
      fields,
      { title: "Nouvelle tâche", due_date: "2023-10-06" },
      "cree une nouvelle tache prio high",
      REF,
      TZ,
      "create",
    );
    expect(next.due_date).toBe("2023-10-06");
  });

  it("on update only rewrites a date field already in the payload", () => {
    const next = applyDateFieldsFromUserMessage(
      fields,
      { status: "open" },
      "mets le statut a open pour demain",
      REF,
      TZ,
      "update",
    );
    expect(next.due_date).toBeUndefined();
    expect(next.status).toBe("open");
  });
});

describe("resolveDatetimeSnapshot", () => {
  it("returns today and tomorrow without inventing a year", () => {
    const now = resolveDatetimeSnapshot({ timezone: TZ, now: REF });
    expect(now.today).toBe("2026-08-18");
    expect(now.weekday).toBe("Tuesday");
    expect(now.date).toBe("2026-08-18");
    expect(now.matched).toBe(true);

    const tomorrow = resolveDatetimeSnapshot({
      phrase: "demain",
      timezone: TZ,
      now: REF,
    });
    expect(tomorrow.date).toBe("2026-08-19");
    expect(tomorrow.matched).toBe(true);
    expect(tomorrow.today).toBe("2026-08-18");
  });
});
