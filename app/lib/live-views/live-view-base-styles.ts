/** Injected into every live view iframe — mirrors app/design-tokens.css + dashboard patterns. */

export type LiveViewTheme = "light" | "dark";

const INTER_FONT =
  '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap">';

/**
 * OSTRATA "Quiet Instrument" tokens + layout primitives.
 * Appended last in &lt;head&gt; so it wins over model-defined :root colors.
 */
export const LIVE_VIEW_BASE_STYLES_CSS = `
:root,
[data-theme="dark"] {
  color-scheme: dark;
  --surface-0: #383b42;
  --surface-1: oklch(0.382 0.012 267);
  --surface-2: oklch(0.412 0.011 267);
  --surface-3: oklch(0.452 0.010 267);
  --surface-4: oklch(0.502 0.009 267);
  --fg-1: oklch(0.965 0.004 267);
  --fg-2: oklch(0.820 0.006 267);
  --fg-3: oklch(0.720 0.008 267);
  --fg-4: oklch(0.600 0.008 267);
  --border-1: oklch(0.520 0.010 267);
  --border-2: oklch(0.580 0.010 267);
  --border-strong: oklch(0.650 0.010 267);
  --accent: oklch(0.797 0.167 75.9);
  --accent-hover: oklch(0.840 0.162 75.9);
  --accent-press: oklch(0.675 0.168 54.2);
  --accent-fg: oklch(0.155 0.008 75.9);
  --accent-soft: oklch(0.797 0.167 75.9 / 0.14);
  --accent-ring: oklch(0.797 0.167 75.9 / 0.40);
  --success: oklch(0.745 0.135 165);
  --warning: oklch(0.795 0.135 80);
  --danger: oklch(0.685 0.180 25);
  --shadow-1: 0 1px 2px 0 oklch(0 0 0 / 0.28);
  --shadow-2: 0 4px 12px -2px oklch(0 0 0 / 0.32), 0 2px 4px -1px oklch(0 0 0 / 0.22);
  --shadow-3: 0 16px 32px -8px oklch(0 0 0 / 0.40), 0 4px 8px -2px oklch(0 0 0 / 0.26);
  --shadow-focus: 0 0 0 3px var(--accent-ring);
}

[data-theme="light"] {
  color-scheme: light;
  --surface-0: oklch(0.985 0.003 240);
  --surface-1: oklch(0.970 0.004 240);
  --surface-2: oklch(0.950 0.005 240);
  --surface-3: oklch(0.920 0.006 240);
  --surface-4: oklch(0.885 0.007 240);
  --fg-1: oklch(0.205 0.010 240);
  --fg-2: oklch(0.385 0.010 240);
  --fg-3: oklch(0.545 0.010 240);
  --fg-4: oklch(0.685 0.008 240);
  --border-1: oklch(0.890 0.006 240);
  --border-2: oklch(0.825 0.008 240);
  --border-strong: oklch(0.745 0.010 240);
  --accent: oklch(0.797 0.167 75.9);
  --accent-hover: oklch(0.840 0.162 75.9);
  --accent-press: oklch(0.675 0.168 54.2);
  --accent-fg: oklch(0.155 0.008 75.9);
  --accent-soft: oklch(0.797 0.167 75.9 / 0.14);
  --accent-ring: oklch(0.797 0.167 75.9 / 0.40);
  --success: oklch(0.495 0.130 165);
  --warning: oklch(0.595 0.130 75);
  --danger: oklch(0.535 0.180 25);
  --shadow-1: 0 1px 2px 0 oklch(0.205 0.010 240 / 0.06);
  --shadow-2: 0 4px 12px -2px oklch(0.205 0.010 240 / 0.10), 0 2px 4px -1px oklch(0.205 0.010 240 / 0.05);
  --shadow-3: 0 16px 32px -8px oklch(0.205 0.010 240 / 0.18), 0 4px 8px -2px oklch(0.205 0.010 240 / 0.08);
  --shadow-focus: 0 0 0 3px var(--accent-ring);
}

:root {
  --font-sans: "Inter", "Inter var", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Helvetica, Arial, sans-serif;
  --font-mono: "JetBrains Mono", ui-monospace, "SF Mono", Menlo, Consolas, monospace;
  --text-2xs: 11px;
  --text-xs: 12px;
  --text-sm: 13px;
  --text-md: 14px;
  --text-lg: 16px;
  --text-xl: 20px;
  --text-2xl: 25px;
  --text-3xl: 32px;
  --text-4xl: 40px;
  --text-5xl: 56px;
  --lh-tight: 1.10;
  --lh-snug: 1.20;
  --lh-normal: 1.45;
  --lh-relaxed: 1.60;
  --tracking-tight: -0.022em;
  --tracking-snug: -0.012em;
  --tracking-caps: 0.08em;
  --weight-regular: 400;
  --weight-medium: 500;
  --weight-semibold: 600;
  --weight-bold: 700;
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-7: 28px;
  --space-8: 32px;
  --space-9: 36px;
  --space-10: 40px;
  --radius-xs: 3px;
  --radius-sm: 5px;
  --radius-md: 7px;
  --radius-lg: 10px;
  --ease-out-quart: cubic-bezier(0.25, 1, 0.5, 1);
  --dur-fast: 120ms;
  --dur-normal: 280ms;
  --measure: 68ch;
}

*, *::before, *::after { box-sizing: border-box; }

html, body {
  margin: 0;
  min-height: 100%;
  font-family: var(--font-sans);
  font-size: var(--text-md);
  line-height: var(--lh-normal);
  color: var(--fg-1);
  background: var(--surface-0);
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}

html {
  height: 100% !important;
  max-height: 100% !important;
  overflow-x: hidden !important;
  overflow-y: auto !important;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
}

body {
  min-height: 100%;
  height: auto !important;
  max-height: none !important;
  overflow: visible !important;
}

.t-display { font-size: var(--text-5xl); font-weight: var(--weight-bold); line-height: var(--lh-tight); letter-spacing: var(--tracking-tight); color: var(--fg-1); }
.t-headline { font-size: var(--text-3xl); font-weight: var(--weight-semibold); line-height: var(--lh-snug); letter-spacing: var(--tracking-snug); color: var(--fg-1); }
.t-title { font-size: var(--text-xl); font-weight: var(--weight-semibold); line-height: var(--lh-snug); letter-spacing: var(--tracking-snug); color: var(--fg-1); }
.t-subtitle { font-size: var(--text-lg); font-weight: var(--weight-medium); line-height: var(--lh-snug); color: var(--fg-1); }
.t-body { font-size: var(--text-md); font-weight: var(--weight-regular); line-height: var(--lh-normal); color: var(--fg-1); }
.t-body-sm { font-size: var(--text-sm); font-weight: var(--weight-regular); line-height: var(--lh-normal); color: var(--fg-2); }
.t-label { font-size: var(--text-xs); font-weight: var(--weight-medium); line-height: 1.3; color: var(--fg-3); }
.t-label-caps { font-size: var(--text-2xs); font-weight: var(--weight-semibold); line-height: 1.3; letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--fg-3); }
.t-mono { font-family: var(--font-mono); font-size: var(--text-sm); color: var(--fg-2); }

.ostrata-page { padding: var(--space-4); max-width: 100%; }
.ostrata-dashboard { border: 1px solid var(--border-1); border-radius: var(--radius-md); background: var(--surface-1); overflow: visible; }
.ostrata-dashboard__header { padding: var(--space-4) var(--space-4) var(--space-3); border-bottom: 1px solid var(--border-1); }
.ostrata-dashboard__title { margin: 0; font-size: var(--text-md); font-weight: var(--weight-semibold); color: var(--fg-1); }
.ostrata-dashboard__subtitle { margin: var(--space-1) 0 0; font-size: var(--text-xs); color: var(--fg-3); }

.ostrata-section { margin-bottom: var(--space-6); }
.ostrata-section__label { margin: 0 0 var(--space-3); font-size: var(--text-2xs); font-weight: var(--weight-semibold); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--fg-3); }
.ostrata-section__title { margin: 0 0 var(--space-3); font-size: var(--text-sm); font-weight: var(--weight-semibold); color: var(--fg-2); }

.ostrata-grid { display: grid; gap: var(--lv-grid-gap, var(--space-4)); }
.ostrata-grid--2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.ostrata-grid--3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
@media (max-width: 720px) {
  .ostrata-grid--2, .ostrata-grid--3 { grid-template-columns: 1fr; }
}

.ostrata-card, .ostrata-widget {
  border: 1px solid var(--border-1);
  border-radius: var(--radius-md);
  background: var(--surface-0);
  padding: var(--space-3);
  min-width: 0;
}
.ostrata-card--panel { background: var(--surface-2); }
.ostrata-widget--span-2 { grid-column: 1 / -1; }
.ostrata-widget__title { margin: 0 0 var(--space-3); font-size: var(--text-sm); font-weight: var(--weight-semibold); color: var(--fg-2); }

.ostrata-metric { display: flex; flex-direction: column; gap: var(--space-1); }
.ostrata-metric__value {
  font-size: var(--lv-metric-value-size, var(--text-3xl));
  font-weight: var(--weight-semibold);
  color: var(--lv-metric-value-color, var(--accent));
  line-height: var(--lh-tight);
}
.ostrata-metric__label { font-size: var(--text-xs); color: var(--fg-3); }

.ostrata-table { width: 100%; border-collapse: collapse; font-size: var(--text-sm); }
.ostrata-table th { text-align: left; padding: var(--space-2) var(--space-3); border-bottom: 1px solid var(--border-1); color: var(--fg-2); font-weight: var(--weight-medium); font-size: var(--text-xs); }
.ostrata-table td { padding: var(--space-2) var(--space-3); border-bottom: 1px solid var(--border-1); color: var(--fg-1); }
.ostrata-table tbody tr:hover td { background: var(--surface-2); }
.ostrata-table th:first-child,
.ostrata-table td:first-child,
.ostrata-table__cell {
  max-width: 16rem;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ostrata-pager {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  margin-top: var(--space-3);
  padding-top: var(--space-2);
  border-top: 1px solid var(--border-1);
  font-size: var(--text-sm);
  color: var(--fg-2);
}
.ostrata-pager__size { display: inline-flex; align-items: center; gap: var(--space-2); }
.ostrata-pager__size select {
  padding: 4px 8px;
  border: 1px solid var(--border-1);
  border-radius: var(--radius-sm);
  background: var(--surface-1);
  color: var(--fg-1);
  font: inherit;
}
.ostrata-pager__nav { display: inline-flex; flex-wrap: wrap; align-items: center; gap: var(--space-2); }
.ostrata-pager__pages { display: inline-flex; align-items: center; gap: 4px; }
.ostrata-pager__page, .ostrata-pager__btn {
  min-width: 2rem;
  padding: 4px 8px;
  font-size: var(--text-xs);
}
.ostrata-pager__ellipsis { padding: 0 4px; color: var(--fg-3); }

.ostrata-inline-input, .ostrata-inline-select {
  width: 100%;
  min-width: 0;
  padding: 6px 8px;
  border: 1px solid var(--border-1);
  border-radius: var(--radius-xs);
  background: var(--surface-2);
  color: var(--fg-1);
  font-family: var(--font-sans);
  font-size: var(--text-sm);
}
.ostrata-inline-input:focus, .ostrata-inline-select:focus {
  outline: none;
  border-color: var(--accent);
  box-shadow: var(--shadow-focus);
}
.ostrata-inline-name { display: flex; align-items: center; gap: var(--space-2); min-width: 0; max-width: 100%; }
.ostrata-record-link {
  display: block;
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  background: none;
  border: none;
  padding: 0;
  font: inherit;
  color: var(--accent);
  cursor: pointer;
  text-align: left;
}
.ostrata-record-link:hover { text-decoration: underline; }

.ostrata-chart {
  width: 100%;
  min-height: var(--lv-chart-min-height, 240px);
  --lv-chart-radial-size: 180px;
  --lv-chart-svg-max-width: 220px;
}
.ostrata-chart-wrap { width: 100%; }
.ostrata-chart__title {
  margin: 0 0 var(--space-3);
  font-size: var(--text-sm);
  font-weight: var(--weight-semibold);
  color: var(--fg-1);
  letter-spacing: var(--tracking-tight);
}
.ostrata-chart__body { width: 100%; }
.ostrata-chart__plot { width: 100%; }
.ostrata-chart__plot--bar { display: flex; gap: var(--space-2); align-items: stretch; min-height: 200px; }
.ostrata-chart__y-axis {
  display: flex; flex-direction: column; justify-content: space-between;
  flex: 0 0 2.5rem; padding: var(--space-1) 0 var(--space-6);
  font-size: var(--text-2xs); color: var(--fg-2); text-align: right;
}
.ostrata-chart__y-tick { line-height: 1; }
.ostrata-chart__bars {
  display: flex; align-items: flex-end; gap: var(--space-2);
  flex: 1; min-height: 160px; padding-bottom: var(--space-1);
  border-bottom: 1px solid var(--border-1);
}
.ostrata-chart__bar-col {
  display: flex; flex-direction: column; align-items: center;
  justify-content: flex-end; gap: var(--space-1); min-width: 0; height: 100%;
}
.ostrata-chart__bar-value {
  font-size: var(--text-2xs); font-weight: var(--weight-medium);
  color: var(--fg-2); line-height: 1;
}
.ostrata-chart__bar {
  width: 100%; max-width: 48px; min-height: 2px;
  border-radius: var(--radius-xs) var(--radius-xs) 0 0;
  transition: filter var(--dur-fast) var(--ease-out-quart);
}
.ostrata-chart__bar:hover { filter: brightness(1.08); }
.ostrata-chart__x-axis {
  display: flex; gap: var(--space-2); margin-top: var(--space-2);
  padding-left: calc(2.5rem + var(--space-2));
}
.ostrata-chart__x-label {
  flex: 1 1 0; min-width: 0; text-align: center;
  font-size: var(--text-2xs); color: var(--fg-2); line-height: var(--lh-snug);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.ostrata-chart__x-label--rotated {
  writing-mode: vertical-rl; transform: rotate(180deg);
  white-space: nowrap; max-height: 72px; text-overflow: ellipsis;
}
.ostrata-chart__plot--horizontal { display: flex; flex-direction: column; gap: var(--space-2); }
.ostrata-chart__hbar-row {
  display: grid; grid-template-columns: minmax(80px, 28%) 1fr auto;
  gap: var(--space-2); align-items: center;
}
.ostrata-chart__hbar-label {
  font-size: var(--text-xs); color: var(--fg-1); font-weight: var(--weight-medium);
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.ostrata-chart__hbar-track {
  height: 22px; background: var(--surface-2); border-radius: var(--radius-xs);
  overflow: hidden; border: 1px solid var(--border-1);
}
.ostrata-chart__hbar-fill { height: 100%; border-radius: inherit; min-width: 2px; }
.ostrata-chart__hbar-value {
  font-size: var(--text-xs); font-weight: var(--weight-semibold); color: var(--fg-1);
  font-variant-numeric: tabular-nums; min-width: 1.5rem; text-align: right;
}
.ostrata-chart__stacked-bar {
  display: flex; height: 28px; border-radius: var(--radius-sm);
  overflow: hidden; border: 1px solid var(--border-1); margin-bottom: var(--space-3);
}
.ostrata-chart__stack-seg { min-width: 2px; height: 100%; }
.ostrata-chart__legend {
  list-style: none; margin: var(--space-3) 0 0; padding: 0;
  display: flex; flex-direction: column; gap: var(--space-2);
}
.ostrata-chart__plot--radial {
  display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-4);
}
.ostrata-chart__svg {
  width: 100%; max-width: var(--lv-chart-svg-max-width); height: auto; display: block;
  color: var(--fg-2);
}
.ostrata-chart__svg--radial {
  flex: 0 0 var(--lv-chart-radial-size);
  max-width: var(--lv-chart-radial-size);
  width: var(--lv-chart-radial-size);
}
.ostrata-chart__legend-item {
  display: flex; align-items: center; gap: var(--space-2);
  font-size: var(--text-xs); color: var(--fg-1); line-height: var(--lh-snug);
}
.ostrata-chart__legend-swatch {
  flex: 0 0 10px; width: 10px; height: 10px; border-radius: 2px;
}
.ostrata-chart__legend-label { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
.ostrata-chart__legend-value {
  font-weight: var(--weight-semibold); font-variant-numeric: tabular-nums;
  color: var(--fg-1); white-space: nowrap;
}
.ostrata-chart__legend-pct { font-weight: var(--weight-normal); color: var(--fg-3); }
.ostrata-chart__donut-total {
  font-size: 22px; font-weight: var(--weight-semibold); fill: var(--fg-1);
}
.ostrata-chart__line { stroke: var(--accent); stroke-width: 2.5; stroke-linecap: round; stroke-linejoin: round; }
.ostrata-chart__area { fill: color-mix(in oklch, var(--accent) 22%, transparent); }
.ostrata-chart__grid-line { stroke: var(--border-1); stroke-width: 1; }
.ostrata-chart__axis-label { fill: var(--fg-2); font-size: 11px; font-family: var(--font-sans); }
.ostrata-chart__axis-label--x { font-size: 10px; }
.ostrata-chart__dot { stroke: var(--surface-0); stroke-width: 1.5; }
.ostrata-chart__plot--funnel { display: flex; flex-direction: column; gap: var(--space-2); align-items: center; }
.ostrata-chart__funnel-row { width: 100%; display: flex; justify-content: center; }
.ostrata-chart__funnel-bar {
  display: flex; align-items: center; justify-content: space-between; gap: var(--space-2);
  min-width: 120px; padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-xs); color: var(--accent-fg);
  font-size: var(--text-xs);
}
.ostrata-chart__funnel-label { font-weight: var(--weight-medium); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ostrata-chart__funnel-value { font-weight: var(--weight-semibold); font-variant-numeric: tabular-nums; flex-shrink: 0; }
.ostrata-chart__plot--treemap {
  display: flex; flex-wrap: wrap; gap: 2px; min-height: 180px;
  border-radius: var(--radius-sm); overflow: hidden;
}
.ostrata-chart__treemap-cell {
  display: flex; flex-direction: column; justify-content: center; align-items: flex-start;
  padding: var(--space-2); min-width: 64px; min-height: 56px;
  color: var(--accent-fg); font-size: var(--text-2xs);
}
.ostrata-chart__treemap-label { font-weight: var(--weight-medium); line-height: var(--lh-snug); }
.ostrata-chart__treemap-value { font-weight: var(--weight-semibold); font-variant-numeric: tabular-nums; margin-top: 2px; }
.ostrata-chart__gauge-track { fill: none; stroke: var(--surface-3); stroke-width: 14; stroke-linecap: round; }
.ostrata-chart__gauge-fill { fill: none; stroke: var(--accent); stroke-width: 14; stroke-linecap: round; }
.ostrata-chart__gauge-needle { stroke: var(--fg-1); stroke-width: 2.5; stroke-linecap: round; }
.ostrata-chart__gauge-hub { fill: var(--fg-1); }
.ostrata-chart__gauge-value { fill: var(--fg-1); font-size: 20px; font-weight: 600; font-family: var(--font-sans); }
.ostrata-chart__bars--waterfall { position: relative; min-height: 180px; align-items: stretch; }
.ostrata-chart__bars--waterfall .ostrata-chart__bar-col { position: relative; height: 180px; justify-content: flex-end; }
.ostrata-chart__waterfall-bar {
  position: absolute; left: 10%; right: 10%; border-radius: var(--radius-xs);
}
.ostrata-empty { margin: var(--space-4) 0; text-align: center; font-size: var(--text-sm); color: var(--fg-3); font-style: italic; }

.ostrata-related-panel__cell { padding: 0 !important; border-bottom: 1px solid var(--border-1); background: var(--surface-1); }
.ostrata-related-panel__content { margin: var(--space-3); padding: var(--space-3); background: var(--surface-2); }
.ostrata-related-group + .ostrata-related-group { margin-top: var(--space-4); }
.ostrata-related-group__title { margin-bottom: var(--space-2); color: var(--fg-3); }
.ostrata-related-table { margin-top: var(--space-2); }

.ostrata-btn {
  display: inline-flex; align-items: center; justify-content: center;
  height: 32px; padding: 0 var(--space-4);
  border: none; border-radius: var(--radius-sm);
  background: var(--accent); color: var(--accent-fg);
  font-family: var(--font-sans); font-size: var(--text-sm); font-weight: var(--weight-medium);
  cursor: pointer; transition: filter var(--dur-fast) var(--ease-out-quart);
}
.ostrata-btn:hover { filter: brightness(1.05); }
.ostrata-btn--ghost { background: transparent; color: var(--fg-2); border: 1px solid var(--border-1); }
.ostrata-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
  pointer-events: none;
}
.ostrata-btn--permission-denied {
  opacity: 0.55;
  cursor: not-allowed;
  border-style: dashed;
}
.ostrata-btn--danger { background: var(--danger); color: var(--accent-fg); }
.ostrata-btn--danger:hover { filter: brightness(1.05); }
.ostrata-permission-banner {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
  margin: 0 0 var(--space-4);
  padding: var(--space-3) var(--space-4);
  border: 1px solid color-mix(in oklch, var(--danger) 45%, var(--border-1));
  border-radius: var(--radius-sm);
  background: color-mix(in oklch, var(--danger) 12%, var(--surface-1));
  color: var(--fg-1);
}
.ostrata-permission-banner__text {
  margin: 0;
  font-size: var(--text-sm);
  line-height: var(--lh-relaxed);
}
.ostrata-permission-banner__dismiss {
  flex: 0 0 auto;
  border: none;
  background: transparent;
  color: var(--fg-2);
  font-size: var(--text-lg);
  line-height: 1;
  cursor: pointer;
  padding: 0 var(--space-1);
}
.ostrata-permission-banner__dismiss:hover { color: var(--fg-1); }

.ostrata-kanban { display: flex; gap: var(--space-3); overflow-x: auto; padding-bottom: var(--space-2); flex: 1 1 auto; min-height: 100%; align-self: stretch; }
.ostrata-kanban__column { flex: 0 0 240px; min-width: 200px; background: var(--surface-1); border: 1px solid var(--border-1); border-radius: var(--radius-md); padding: var(--space-3); }
.ostrata-kanban__column-title { margin: 0 0 var(--space-3); font-size: var(--text-xs); font-weight: var(--weight-semibold); letter-spacing: var(--tracking-caps); text-transform: uppercase; color: var(--fg-3); }
.ostrata-kanban__cards { display: flex; flex-direction: column; gap: var(--space-2); min-height: 80px; }
.ostrata-kanban__card { background: var(--surface-0); border: 1px solid var(--border-1); border-radius: var(--radius-sm); padding: var(--space-3); cursor: grab; transition: box-shadow var(--dur-fast) var(--ease-out-quart); }
.ostrata-kanban__card:hover { box-shadow: var(--shadow-1); }
.ostrata-kanban__card--dragging { opacity: 0.55; cursor: grabbing; }
.ostrata-kanban__column--drop-target { outline: 2px solid var(--accent); outline-offset: -2px; }
.ostrata-kanban__column--prospecting { border-top: 3px solid var(--fg-3); }
.ostrata-kanban__column--qualification { border-top: 3px solid color-mix(in oklch, var(--accent) 70%, var(--fg-3)); }
.ostrata-kanban__column--solution_review { border-top: 3px solid color-mix(in oklch, var(--accent) 55%, var(--surface-3)); }
.ostrata-kanban__column--proposal_sent { border-top: 3px solid var(--accent); }
.ostrata-kanban__column--negotiation { border-top: 3px solid var(--warning); }
.ostrata-kanban__column--closed_won { border-top: 3px solid var(--success); }
.ostrata-kanban__column--closed_lost { border-top: 3px solid var(--danger); }
.ostrata-kanban__column--working { border-top: 3px solid var(--accent); }
.ostrata-kanban__column--new { border-top: 3px solid var(--fg-3); }
.ostrata-kanban__column--in_progress { border-top: 3px solid var(--warning); }
.ostrata-kanban__column--open { border-top: 3px solid var(--fg-3); }
.ostrata-kanban__column--done { border-top: 3px solid var(--success); }
.ostrata-kanban__card-title { margin: 0; font-size: var(--text-sm); font-weight: var(--weight-medium); color: var(--fg-1); }
.ostrata-kanban__card-link { background: none; border: none; padding: 0; text-align: left; font: inherit; cursor: pointer; color: var(--fg-1); }
.ostrata-kanban__card-link:hover { color: var(--accent); text-decoration: underline; }
.ostrata-kanban__card-meta { margin: var(--space-1) 0 0; font-size: var(--text-xs); color: var(--fg-3); }

.ostrata-badge {
  display: inline-flex; align-items: center;
  padding: 2px var(--space-2); border-radius: var(--radius-xs);
  font-size: var(--text-2xs); font-weight: var(--weight-medium);
  background: var(--accent-soft); color: var(--fg-1);
  border: 1px solid color-mix(in oklch, var(--accent) 35%, var(--border-1));
}

.ostrata-modal-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-6);
  background: color-mix(in oklch, var(--surface-0) 65%, transparent);
}
.ostrata-record-panel-overlay {
  position: fixed;
  inset: 0;
  z-index: 10000;
  display: block;
  padding: 0;
  margin: 0;
  background: transparent;
  overflow: hidden;
  pointer-events: none;
}
.ostrata-record-panel-overlay--open {
  pointer-events: none;
}
.ostrata-record-panel-scrim {
  position: absolute;
  inset: 0;
  z-index: 1;
  background: oklch(0.08 0.01 240 / 0.55);
  cursor: pointer;
  opacity: 0;
  pointer-events: none;
  transition: opacity var(--dur-normal) var(--ease-out-quart);
}
[data-theme="light"] .ostrata-record-panel-scrim {
  background: oklch(0.205 0.01 240 / 0.35);
}
.ostrata-record-panel-overlay--open .ostrata-record-panel-scrim {
  opacity: 1;
  pointer-events: auto;
}
.ostrata-record-sidebar {
  position: absolute;
  top: 0;
  left: 0;
  bottom: 0;
  z-index: 2;
  width: min(320px, 92vw);
  max-width: 92vw;
  height: 100%;
  max-height: 100%;
  margin: 0;
  border-radius: 0;
  border-right: 1px solid var(--border-1);
  box-shadow: var(--shadow-md, 0 12px 40px oklch(0 0 0 / 0.35));
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: auto minmax(0, 1fr) auto;
  gap: 0;
  min-width: 0;
  overflow: hidden;
  background: var(--surface-1);
  color: var(--fg-1);
  transform: translate3d(-100%, 0, 0);
  transition: transform var(--dur-normal) var(--ease-out-quart);
  will-change: transform;
  box-sizing: border-box;
  isolation: isolate;
  pointer-events: auto;
}
.ostrata-record-panel-overlay--open .ostrata-record-sidebar {
  transform: translate3d(0, 0, 0);
}
@media (prefers-reduced-motion: reduce) {
  .ostrata-record-sidebar,
  .ostrata-record-panel-scrim {
    transition: none;
  }
}
.ostrata-record-sidebar__header {
  grid-row: 1;
  padding: var(--space-5) var(--space-5) var(--space-3);
  border-bottom: 1px solid var(--border-1);
  background: var(--surface-1);
}
.ostrata-record-sidebar__body {
  grid-row: 2;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: var(--space-4) var(--space-5);
}
.ostrata-record-sidebar__footer {
  grid-row: 3;
  display: flex;
  gap: var(--space-2);
  justify-content: flex-end;
  flex-wrap: wrap;
  flex-shrink: 0;
  padding: var(--space-3) var(--space-5) var(--space-5);
  border-top: 1px solid var(--border-1);
  background: var(--surface-1);
}
.ostrata-record-sidebar__footer .ostrata-btn {
  min-width: 5.5rem;
}
.ostrata-modal-panel {
  max-width: 560px;
  width: 100%;
  max-height: 85vh;
  overflow: auto;
  padding: var(--space-5);
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  box-shadow: var(--shadow-3);
}
.ostrata-record-sidebar.ostrata-modal-panel {
  width: min(320px, 92vw);
  max-width: 92vw;
  max-height: 100%;
  height: 100%;
  overflow: hidden;
  padding: 0;
  gap: 0;
}
.ostrata-record-sidebar.ostrata-card {
  padding: 0;
  border-radius: 0;
}

.ostrata-record-sidebar__body.ostrata-modal-body {
  min-height: 0;
}
.ostrata-modal-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--space-3);
  min-width: 0;
}
.ostrata-modal-title {
  margin: 0;
  min-width: 0;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ostrata-modal-close {
  flex-shrink: 0;
  font-size: 1.25rem;
  line-height: 1;
  min-width: 32px;
  padding: 0;
}
.ostrata-modal-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  min-height: 0;
}
.ostrata-record-sidebar__body.ostrata-modal-body {
  flex: 1 1 auto;
  min-height: 0;
}
.ostrata-modal-footer {
  display: flex;
  gap: var(--space-2);
  justify-content: flex-end;
  flex-wrap: wrap;
}
.ostrata-record-sidebar__footer.ostrata-modal-footer {
  display: flex;
}
.ostrata-modal-field {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}
.ostrata-modal-field--error .t-label { color: var(--danger); }
.ostrata-field-error {
  margin: var(--space-1) 0 0;
  font-size: var(--text-xs);
  line-height: var(--lh-normal);
  color: var(--danger);
}
.ostrata-form-banner {
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  border: 1px solid color-mix(in oklch, var(--danger) 45%, var(--border-1));
  background: color-mix(in oklch, var(--danger) 12%, var(--surface-2));
  font-size: var(--text-sm);
  color: var(--fg-1);
}
.ostrata-form-banner--danger { border-color: color-mix(in oklch, var(--danger) 45%, var(--border-1)); }
.ostrata-inline-input--error,
.ostrata-inline-select--error {
  border-color: var(--danger) !important;
  box-shadow: 0 0 0 2px color-mix(in oklch, var(--danger) 25%, transparent);
}
.ostrata-live-toast {
  position: fixed;
  left: 50%;
  bottom: var(--space-6);
  transform: translateX(-50%);
  z-index: 10001;
  max-width: min(28rem, calc(100vw - 2rem));
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-md);
  border: 1px solid var(--border-1);
  background: var(--surface-2);
  box-shadow: var(--shadow-3);
  font-size: var(--text-sm);
  color: var(--fg-1);
}
.ostrata-live-toast--danger {
  border-color: color-mix(in oklch, var(--danger) 45%, var(--border-1));
  background: color-mix(in oklch, var(--danger) 10%, var(--surface-2));
}
.ostrata-confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 10002;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-6);
  background: color-mix(in oklch, var(--surface-0) 65%, transparent);
}
.ostrata-btn--danger {
  background: var(--danger);
  color: var(--fg-1);
}
.ostrata-btn--danger:hover { filter: brightness(1.08); }

.ostrata-inline-textarea {
  width: 100%;
  min-height: 72px;
  padding: 8px 12px;
  border: 1px solid var(--border-1);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  color: var(--fg-1);
  font-family: var(--font-sans);
  font-size: var(--text-sm);
  resize: vertical;
}
.ostrata-lookup-field { position: relative; }
.ostrata-lookup-list {
  position: absolute;
  left: 0;
  right: 0;
  top: calc(100% + 4px);
  z-index: 2;
  max-height: 10rem;
  overflow: auto;
  margin: 0;
  padding: var(--space-1);
  list-style: none;
  border: 1px solid var(--border-1);
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  box-shadow: var(--shadow-2);
}
.ostrata-lookup-option {
  display: block;
  width: 100%;
  padding: 8px 10px;
  border: none;
  border-radius: var(--radius-xs);
  background: transparent;
  color: var(--fg-1);
  font: inherit;
  font-size: var(--text-sm);
  text-align: left;
  cursor: pointer;
}
.ostrata-lookup-option:hover { background: var(--surface-3); }
.ostrata-lookup-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 3rem;
  padding: 12px;
}
.ostrata-lookup-loading--more,
.ostrata-lookup-load-more {
  min-height: 1.5rem;
  padding: 4px;
}
.ostrata-lookup-spinner {
  width: 18px;
  height: 18px;
  border: 2px solid var(--accent-soft);
  border-top-color: var(--accent);
  border-radius: 50%;
  animation: ostrata-lookup-spin 0.7s linear infinite;
}
@keyframes ostrata-lookup-spin {
  to { transform: rotate(360deg); }
}
@media (prefers-reduced-motion: reduce) {
  .ostrata-lookup-spinner { animation: none; opacity: 0.85; }
}
.ostrata-address-fields { display: flex; flex-direction: column; gap: var(--space-2); }
.ostrata-address-part { display: flex; flex-direction: column; gap: var(--space-1); }
.ostrata-checkbox-wrap { display: inline-flex; align-items: center; gap: var(--space-2); font-size: var(--text-sm); }
`.trim();

export function buildLiveViewBaseStyleBlock(options?: { skipExternalFontLink?: boolean }): string {
  const fontLink = options?.skipExternalFontLink ? "" : INTER_FONT;
  return `${fontLink}<style id="ostrata-live-view-base">${LIVE_VIEW_BASE_STYLES_CSS}</style>`;
}

export function applyLiveViewThemeToHtml(html: string, theme: LiveViewTheme): string {
  if (/<html[^>]*\sdata-theme=/i.test(html)) {
    return html.replace(/(<html[^>]*\s)data-theme="[^"]*"/i, `$1data-theme="${theme}"`);
  }
  return html.replace(/<html([^>]*)>/i, `<html$1 data-theme="${theme}">`);
}

export function applyLiveViewLocaleToHtml(
  html: string,
  locale: import("@/i18n/config").AppLocale,
): string {
  const lang = locale === "fr" ? "fr" : "en";
  if (/<html[^>]*\slang=/i.test(html)) {
    return html.replace(/(<html[^>]*\s)lang="[^"]*"/i, `$1lang="${lang}"`);
  }
  return html.replace(/<html([^>]*)>/i, `<html$1 lang="${lang}">`);
}
