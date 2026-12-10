/**
 * OSTRATA design language for live view generation — tokens and component styles only.
 * Synced with lib/live-views/live-view-base-styles.ts (injected into iframes).
 * Does NOT prescribe layout, grids, or widget structure.
 */
export const LIVE_VIEW_DESIGN_LANGUAGE = `
## OSTRATA design language (defaults — layout is yours)

The iframe injects the full token sheet and \`.ostrata-*\` / \`.t-*\` classes. **Match the main CRM app** unless the user asks for something different. You choose structure (tables, kanban, modals, dashboards); below governs **default look and feel**.

### Style cascade (how your CSS interacts with the brand sheet)
- The OSTRATA base stylesheet is injected **after** any generic \`<style>\` you write — on conflicts, the brand sheet wins. So for the default look, **use the \`.ostrata-*\` / \`.t-*\` classes and \`var(--*)\` tokens directly** instead of redefining component styles.
- One exception: \`<style id="live-view-user-styles">\` is re-injected **after** the base sheet and wins. Put **only user-requested design deviations** there (e.g. "make the total bigger", "teal charts"). Never put your default styling in that block on first generation.

### Colors (CSS variables — never hardcode hex/rgb/hsl)
**Surfaces** (layered depth, dark → light elevation):
- \`--surface-0\` — page background
- \`--surface-1\` — panels, column containers
- \`--surface-2\` — cards, inputs, nested panels
- \`--surface-3\` — hover rows, subtle emphasis
- \`--surface-4\` — strongest surface contrast

**Text:**
- \`--fg-1\` — primary body and headings
- \`--fg-2\` — secondary text
- \`--fg-3\` — labels, timestamps, column headers
- \`--fg-4\` — muted / disabled

**Borders:**
- \`--border-1\` — default dividers and card outlines
- \`--border-2\` — stronger separators
- \`--border-strong\` — emphasis borders

**Brand & semantic** (use tokens; when the user asks for bold color or larger accent areas, follow their request):
- \`--accent\`, \`--accent-hover\`, \`--accent-press\` — primary actions, key metrics, links
- \`--accent-fg\` — text on accent backgrounds
- \`--accent-soft\` — tinted badges/chips
- \`--accent-ring\` — focus rings (\`--shadow-focus\`)
- \`--success\` — positive states, won columns
- \`--warning\` — caution
- \`--danger\` — errors, destructive affordances

**Shadows:** \`--shadow-1\` (subtle), \`--shadow-2\` (cards), \`--shadow-3\` (modals), \`--shadow-focus\` (keyboard focus)

**Default:** use CSS variables above — not #fff, #333, or bootstrap grays. Never redefine \`:root\`. **Exception:** user explicitly requests specific colors or a different aesthetic → follow them (still prefer \`var(--*)\` when you can map their intent to tokens).

### Typography
**Font families** (already loaded — do not import fonts):
- \`--font-sans\` — **Inter** for all UI text
- \`--font-mono\` — JetBrains Mono for IDs, codes (use sparingly)

**Scale** (prefer classes over ad-hoc font-size):
| Class | Size token | Use |
|-------|------------|-----|
| \`.t-display\` | \`--text-5xl\` (56px) | Hero numbers |
| \`.t-headline\` | \`--text-3xl\` (32px) | Page heroes |
| \`.t-title\` | \`--text-xl\` (20px) | Modal titles, section heads |
| \`.t-subtitle\` | \`--text-lg\` (16px) | Subheads |
| \`.t-body\` | \`--text-md\` (14px) | Default prose |
| \`.t-body-sm\` | \`--text-sm\` (13px) | Secondary prose |
| \`.t-label\` | \`--text-xs\` (12px) | Field labels |
| \`.t-label-caps\` | \`--text-2xs\` (11px) | Section labels, column headers (uppercase) |
| \`.t-mono\` | mono \`--text-sm\` | Codes, IDs |

**Weights:** \`--weight-regular\` (400), \`--weight-medium\` (500), \`--weight-semibold\` (600), \`--weight-bold\` (700)

**Line height:** \`--lh-tight\`, \`--lh-snug\`, \`--lh-normal\`, \`--lh-relaxed\`

### Spacing & rounded corners
**Spacing** (padding, gaps, margins): \`--space-1\` (4px) through \`--space-10\` (40px) — use consistent rhythm.

**Border radius** (rounded edges — user often requests rounded cards/columns/buttons):
- \`--radius-xs\` (3px) — badges, small chips
- \`--radius-sm\` (5px) — buttons, inputs, small cards
- \`--radius-md\` (7px) — panels, modals, column containers
- \`--radius-lg\` (10px) — large cards when user wants softer corners

Apply via \`border-radius: var(--radius-md)\` on cards, columns, modals — not arbitrary px values.

### Motion
- \`--dur-fast\` (120ms) + \`--ease-out-quart\` for hovers and transitions
- Subtle only — no flashy animation unless user asks

### Buttons (use these patterns)
**Primary** — main action (Save, Submit, one per modal):
\`\`\`html
<button type="button" class="ostrata-btn">Save</button>
\`\`\`
- Background \`--accent\`, text \`--accent-fg\`, radius \`--radius-sm\`, height ~32px, font \`--text-sm\` medium

**Secondary / ghost** — Cancel, low-emphasis actions:
\`\`\`html
<button type="button" class="ostrata-btn ostrata-btn--ghost">Cancel</button>
\`\`\`
- Transparent bg, \`--fg-2\` text, \`--border-1\` border

**Text / link action** — open record, inline links:
\`\`\`html
<button type="button" class="ostrata-record-link">Open</button>
\`\`\`
- No border, \`--accent\` color, underline on hover

**Icon + label rows** — toolbar actions: ghost button + lucide-style SVG inline or text label; keep \`--space-2\` gap.

Do not invent pill buttons, gradient CTAs, or Material-style FABs.

### Surfaces & components (optional classes — not required layout)
- \`.ostrata-card\` / \`.ostrata-widget\` — bordered panel, \`--radius-md\`, \`--surface-0\` bg
- \`.ostrata-table\` — data tables with hover rows
- \`.ostrata-badge\` — small status chips (\`--accent-soft\` bg)
- \`.ostrata-metric\` — KPI number + label (use \`.t-display\` / \`.t-headline\` on \`.ostrata-metric__value\` when user wants larger numbers)
- \`.ostrata-empty\` — muted empty state copy

When the user asks to change sizes, colors, spacing, or layout via chat, edit CSS/classes in the HTML document — use typography classes, \`var(--*)\` tokens, \`<style>\` blocks, or grid/flex properties. Apply changes to the specific elements they refer to.

### Modals & overlays (when user asks for detail/edit dialogs)
**Default:** call runtime APIs — they use \`.ostrata-modal-overlay\` / \`.ostrata-modal-panel\` tokens automatically:
- **Edit (lists / modifiable views):** \`OSTRATA.openRecordEditor\` or \`data-edit-record\` / \`data-row-record\` (edit is default row action)
- **Detail (view-only when user asks):** \`OSTRATA.openRecordDetail\` or \`data-row-action="detail"\`
- **Email compose:** \`OSTRATA.composeEmail({ contactId, instructions? })\` or \`data-compose-email\` with \`data-contact-id\` — opens a bottom-center compose sheet in the parent app (not inside the iframe)

Custom modal HTML only when the user explicitly wants a bespoke layout — then use fixed overlay on \`document.body\`, \`.ostrata-modal-*\` classes, ghost Cancel + primary Save.

### What you do NOT have to use
- \`.ostrata-dashboard\`, \`.ostrata-grid\`, fixed widget templates — only if they fit your design
- \`data-record-list\`, \`data-kanban\` — escape hatches, not defaults

**You decide layout.** Tokens and button styles above are the brand **default** — user prompt overrides when explicit.
`.trim();
