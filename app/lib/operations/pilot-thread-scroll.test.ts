import { describe, expect, it } from "vitest";

import {
  shouldAutoScrollPilotThread,
  panelScrollMode,
  pilotRecordHostSelector,
} from "@/lib/operations/pilot-thread-scroll";

describe("shouldAutoScrollPilotThread", () => {
  it("always scrolls on thread change or initial load", () => {
    expect(
      shouldAutoScrollPilotThread({
        threadChanged: true,
        isInitial: false,
        countGrew: false,
        tailChanged: false,
        userNearBottom: false,
      }),
    ).toBe(true);

    expect(
      shouldAutoScrollPilotThread({
        threadChanged: false,
        isInitial: true,
        countGrew: false,
        tailChanged: false,
        userNearBottom: false,
      }),
    ).toBe(true);
  });

  it("scrolls on new messages only when the user is near the bottom", () => {
    expect(
      shouldAutoScrollPilotThread({
        threadChanged: false,
        isInitial: false,
        countGrew: true,
        tailChanged: false,
        userNearBottom: true,
      }),
    ).toBe(true);

    expect(
      shouldAutoScrollPilotThread({
        threadChanged: false,
        isInitial: false,
        countGrew: true,
        tailChanged: false,
        userNearBottom: false,
      }),
    ).toBe(false);
  });

  it("does not scroll for in-place record updates", () => {
    expect(
      shouldAutoScrollPilotThread({
        threadChanged: false,
        isInitial: false,
        countGrew: false,
        tailChanged: false,
        userNearBottom: true,
      }),
    ).toBe(false);
  });

  it("builds record host selectors", () => {
    expect(pilotRecordHostSelector("rec-1")).toBe('[data-pilot-record-id="rec-1"]');
    expect(pilotRecordHostSelector("rec-1", "schema-1")).toBe(
      '[data-pilot-record-id="rec-1"][data-pilot-schema-id="schema-1"]',
    );
  });
});

describe("panelScrollMode", () => {
  it("jumps to the top for left-docked notes/attachments in standard views", () => {
    expect(
      panelScrollMode({
        inStandardViewBody: true,
        isLeftDockedNotesPanel: true,
        inPilotWorkspace: false,
      }),
    ).toBe("standard-top");
  });

  it("aligns related panels inside the standard-view body", () => {
    expect(
      panelScrollMode({
        inStandardViewBody: true,
        isLeftDockedNotesPanel: false,
        inPilotWorkspace: false,
      }),
    ).toBe("standard-align");
  });

  it("aligns operations workspace panels", () => {
    expect(
      panelScrollMode({
        inStandardViewBody: false,
        isLeftDockedNotesPanel: false,
        inPilotWorkspace: true,
      }),
    ).toBe("workspace-align");
  });
});
