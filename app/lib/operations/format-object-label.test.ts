import { describe, expect, it } from "vitest";

import {
  canonicalStandardObjectApiName,
  formatNewRecordName,
  formatObjectSingular,
} from "@/lib/operations/format-object-label";

describe("format-object-label", () => {
  it("returns Nouvelle tâche for Tasks in French", () => {
    expect(formatNewRecordName("Tasks", "fr")).toBe("Nouvelle tâche");
    expect(formatNewRecordName("Tasks", "fr", "tasks")).toBe("Nouvelle tâche");
  });

  it("returns Nouvelle tâche when display name was renamed to Taches/Tâches", () => {
    expect(formatNewRecordName("Taches", "fr")).toBe("Nouvelle tâche");
    expect(formatNewRecordName("Tâches", "fr")).toBe("Nouvelle tâche");
    expect(formatNewRecordName("Taches", "fr", "tasks")).toBe("Nouvelle tâche");
  });

  it("prefers apiName over a misleading display name", () => {
    expect(formatNewRecordName("Custom Label", "fr", "tasks")).toBe("Nouvelle tâche");
    expect(formatObjectSingular("Custom Label", "fr", "tasks")).toBe("Tâche");
  });

  it("canonicalizes French task display names to tasks", () => {
    expect(canonicalStandardObjectApiName("Taches")).toBe("tasks");
    expect(canonicalStandardObjectApiName("Tâches")).toBe("tasks");
    expect(canonicalStandardObjectApiName("tasks")).toBe("tasks");
  });
});
