import { describe, expect, it } from "vitest";

import { stripKanbanInlineHandlers } from "@/lib/live-views/live-view-data-bindings";
import {
  neutralizeStoredInlineScript,
  relocateStoredInlineScripts,
  sanitizeLiveViewHtml,
  stripExternalScriptTags,
} from "@/lib/live-views/sanitize-html";

describe("sanitize-live-view-html", () => {
  it("removes external script tags without leaving blocked fragments", () => {
    const html =
      '<div><script src="/_ostrata/runtime.js"></script><p>Chart</p></div>';
    const cleaned = stripExternalScriptTags(html);
    expect(cleaned).not.toContain("blocked");
    expect(cleaned).not.toContain("runtime.js");
    expect(cleaned).toContain("Chart");
  });

  it("sanitizes model output with external scripts", () => {
    const html = sanitizeLiveViewHtml(
      '<html><body><script src="https://cdn.example/chart.js"></script></body></html>',
    );
    expect(html).not.toContain("cdn.example");
    expect(html).not.toContain("blocked");
  });

  it("relocates inline scripts and neutralizes drop handlers without removing render logic", () => {
    const html = [
      "<div class='board'>",
      "<script>",
      "document.addEventListener('DOMContentLoaded', function() {",
      "  document.addEventListener('drop', function() { OSTRATA.updateRecord({ values: { name: 'Prospect' } }); });",
      "  OSTRATA.recordsForSchema('id').forEach(function(r) { console.log(r.name); });",
      "});",
      "</script>",
      "</div>",
    ].join("");

    const relocated = relocateStoredInlineScripts(html);
    expect(relocated.html).not.toContain("<script");
    expect(relocated.deferredScripts).toContain("DOMContentLoaded");
    expect(relocated.deferredScripts).toContain("recordsForSchema");
    expect(relocated.deferredScripts).toContain('__ostrata_blocked_drop__');
    expect(relocated.deferredScripts).not.toContain("addEventListener('drop'");
    expect(relocated.deferredScripts).not.toContain("..addEventListener");
  });

  it("neutralizeStoredInlineScript does not introduce syntax errors", () => {
    const source = 'colEl.addEventListener("drop", function() {});';
    const prepared = neutralizeStoredInlineScript(source);
    expect(prepared).toBe('colEl.addEventListener("__ostrata_blocked_drop__", function() {});');
  });

  it("strips inline drag/drop attributes from kanban markup", () => {
    const html =
      '<div ondrop="moveCard(event)" ondragover="allowDrop(event)" draggable="true" ondragstart="start(event)">Card</div>';
    const cleaned = stripKanbanInlineHandlers(html);
    expect(cleaned).not.toContain("ondrop=");
    expect(cleaned).not.toContain("ondragover=");
    expect(cleaned).not.toContain("ondragstart=");
    expect(cleaned).toContain('draggable="true"');
  });
});
