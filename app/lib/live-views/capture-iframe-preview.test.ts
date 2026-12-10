import { describe, expect, it } from "vitest";

import {
  LIVE_VIEW_PREVIEW_CAPTURE_HEIGHT,
  LIVE_VIEW_PREVIEW_CAPTURE_WIDTH,
  LIVE_VIEW_PREVIEW_IMAGE_PLACEHOLDER,
  LIVE_VIEW_PREVIEW_SKIP_FONTS,
} from "@/lib/live-views/capture-iframe-preview";

describe("capture-iframe-preview dimensions", () => {
  it("uses 5:2 card aspect dimensions", () => {
    expect(LIVE_VIEW_PREVIEW_CAPTURE_WIDTH).toBe(1000);
    expect(LIVE_VIEW_PREVIEW_CAPTURE_HEIGHT).toBe(400);
    expect(LIVE_VIEW_PREVIEW_CAPTURE_WIDTH / LIVE_VIEW_PREVIEW_CAPTURE_HEIGHT).toBe(2.5);
  });

  it("skips web font embedding for cross-origin Google Fonts stylesheets", () => {
    expect(LIVE_VIEW_PREVIEW_SKIP_FONTS).toBe(true);
  });

  it("provides a transparent image placeholder for failed embeds", () => {
    expect(LIVE_VIEW_PREVIEW_IMAGE_PLACEHOLDER.startsWith("data:image/")).toBe(true);
  });
});
