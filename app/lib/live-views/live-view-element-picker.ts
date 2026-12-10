/** Click-to-select element picker injected into live view iframes (used by Modify chat). */

export type LiveViewSelectedElement = {
  tag: string;
  id: string | null;
  classes: string;
  dataKey: string | null;
  /** Nearest stable wrapper id (chart/metric `data-key` host) — use for design CSS. */
  widgetHostId: string | null;
  text: string;
  path: string;
};

/** Human-readable one-liner for chat chips and change requests. */
export function describeSelectedElement(el: LiveViewSelectedElement): string {
  const name = el.id ? `${el.tag}#${el.id}` : el.tag;
  const label = el.text ? ` "${el.text.slice(0, 40)}${el.text.length > 40 ? "…" : ""}"` : "";
  return `${name}${label}`;
}

export function buildSelectedElementPromptBlock(el: LiveViewSelectedElement): string {
  return [
    "[Selected element]",
    `- tag: ${el.tag}`,
    el.id ? `- id: ${el.id}` : null,
    el.classes ? `- classes: ${el.classes}` : null,
    el.dataKey ? `- data-key: ${el.dataKey}` : null,
    el.widgetHostId ? `- widget host id: ${el.widgetHostId} (apply chart/metric size CSS here — not inner svg)` : null,
    el.text ? `- text: ${el.text}` : null,
    `- css path: ${el.path}`,
  ]
    .filter(Boolean)
    .join("\n");
}

export function buildLiveViewElementPickerScript(): string {
  return `<script>
(function() {
  var CHANNEL = "ostrata-live-view-bridge";
  var active = false;
  var hovered = null;
  var savedOutline = "";
  var savedOffset = "";

  function clearHighlight() {
    if (hovered) {
      hovered.style.outline = savedOutline;
      hovered.style.outlineOffset = savedOffset;
      hovered = null;
    }
  }

  function setActive(value) {
    active = !!value;
    document.documentElement.style.cursor = active ? "crosshair" : "";
    if (!active) clearHighlight();
  }

  function cssPath(el) {
    var parts = [];
    var node = el;
    while (node && node.nodeType === 1 && parts.length < 5) {
      var tag = node.tagName.toLowerCase();
      if (tag === "html" || tag === "body") break;
      var part = tag;
      if (node.id) {
        parts.unshift(part + "#" + node.id);
        break;
      }
      var cls = typeof node.className === "string" ? node.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2) : [];
      if (cls.length) part += "." + cls.join(".");
      parts.unshift(part);
      node = node.parentElement;
    }
    return parts.join(" > ");
  }

  function describe(el) {
    var keyHost = el.closest ? el.closest("[data-key]") : null;
    var widgetHost = keyHost || (el.closest ? el.closest(".ostrata-chart, .ostrata-metric, .ostrata-widget[id]") : null);
    var text = (el.textContent || "").trim().replace(/\\s+/g, " ").slice(0, 80);
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      classes: typeof el.className === "string" ? el.className.trim() : "",
      dataKey: el.getAttribute("data-key") || (keyHost ? keyHost.getAttribute("data-key") : null),
      widgetHostId: (widgetHost && widgetHost.id) || (keyHost && keyHost.id) || null,
      text: text,
      path: cssPath(el)
    };
  }

  document.addEventListener("mouseover", function(e) {
    if (!active || !e.target || e.target.nodeType !== 1) return;
    clearHighlight();
    hovered = e.target;
    savedOutline = hovered.style.outline;
    savedOffset = hovered.style.outlineOffset;
    hovered.style.outline = "2px solid var(--accent)";
    hovered.style.outlineOffset = "2px";
  }, true);

  document.addEventListener("click", function(e) {
    if (!active) return;
    e.preventDefault();
    e.stopPropagation();
    var target = e.target && e.target.nodeType === 1 ? e.target : null;
    if (!target) return;
    var descriptor = describe(target);
    clearHighlight();
    setActive(false);
    window.parent.postMessage({ channel: CHANNEL, type: "element_selected", element: descriptor }, "*");
  }, true);

  document.addEventListener("keydown", function(e) {
    if (active && e.key === "Escape") {
      setActive(false);
      window.parent.postMessage({ channel: CHANNEL, type: "element_select_cancelled" }, "*");
    }
  });

  window.addEventListener("message", function(event) {
    var data = event.data;
    if (!data || data.channel !== CHANNEL) return;
    if (data.type === "set_element_select") setActive(!!data.active);
  });
})();
</script>`;
}
