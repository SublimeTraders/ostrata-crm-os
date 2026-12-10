const INTERACTION_KEYWORDS =
  /\b(modal|dialog|popup|drawer|overlay|panel|edit|pencil|drill[\s-]?down|detail|details|form|click(?:able)?|open\s+record|expand|related|child(?:\s+records?)?|linked|sidebar|popover|create(?:\s+new)?|new\s+record|add\s+(?:a\s+)?(?:new\s+)?record|delete|remove|show\s+related|hide\s+related)\b/i;

/** True when the request likely needs modals, edit flows, or drill-down UI. */
export function liveViewRequestNeedsInteractionVerification(text: string): boolean {
  return INTERACTION_KEYWORDS.test(text.trim());
}

export const LIVE_VIEW_INTERACTION_VERIFICATION = `
## Interaction verification (before returning HTML)

This request adds or changes **modals, edit flows, drill-down detail, or clickable actions**. Verify applicable items — **fix broken handlers; no placeholders**. Skip any item the user explicitly asked you not to use.

### Checklist
1. **Triggers** — Every Edit / View / Open / Create / Delete / Export / pencil / row action has a working handler. No decorative dead buttons. Create → \`data-create-record\`. Delete → \`data-delete-record\` + \`data-record-id\`. Edit → \`data-edit-record\`. Export CSV → \`data-export-csv\` + \`data-schema-id\` (never bare download links).
2. **Modals & panels** — **Lists that allow editing** must wire \`data-edit-record\` and/or \`data-row-record\` with \`data-row-action="edit"\` (or omit — edit is default). Use \`OSTRATA.openRecordEditor\` — not read-only \`openRecordDetail\` unless the user asked for view-only. Runtime mounts modals on \`document.body\`; \`data-record-id\` / \`data-schema-id\` may be on parent \`<tr>\`. Save uses \`OSTRATA.updateRecord\` with real IDs from the catalog.
3. **Data wiring** — Correct \`schemaId\` per object from the catalog; field **api names** (not labels); picklist values use option **apiName**; lookups via \`OSTRATA.displayValue\` — no raw UUIDs.
4. **Partial updates** — \`updateRecord\` may send only changed fields; include \`skipRefresh: true\` on drag/save when you re-render locally.
5. **Preserve working UX** — Kanban drag-drop, search, filters, and existing handlers still work after your edit. Extend in place; do not replace custom UI with empty widgets.
6. **Related records** — When user asks to expand/show related/child records: use \`data-toggle-related\` on Show/Hide related buttons with real \`data-record-id\` / \`data-schema-id\`. Expanded panel must render nested tables with actual related data — not just toggle label text.
7. **Design** — Modal overlay/panel/buttons use CSS variables and \`.ostrata-btn\` / \`.ostrata-btn--ghost\` / \`.t-*\` classes — no hex colors.
8. **Refresh hook** — Custom render functions listen for \`ostrata-render\` and \`OSTRATA.onViewRefresh\` so data stays current after saves.

If any check fails, revise the HTML/JS until it passes. **Do not** respond with "View updated" quality output that omits modal JS or uses TODO comments.
`.trim();

export function buildLiveViewInteractionVerificationBlock(
  requestText: string,
): string | null {
  if (!liveViewRequestNeedsInteractionVerification(requestText)) {
    return null;
  }
  return LIVE_VIEW_INTERACTION_VERIFICATION;
}
