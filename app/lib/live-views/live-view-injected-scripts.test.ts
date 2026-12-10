import { describe, expect, it } from "vitest";

import { buildLiveViewActionBindingsScript } from "@/lib/live-views/live-view-action-bindings";
import { buildLiveViewDataRuntimeScript } from "@/lib/live-views/live-view-data-runtime";
import { buildLiveViewFieldEditorRuntimeScript } from "@/lib/live-views/live-view-field-editor-runtime";
import { buildLiveViewModalRuntimeScript } from "@/lib/live-views/live-view-modal-runtime";

function scriptBody(html: string): string {
  const match = html.match(/<script>([\s\S]*)<\/script>/);
  if (!match) {
    throw new Error("missing script tag");
  }
  return match[1];
}

describe("live-view injected scripts", () => {
  it("parses data/field/modal/action runtimes (template-literal escapes)", () => {
    const scripts = [
      buildLiveViewDataRuntimeScript(),
      buildLiveViewFieldEditorRuntimeScript(),
      buildLiveViewModalRuntimeScript(),
      buildLiveViewActionBindingsScript(),
    ];

    for (const html of scripts) {
      expect(() => new Function(scriptBody(html))).not.toThrow();
    }
  });
});
