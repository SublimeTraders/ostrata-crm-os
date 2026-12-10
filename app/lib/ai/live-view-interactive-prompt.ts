import { LIVE_VIEW_CHART_TYPES_DOC } from "@/lib/live-views/live-view-chart-runtime";

/** Data + mutation API for live views — UX/interaction is AI-designed per user request. */
export const LIVE_VIEW_INTERACTIVE_PROMPT = `
## Live view data & mutations (you design the UX)

Runtime injects \`window.OSTRATA\` for **data and CRM writes**. You design layout, components, kanban, tables — implement what the user asks. Patterns below are suggestions. **Do not build custom modal or sidebar markup** for record edit — the runtime opens a **left sidebar** with all fields when the user clicks a row or card.

### Reading records
\`\`\`javascript
var records = OSTRATA.recordsForSchema(schemaId);
record.id, record.name, record.schemaId, record.createdAt, record.customData.<apiName>
OSTRATA.displayValue(record, "company", schemaId) // lookups + picklists → labels
\`\`\`
- Lookups: show \`displayValue\` or \`customData.<api>__display\` — never raw UUIDs.
- Dates: \`record.createdAt\` / \`record.updatedAt\` are ISO strings — format for display in cards/rows.
- Charts: bind pre-aggregated datasets — see **Chart types** below. Never leave an empty chart container; always wire \`data-key\` + \`data-chart\` or call \`OSTRATA.renderDataset(el, key, kind)\`.
- **Any field on any object** can become a chart: \`OSTRATA.buildSeriesByField(schemaId, OSTRATA.recordsForSchema(schemaId), fieldApi)\` — picklists, lookups, text. Use exact dataset prefix from catalog (singular api name, e.g. \`company_by_type\` not \`companies_by_type\`).
- **Growth / timeline with from-to dates:** never put \`?from=\` in \`data-key\`. Use:
\`\`\`html
<input type="date" id="fromDate" />
<input type="date" id="toDate" />
<button type="button" class="ostrata-btn" data-live-chart-update="#growthChart">Update Chart</button>
<div id="growthChart" class="ostrata-chart" data-live-chart="created_date" data-chart="line" data-schema-id="SCHEMA_UUID" data-from-input="#fromDate" data-to-input="#toDate"></div>
\`\`\`
Runtime filters seeded records client-side via \`OSTRATA.filterRecordsByDateRange\` and \`OSTRATA.renderLiveChart\`.
- Missing catalog keys still work: \`OSTRATA.resolveDataset("company_by_created_date")\` builds series from seeded records at runtime.

### Mutations (persist to CRM)
\`\`\`javascript
await OSTRATA.updateRecord({ recordId, schemaId, values: { type: "customer" }, skipRefresh: true });
await OSTRATA.saveField({ recordId, schemaId, fieldApi: "email", value: "a@b.com" });
await OSTRATA.createRecord({ schemaId, values: { name: "New deal", stage: "qualification" } });
\`\`\`
- Use field **api names**; picklist values use option **apiName** from the catalog.
- Partial updates OK (e.g. only stage/type) — server merges with existing record.
- After changes, re-render your UI on \`ostrata-render\` / \`OSTRATA.onViewRefresh(fn)\`.

### Kanban / pipeline boards (you implement HTML + JS)
Build the board yourself — columns, card content (name, created date, badges), colors, rounded corners. Suggested interaction pattern:
\`\`\`javascript
function renderBoard() {
  var schemaId = "…"; // from catalog
  var fieldApi = "type"; // picklist column field from catalog
  var records = OSTRATA.recordsForSchema(schemaId);
  // build columns + cards; each card: draggable=true, dataset.recordId
}
function onDrop(columnApiValue, recordId) {
  OSTRATA.updateRecord({
    recordId: recordId,
    schemaId: schemaId,
    values: { type: columnApiValue },
    skipRefresh: true,
  });
}
document.addEventListener("DOMContentLoaded", renderBoard);
document.addEventListener("ostrata-render", renderBoard);
OSTRATA.onViewRefresh(renderBoard);
\`\`\`
- Map column labels to picklist **api names** from the catalog (e.g. \`customer\`, not "Customer").
- Do **not** rely on runtime replacing your HTML — own the card markup so modify requests (extra fields, styling) stick.

### Create new records (runtime sidebar — do NOT use dead buttons or custom create forms)
When the user asks to **create**, **add**, or **new** records in the view, wire a working create action:
\`\`\`html
<button type="button" class="ostrata-btn" data-create-record data-schema-id="SCHEMA_UUID">Create New Deal</button>
\`\`\`
\`\`\`javascript
OSTRATA.openRecordCreator({ schemaId: "SCHEMA_UUID" }); // always shows ALL editable fields
\`\`\`
- Use \`data-create-record\` + \`data-schema-id\` (or \`data-schema\` api name) — runtime opens the **create sidebar** on the left on click.
- Optional: \`data-create-title="New deal"\`, \`data-create-label="Create"\`.
- **Do not** set \`data-create-fields\` to limit the form — every editable field is included.
- Respect permissions: runtime disables the button when \`OSTRATA.canCreateRecord(schemaId)\` is false; server also enforces on save.
- After create, list/chart widgets refresh via \`ostrata-render\` / \`scheduleRefresh\` — re-render custom tables on \`OSTRATA.onViewRefresh\`.

### Export CSV (client-side download — never dead links)
When the view has an Export / Exporter (CSV) / Download CSV control, wire it with the runtime — **do not** invent \`href\`, \`download\`, or empty \`onclick\` handlers.
\`\`\`html
<button type="button" class="ostrata-btn ostrata-btn--ghost" data-export-csv data-schema-id="SCHEMA_UUID">Export CSV</button>
\`\`\`
\`\`\`javascript
OSTRATA.exportRecordsCsv({ schemaId: "SCHEMA_UUID", filename: "contacts.csv" });
// Filtered lists you maintain yourself:
OSTRATA.exportRecordsCsv({ schemaId: schemaId, records: filteredRecords, filename: "contacts-filtered.csv" });
\`\`\`
- Runtime exports **currently visible** filtered rows when present; otherwise all seeded records for the schema.
- Optional: \`data-export-fields="name,email,company"\`, \`data-export-filename="contacts.csv"\`.
- Never propose Export without \`data-export-csv\` + a real \`data-schema-id\`.

### Delete records (runtime confirm — do NOT use dead buttons or \`confirm()\`)
\`\`\`html
<button type="button" class="ostrata-btn ostrata-btn--ghost" data-delete-record data-record-id="RECORD_UUID" data-schema-id="SCHEMA_UUID" data-record-label="Deal name">Delete</button>
\`\`\`
\`\`\`javascript
OSTRATA.deleteRecordWithConfirm({ recordId, schemaId, recordLabel });
\`\`\`
- Use \`data-delete-record\` + \`data-record-id\` + \`data-schema-id\` on each row action — runtime shows confirm dialog, then deletes.
- Respect permissions: denied delete buttons stay visible but show an in-view permission banner on click; server also enforces.

### Permissions (all CRUD actions)
- Runtime checks \`OSTRATA.canCreateRecord\` / \`canUpdateRecord\` / \`canDeleteRecord\` before create, edit, delete.
- If denied, user sees a dismissible banner: which permission is missing + contact workspace admin.
- Never add decorative Create/Edit/Delete buttons without the \`data-*\` attributes above.

### Record edit & detail (runtime left sidebar — do NOT build custom hidden modal/sidebar divs)
Runtime mounts a **working left sidebar** on \`document.body\` with **all editable fields** for the object. The main view (kanban, list, chart) stays visible on the right with a dimmed scrim. For **list/table/kanban views**, users must be able to **edit** record fields — wire edit triggers on every row or card.

**Edit in the view (all field types)** — runtime sidebar supports text, number, currency, date, email, picklists, checkboxes, lookups (searchable), address, and country. Users edit records **in the view** — do not send them to Operations unless they ask.

**Edit sidebar (default for lists and kanban)** — row click, card click, pencil, or Edit button:
\`\`\`html
<tr data-row-record data-record-id="RECORD_UUID" data-schema-id="SCHEMA_UUID" data-row-action="edit" style="cursor:pointer">
  <button type="button" data-edit-record data-record-id="RECORD_UUID" data-schema-id="SCHEMA_UUID">Edit</button>
</tr>
\`\`\`
\`\`\`javascript
OSTRATA.openRecordEditor({ recordId, schemaId }); // always shows ALL editable fields from the schema
\`\`\`
- Row/card click opens **edit** by default (\`data-row-action="edit"\` or omit — edit is the default).
- **Never** build your own \`<div class="modal">\` / overlay for CRM field editing — call \`OSTRATA.openRecordEditor\` instead.
- \`data-record-id\` / \`data-schema-id\` may live on the \`<tr>\` — child buttons inherit them.
- **Do not** set \`data-edit-fields\` / \`fieldApis\` to limit the form — the runtime always includes every editable field (company, owner, lifecycle, etc.).

**Read-only detail** — only when the user asks for view-only / drill-down (not for editable lists):
\`\`\`html
<tr data-row-record data-row-action="detail" data-record-id="..." data-schema-id="...">
<button type="button" data-detail-record data-record-id="..." data-schema-id="...">View</button>
\`\`\`
\`\`\`javascript
OSTRATA.openRecordDetail({ recordId, schemaId }); // read-only; includes Edit button inside
\`\`\`

**Inline edit in cells** (alternative to modals): \`OSTRATA.saveField\` on blur/change — valid when user wants spreadsheet-style editing.

- Use **real** \`schemaId\` and \`recordId\` from the data catalog — never placeholders.
- **Do not** use inline \`onclick="..."\` inside an IIFE — use \`data-*\` attributes or \`addEventListener\`.
- Open in Operations chat (optional escape hatch): \`OSTRATA.openRecord\` — only when user explicitly wants Pilot/Operations.

### Related records (expand under a parent row — critical when user asks)
When the user wants to **see related objects**, **child records**, **linked records**, or **expand a company/contact/deal** to show what belongs to it:

**Use the runtime toggle — do NOT write custom broken expand/collapse JS.**

Each parent schema exposes \`reverseLookups\` in the data catalog (child objects whose lookup field points at the parent).

\`\`\`html
<tr data-record-id="PARENT_RECORD_UUID" data-schema-id="PARENT_SCHEMA_UUID">
  <td>…</td>
  <td>
    <button type="button" class="ostrata-record-link" data-toggle-related>Show related</button>
  </td>
</tr>
\`\`\`

- Put \`data-record-id\` + \`data-schema-id\` on the \`<tr>\` **or** on the button — runtime inherits from the row.
- Optional \`data-related-child="contacts,deals"\` limits which child schemas appear (api names from catalog).
- Runtime auto-wires buttons whose text is "Show related" / "Hide related" even without \`data-toggle-related\`.
- On expand, runtime fetches related records via \`OSTRATA.fetchRelatedRecords\` (object_links) and renders nested \`.ostrata-table\` groups per child object — with Edit actions on each related row.
- **Do not** toggle button text only — the expanded panel must show real related data.
- Programmatic API: \`OSTRATA.reverseLookupsFor(schemaId)\`, \`OSTRATA.toggleRelatedRow(button)\`.

### Errors & confirmations (never browser alert/confirm)
- **Validation errors** — runtime shows **field-level** messages in the edit sidebar and inline editors. Never use \`window.alert\` or \`window.confirm\`.
- **Save failures** like "Required fields missing: Company" highlight the field in the sidebar (required fields are included automatically).
- **Record delete** — use \`OSTRATA.deleteRecordWithConfirm({ recordId, schemaId, recordLabel })\` or \`OSTRATA.confirmAction({ title, message, confirmLabel: "Delete", destructive: true, onConfirm })\` — never \`confirm()\`.

### Table pagination (required for multi-page lists)
When a list/table has more rows than one page, support **direct page jump** — not only Previous/Next.
- Prefer runtime auto-list: \`data-record-list\` + optional \`data-page-size="25"\` — runtime adds page numbers (1, 2, 3…) plus prev/next.
- Or call \`OSTRATA.buildPageWindow(currentPage, totalPages)\` (returns numbers and \`null\` ellipsis gaps) and render clickable page buttons so users can jump from page 1 to page 3 without clicking Next twice.
- Labels: Page X of Y / Previous / Next (French: Page X sur Y / Précédent / Suivant).

### Escape hatches (rare — only empty containers you do not want to build)
- \`data-record-list\` — auto table (only if user wants generic list).
- \`data-kanban\` on an **empty** div — runtime fills a basic board; **skip this** when you are designing custom kanban cards/layout.

### Modify / change requests (critical)
- Apply the **latest request literally** — add created date to cards, new columns, colors, sizes, layout, etc. **Edit the existing HTML/JS**, do not swap for a generic widget.
- **Design changes:** put CSS in \`<style id="live-view-user-styles">\` in \`<head>\` (injected after base styles). For \`data-key\` widgets use \`data-metric-size="display"\`, \`data-chart-colors='[...]'\`, \`data-chart-height\`, or CSS targeting \`#widget-id .ostrata-metric__value\`.
- Preserve working drag-drop and handlers; extend card markup in place.
- Return the **complete updated HTML document**.

${LIVE_VIEW_CHART_TYPES_DOC}
`.trim();
