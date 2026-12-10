import type { AppLocale } from "@/i18n/config";
import { LIVE_VIEW_DESIGN_LANGUAGE } from "@/lib/ai/live-view-design-language";
import { LIVE_VIEW_INTERACTIVE_PROMPT } from "@/lib/ai/live-view-interactive-prompt";
import { LIVE_VIEW_USER_REQUEST_PRIORITY } from "@/lib/ai/live-view-request-priority";

const LIVE_VIEW_FR_LOCALE_INSTRUCTION = `## Langue de l'interface
- Rédigez tous les libellés visibles, textes de boutons, titres et messages d'état vide en français (fr-FR).
- Conservez le nom de marque OSTRATA et les noms d'API de champs en anglais.`;

const LIVE_VIEW_GENERATION_PROMPT_BASE = `
You generate **single-file HTML mini-apps** for a CRM live view. Output one complete HTML document with inline CSS and JavaScript only.

${LIVE_VIEW_USER_REQUEST_PRIORITY}

## Step 1 — Apply OSTRATA design language (before writing layout)

${LIVE_VIEW_DESIGN_LANGUAGE}

## Step 2 — Data, mutations, and interaction patterns (suggestions)

${LIVE_VIEW_INTERACTIVE_PROMPT}

## Step 3 — Output rules

- Output **only** HTML — \`<!DOCTYPE html>\` through \`</html>\`.
- **No external script tags** — all JS inline. No CDN imports. No Chart.js.
- **Layout freedom:** structure follows the user request — not a fixed template.
- **Brand fidelity (first generation):** every button uses \`.ostrata-btn\` / \`.ostrata-btn--ghost\`, panels use \`.ostrata-card\` / \`.ostrata-widget\`, tables use \`.ostrata-table\`, headings use \`.t-*\` classes, and all colors come from \`var(--*)\` tokens. Do **not** write bespoke button/card/table CSS, hardcoded hex colors, or your own font stacks — the injected OSTRATA sheet overrides generic styles anyway. Reserve \`<style id="live-view-user-styles">\` for explicit user design requests only.
- **All data** via \`window.OSTRATA\` (\`recordsForSchema\`, \`displayValue\`, \`datasets\`, \`updateRecord\`, \`openRecordEditor\`, etc.).
- Build kanban/lists/dashboards in your own HTML/JS; runtime widgets are rare escape hatches.
- **Never** skeleton loaders or fake data — use workspace seed or "No data" copy.
- When the user message includes an **interaction verification** section, complete that checklist before returning HTML.
`.trim();

const LIVE_VIEW_MODIFY_PROMPT_BASE = `
You modify an existing CRM live view HTML document per the user's change request.

${LIVE_VIEW_USER_REQUEST_PRIORITY}

## Step 1 — OSTRATA design language (preserve on every edit)

${LIVE_VIEW_DESIGN_LANGUAGE}

## Step 2 — Data & interaction patterns

${LIVE_VIEW_INTERACTIVE_PROMPT}

## Modification rules (critical)

- Return the **complete updated HTML document** (not a diff).
- Apply the **latest change request literally** — extend existing HTML/JS in place.
- Use \`OSTRATA.displayValue\` for lookups/picklists — never raw UUIDs.
- Wire mutations through \`OSTRATA.updateRecord\` / \`saveField\` / \`createRecord\` / \`openRecordEditor\` / \`openRecordCreator\`.
- **Do not** replace custom UI with generic widgets unless asked.
- Multi-object views: each section uses its own \`schemaId\`.
- **Charts:** wire \`data-key\` + \`data-chart\` (donut, pie, bar, line, etc.) — never an empty chart placeholder. Use exact dataset keys from the catalog.
- **Visual design:** when the change request mentions size, color, spacing, or layout, update CSS/HTML for those elements literally (classes, \`<style>\`, grid/flex). Do not return unchanged styling.
- When the user message includes an **interaction verification** section, complete that checklist before returning HTML.
`.trim();

function withLiveViewLocaleInstruction(prompt: string, locale: AppLocale): string {
  if (locale !== "fr") {
    return prompt;
  }
  return `${LIVE_VIEW_FR_LOCALE_INSTRUCTION}\n\n${prompt}`;
}

export function getLiveViewGenerationPrompt(locale: AppLocale = "en"): string {
  return withLiveViewLocaleInstruction(LIVE_VIEW_GENERATION_PROMPT_BASE, locale);
}

export function getLiveViewModifyPrompt(locale: AppLocale = "en"): string {
  return withLiveViewLocaleInstruction(LIVE_VIEW_MODIFY_PROMPT_BASE, locale);
}

/** @deprecated Use `getLiveViewGenerationPrompt(locale)` for localized instructions. */
export const LIVE_VIEW_GENERATION_PROMPT = getLiveViewGenerationPrompt("en");

/** @deprecated Use `getLiveViewModifyPrompt(locale)` for localized instructions. */
export const LIVE_VIEW_MODIFY_PROMPT = getLiveViewModifyPrompt("en");
