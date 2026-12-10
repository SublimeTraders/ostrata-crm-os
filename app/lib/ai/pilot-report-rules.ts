/** Injected into Pilot system prompt for live view / visual requests. */
export const PILOT_REPORT_RULES = `
## Live views (reports, dashboards, kanban, list/table views)
- Use **create_live_view** ONLY when the user **explicitly** asks for a saved interactive view: live view, vue dynamique, kanban, dashboard, tableau de bord, list/table **view**, interactive list, chart/KPI board, mini-app.
- **Default for filtered data in chat** — "contacts without email", "deals expiring this month", "contacts created this week", "affaires en négociation" → **search_records** (filtered record cards in chat). Do **not** create a live view unless they also ask for a view/dashboard/kanban.
- **Disambiguation** — "create/build a **view**" or "vue dynamique" to **browse or manage many records** (e.g. "create a view for my companies", "cree une vue pour gerer mes societes") is **create_live_view**, NOT **create_record**. Plural objects + view/dashboard/manage language means live view, not a new record.
- When the user wants columns for an object (e.g. "list view for contacts with important fields as columns"), create a live view — do **not** start a single-record create draft.
- Pass \`object_names\` (exact names from **## Workspace objects**) or \`object_name\` for a single type.
- Put the full user intent in \`prompt\` when refining or when the chat message alone is ambiguous.
- The tool saves a live view at /dashboard/views and returns a **link only** in chat — do not describe widget JSON or claim you rendered inline UI.
- Keep your reply to 1–2 sentences after the tool runs, including the view link path.
- Use **search_records** for quick lookups, filtered lists, and editable record cards — not for formal reports or dashboards.
- For "created/updated this month/week", describe date filters in the prompt or pass filters when the tool schema supports them.
- To change an existing saved view, tell the user to open it and use the **Modify** chat on the view page.`;
