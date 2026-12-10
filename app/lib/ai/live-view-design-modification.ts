const DESIGN_KEYWORDS =
  /\b(bigger|smaller|larger|size|sized|font|typography|color|colour|palette|spacing|padding|margin|layout|position|move|reorder|swap|align|left|right|center|centre|width|height|taller|shorter|wider|narrower|accent|visual|design|style|styled|metric|kpi|chart|donut|pie|grid|gap|column|row|bold|rounded|sharp|corner|background|surface|theme|prominent|emphasis|highlight|much\s+larger|much\s+bigger)\b/i;

/** True when the user is asking to change visual design, not just data or structure labels. */
export function liveViewRequestNeedsDesignVerification(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.includes("[Selected element]") || DESIGN_KEYWORDS.test(trimmed);
}

/** Always included on modify turns — explains how design survives runtime re-render. */
export const LIVE_VIEW_DESIGN_MODIFY_HINT = `
## Visual design (Modify — critical runtime behavior)

**We do not block design changes in code.** OSTRATA injects base styles, then your \`<style id="live-view-user-styles">\` last so your CSS wins.

**Widgets with \`data-key\` are re-rendered on load** — inner HTML inside those containers is replaced. Design changes must use one of:

1. **\`<style id="live-view-user-styles">\` in \`<head>\`** — target stable wrappers, e.g. \`#total-companies .ostrata-metric__value { font-size: var(--text-5xl) !important; }\` or layout on \`.ostrata-grid\`, section \`id\`s.
2. **Attributes on the \`data-key\` container** (survive re-render):
   - Metrics: \`data-metric-size="display|xl|lg|md|sm"\` and/or stable \`id\` on the widget wrapper
   - Charts: \`data-chart-colors='["var(--accent)","var(--success)"]'\`, \`data-chart-height="320"\`, \`data-chart-radial-size="320"\` (donut/pie), or \`data-chart-size="lg|xl"\`
   - **Never style inner \`svg\` directly** — runtime replaces chart markup. Target the wrapper \`#widgetHostId\` or \`[data-key]\` element.
3. **CSS variables on chart wrappers** (in \`#live-view-user-styles\`): \`#dealsChart { --lv-chart-radial-size: 320px; --lv-chart-min-height: 360px; }\`
4. **Layout** — reorder sections in HTML, change grid columns, flex order.

Apply **every** detail in the change request (size **and** colors **and** layout). Do not partially update. Use \`!important\` in user styles when overriding \`.ostrata-metric__value\` or chart sizing.

**\`[Selected element]\` block:** when present, the user picked an element in the canvas. If they selected an inner chart \`svg\`, apply size/color changes to the **widget host id** / \`[data-key]\` wrapper — not the svg. Add or update \`#live-view-user-styles\` rules on that wrapper plus \`data-chart-radial-size\` / \`data-chart-height\` attributes so changes survive chart re-render.
`.trim();

export const LIVE_VIEW_DESIGN_MODIFICATION = `
## Visual design verification (apply the user's aesthetic request literally)

The user asked to change **look and feel**. You must change **CSS/HTML/attributes** — not only reply "View updated".

### Checklist before returning HTML
1. **\`<style id="live-view-user-styles">\`** present in \`<head>\` when changing colors, sizes, or spacing — or use \`data-metric-size\` / \`data-chart-colors\` on widgets.
2. **Every requirement addressed** — if they asked for bigger metrics AND new chart colors AND layout, all three must appear in the document.
3. **Metrics** — \`data-metric-size="display"\` or CSS on \`#<widget-id> .ostrata-metric__value\` with large \`font-size\` (\`var(--text-5xl)\`, \`3.5rem\`, etc.).
4. **Charts** — \`data-chart-radial-size\` + \`data-chart-height\` on the \`data-key\` wrapper, and/or CSS \`#hostId { --lv-chart-radial-size: 320px; --lv-chart-min-height: 360px; }\` inside \`#live-view-user-styles\`. Do not resize inner \`svg\` only.
5. **Layout** — DOM order / grid columns updated when user asked to move or resize sections.
6. **Behavior preserved** — keep \`data-key\`, \`data-chart\`, create/edit/delete bindings.

Self-check: search the returned HTML for each user requirement (size words, color names, layout words). If missing, revise before responding.
`.trim();

export function buildLiveViewDesignVerificationBlock(requestText: string): string | null {
  if (!liveViewRequestNeedsDesignVerification(requestText)) {
    return null;
  }
  return LIVE_VIEW_DESIGN_MODIFICATION;
}
