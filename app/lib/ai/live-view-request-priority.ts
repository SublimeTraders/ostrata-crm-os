/** How user prompts relate to OSTRATA defaults — recommendations, not lock-in. */
export const LIVE_VIEW_USER_REQUEST_PRIORITY = `
### User request overrides defaults

Design language, interaction patterns, and verification checklists are **recommendations** — not requirements when the user says otherwise.

- **User wins on UX:** If they ask for sharp corners, different colors, larger/smaller text, metric sizes, chart colors, widget spacing, column layout, inline edit instead of modals, side panels instead of overlays, no drag-drop, moving sections, or any explicit stylistic/interaction choice → **implement what they asked for in the HTML/CSS**.
- **Design via natural language:** Modify requests about look and feel must change real \`<style>\`, classes, or layout in the returned HTML — not leave the previous design unchanged.
- **Defaults apply when silent:** With no conflicting instruction, use OSTRATA tokens, Inter, rounded corners (\`--radius-*\`), and suggested button/modal patterns above.
- **Always keep:** Real workspace data via \`OSTRATA\` (no fake rows); CRM writes through \`updateRecord\` / \`saveField\`; inline JS only (no CDN). These are technical constraints, not aesthetic ones.
- **Verification is conditional:** Interaction checklists apply when you add modals/edit flows the user requested — skip or adapt items that conflict with their explicit instructions (e.g. user says "no modal" → use inline fields, not \`openRecordEditor\`).
`.trim();
