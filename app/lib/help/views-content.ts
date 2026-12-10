import type { HelpGuideSection } from "@/lib/help/types";
import {
  HELP_DASHBOARDS_BUILDER_GRID_IMAGE,
  HELP_DASHBOARDS_CHART_SETTINGS_IMAGE,
} from "@/lib/help/constants";

export function getViewsSections(): HelpGuideSection[] {
  return [
    {
      id: "views-standard-overview",
      title: "What are Standard views?",
      keywords: [
        "standard view",
        "standard views",
        "base view",
        "list",
        "kanban",
        "template",
        "admin",
        "member",
        "permissions",
        "who can",
      ],
      paragraphs: [
        "Standard views are shared list and kanban layouts for CRM objects. They give everyone a consistent starting point without building a Live view from scratch.",
        "Open Views in the main navigation and choose Standard views. Seeded views cover Companies, Contacts, Deals, Tasks, Contracts, Leads, and Orders. Dashboards live under Views → Dashboards. Admins can add more objects from the sidebar.",
        "On the record side panel, Notes then Attachments sit under the record name (yellow outline, icon and label). Each opens a panel left of the card in the same slot. Enrich stays on that row when available.",
      ],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Browse and edit CRM records in shared list and kanban layouts. Everyone sees the same starting layout; you can personalize columns and filters for yourself without changing the workspace default.",
          ],
        },
        {
          title: "Who can do what",
          paragraphs: [
            "Roles below are workspace roles. Creating or editing records also depends on your object permissions (Setup → Permissions).",
          ],
          listItems: [
            "Everyone — open Standard views, search, filter, sort, switch list/kanban when both are allowed",
            "Everyone — save personal columns, filters, and preferred view type (only you see these overrides)",
            "Everyone — organize your sidebar: personal categories, rename/reorder lists, icon and color for yourself",
            "Everyone — create, edit, or delete records when your profile allows it on that object",
            "Everyone — clone the current layout to a Live view to customize further with AI",
            "Workspace admins — add a Standard view for another object (+ in the sidebar)",
            "Workspace admins — remove a Standard view for the whole workspace",
            "Workspace admins — set the shared default columns and filters that members start from",
            "Guests (no assigned seat) — read-only, standard objects only, capped at 25 records",
          ],
          tip: "Personal overrides never change what teammates see. Only admin defaults are shared.",
        },
      ],
      relatedLinks: [{ label: "Record notes", href: "#operations-notes" }],
    },
    {
      id: "views-standard-admin",
      title: "Admin: categories, layout, and objects",
      keywords: [
        "admin",
        "category",
        "columns",
        "filters",
        "icon",
        "color",
        "sidebar",
      ],
      paragraphs: [
        "Workspace admins create and rename sidebar categories (like Confluence spaces), set each object’s icon and color, and define the shared default columns and filters for a Standard view.",
        "Use the + control to add a Standard view for another object. Choose list or kanban; for kanban, pick a picklist field (many values means horizontal scrolling).",
        "Members can still save personal column and filter overrides without changing the workspace default.",
      ],
    },
    {
      id: "views-standard-operations",
      title: "Operations shortcuts and cloning",
      keywords: [
        "operations",
        "shortcut",
        "header",
        "modal",
        "clone",
        "live view",
        "limit",
        "open",
        "record card",
      ],
      paragraphs: [
        "Seeded Standard views appear as shortcuts in the Operations header. Up to 5 show inline; more open from the caret menu. The workspace can pin at most 15 Standard views to Operations.",
        "Clicking a shortcut opens a large modal (about 90% of the screen). Use Open in new tab for the full page under Views.",
        "On a record card, Open uses the same overlay and opens that record’s panel when the object is pinned to Operations. Otherwise it focuses the record in the thread.",
        "Clone to Live view creates an AI Live view from the current Standard layout so you can refine it with Modify chat.",
      ],
      listItems: [
        "Max 15 Operations shortcuts per workspace",
        "First 5 shortcuts are inline; the rest are in the caret dropdown",
        "Deals ships as list + kanban (stage); other seeded views are lists",
        "Record panel: Notes | Attachments under the name (icon + label, same height as Enrich); Mail and Close stay top-right",
      ],
    },
    {
      id: "views-standard-registry-enrich",
      title: "Enrich a company from Standard views",
      keywords: [
        "enrich",
        "registry",
        "siren",
        "companies",
        "standard views",
        "sidebar",
        "overwrite",
        "french registry",
      ],
      paragraphs: [
        "When an admin enables French registry in Setup → Integrations, members who can update Companies see Enrich on the company record sidebar in Standard views.",
        "Click Enrich to search the registry by the company name, pick a match, confirm that registry-related fields will be overwritten, then save. AI fields on the record recalculate after enrichment.",
      ],
      listItems: [
        "Button appears only when registry is enabled and you can update Companies",
        "Search uses the company name on the record (SIREN is not required beforehand)",
        "Confirm overwrites mapped registry fields already filled on the record (name, address, SIREN, legal form, and other mapped fields)",
        "Operations chat enrichment still uses pending diffs for manual conflicts — Standard views Enrich is an explicit overwrite after confirm",
      ],
      relatedLinks: [
        { label: "French registry setup", href: "#integrations-registry" },
        { label: "Registry enrichment in Operations", href: "#operations-registry-enrichment" },
      ],
    },
    {
      id: "views-dashboards-overview",
      title: "What are Dashboards?",
      keywords: [
        "dashboard",
        "dashboards",
        "page layout",
        "grid",
        "widget",
        "reporting",
        "chart",
        "views",
        "builder",
      ],
      paragraphs: [
        "Dashboards are editable grid layouts over CRM objects. Open Views → Dashboards to browse and create them.",
      ],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Use Dashboards when your team needs a recurring reporting surface — pipeline reviews, activity summaries, leadership snapshots — that stays aligned with your schema without regenerating HTML each week.",
            "You design the layout once in a visual builder. Teammates reopen the same tabs, widgets, and chart settings from Views → Dashboards.",
          ],
        },
        {
          title: "Where to open them",
          paragraphs: [
            "In the main navigation, open Views, then choose Dashboards. That entry sits next to Standard views and Live views under the Views menu.",
          ],
          listItems: [
            "Views → Dashboards — create and open dashboard records (grid builder)",
            "Views → Standard views — shared list and kanban layouts for CRM objects",
            "Views → Live views — AI-generated HTML mini-apps from Operations",
          ],
          tip: "Dashboards are their own Views entry. You do not create them from the Standard views list.",
        },
        {
          title: "Create and edit a dashboard",
          paragraphs: [
            "From the Dashboards list, create a record, then open Edit to enter the builder. Arrange widgets on a 12-column grid, add tabs if you need separate reporting slices, and Save so everyone with access sees the same layout.",
          ],
          listItems: [
            "Create a dashboard record from the list",
            "Open Edit to enter the builder",
            "Add tabs and widgets, then Save",
            "Close without saving discards unsaved layout changes",
          ],
          image: {
            src: HELP_DASHBOARDS_BUILDER_GRID_IMAGE,
            alt: "Dashboard builder edit mode with a line chart, embedded contacts view, and iframe widget on a 12-column grid",
          },
        },
        {
          title: "Charts on live CRM data",
          paragraphs: [
            "Chart widgets read current workspace records from a source object you pick. Configure type, axes, aggregates, and filters in Chart settings — numbers refresh when someone opens the dashboard.",
          ],
          listItems: [
            "Bar, line, and gauge charts",
            "Source object from your workspace schema (including custom objects)",
            "Optional filters and relative date windows",
          ],
          image: {
            src: HELP_DASHBOARDS_CHART_SETTINGS_IMAGE,
            alt: "Chart settings sidebar for a bar chart over Contacts with source, filter, and X-axis controls",
          },
        },
        {
          title: "Dashboards vs Live views",
          paragraphs: [
            "Pick the surface that matches how the layout should be authored.",
          ],
          listItems: [
            "Dashboards — you place widgets on a grid; best for persistent, shared reporting",
            "Live views — Pilot generates HTML from Operations (plain language); best for one-off or exploratory layouts",
            "Both respect workspace schema and permission profiles",
          ],
        },
      ],
      relatedLinks: [
        { label: "Dashboard builder", href: "#views-dashboards-builder" },
        { label: "Widgets", href: "#views-dashboards-widgets" },
        { label: "Chart filters", href: "#views-dashboards-filters" },
        { label: "What are Live views?", href: "#views-overview" },
        { label: "What are Standard views?", href: "#views-standard-overview" },
      ],
    },
    {
      id: "views-dashboards-builder",
      title: "Dashboard builder",
      keywords: [
        "builder",
        "edit dashboard",
        "tab",
        "tabs",
        "grid",
        "layout",
        "save",
        "add widget",
      ],
      paragraphs: [
        "Open a dashboard record and use Edit to enter the builder. Arrange widgets on a 12-column grid; resize and reposition them as needed.",
      ],
      guideBlocks: [
        {
          title: "Edit mode",
          paragraphs: [
            "While editing you see tabs, Add widget, and Cancel / Save. Widgets show drag handles and delete controls on the grid.",
            "Add tabs to split related reporting (for example Pipeline and Activity). Each tab has its own widget set. Save writes the page layout for everyone who can open that dashboard.",
          ],
          listItems: [
            "Up to 20 tabs per dashboard",
            "Up to 50 widgets per tab",
            "Title the dashboard from the builder header before saving",
            "Close without saving discards unsaved layout changes",
          ],
          image: {
            src: HELP_DASHBOARDS_BUILDER_GRID_IMAGE,
            alt: "Dashboard builder edit mode with a chart, embedded view, and iframe widget on the grid",
          },
          tip: "Mix chart, view, and iframe widgets on one tab when a review needs numbers and context together.",
        },
        {
          title: "Saving and sharing",
          paragraphs: [
            "Save persists the layout on the dashboard record. Anyone with permission to open that record sees the same tabs and widgets the next time they open it.",
          ],
          listItems: [
            "Edits are not live for others until you Save",
            "Cancel exits edit mode without writing layout changes",
            "Reopen Edit anytime to adjust placement or add widgets",
          ],
        },
      ],
      relatedLinks: [
        { label: "Widgets", href: "#views-dashboards-widgets" },
        { label: "Filters", href: "#views-dashboards-filters" },
        { label: "Dashboard overview", href: "#views-dashboards-overview" },
      ],
    },
    {
      id: "views-dashboards-widgets",
      title: "Dashboard widgets",
      keywords: [
        "widget",
        "chart",
        "graph",
        "bar",
        "line",
        "gauge",
        "iframe",
        "rich text",
        "embed view",
      ],
      paragraphs: [
        "Add a widget from the builder toolbar. Choose a type, then configure it in the settings sidebar.",
      ],
      guideBlocks: [
        {
          title: "Widget types",
          paragraphs: [
            "Four widget types cover most reporting needs. Add as many as you need per tab (up to the per-tab limit).",
          ],
          listItems: [
            "Chart — bar, line, or gauge from a CRM object (source schema)",
            "View — embed a Standard view by view ID",
            "iFrame — show an external http(s) URL",
            "Rich text — notes, headings, or context beside charts",
          ],
        },
        {
          title: "Chart settings",
          paragraphs: [
            "Select a chart widget to open Chart settings: title, chart type, source object, filter, and X-axis field, granularity, and sort.",
            "Data refreshes from current workspace records when you open the dashboard — charts are not static exports.",
          ],
          image: {
            src: HELP_DASHBOARDS_CHART_SETTINGS_IMAGE,
            alt: "Chart settings sidebar for a bar chart with Contacts source and creation date on the X axis",
          },
          tip: "Use Hide zeros / omit empty buckets when sparse dates clutter the axis.",
        },
      ],
      relatedLinks: [
        { label: "Filters", href: "#views-dashboards-filters" },
        { label: "Dashboard overview", href: "#views-dashboards-overview" },
        { label: "Dashboard builder", href: "#views-dashboards-builder" },
      ],
    },
    {
      id: "views-dashboards-filters",
      title: "Dashboard chart filters",
      keywords: [
        "filter",
        "filters",
        "chart filter",
        "condition",
        "relative date",
        "and",
        "or",
      ],
      paragraphs: [
        "Chart widgets support a filter group so the series only includes matching records.",
      ],
      guideBlocks: [
        {
          title: "Edit filter from chart settings",
          paragraphs: [
            "Open Edit filter on the chart settings panel without leaving the builder. Combine rules with AND or OR.",
            "Operators cover text, empty/not empty, comparisons, and relative dates (past 7 days, this month, this quarter, and similar).",
          ],
          listItems: [
            "Filters apply to that chart’s source object only",
            "Empty categories can be omitted from the chart when configured",
            "Change filters and save the dashboard so teammates see the same scoped metrics",
          ],
          tip: "Save after changing filters — unsaved filter edits stay local to your edit session.",
        },
      ],
      relatedLinks: [
        { label: "Widgets", href: "#views-dashboards-widgets" },
        { label: "Dashboard builder", href: "#views-dashboards-builder" },
      ],
    },
    {
      id: "views-overview",
      title: "What are Live views?",
      keywords: ["live view", "live views", "views", "mini-app", "dashboard", "report"],
      paragraphs: [
        "Live views are AI-generated HTML mini-apps over your CRM data. Each view is saved in your workspace and listed at Views in the main navigation.",
        "When Pilot creates a view, a link appears in your Operations thread. Open it anytime from Views or from that link.",
      ],
    },
    {
      id: "views-how-it-works",
      title: "How Live views are built",
      keywords: ["pipeline", "seed", "runtime", "html", "generation", "architecture"],
      paragraphs: [
        "Behind the scenes, creating a live view follows a consistent pipeline:",
      ],
      listItems: [
        "Pilot resolves which objects (Contacts, Deals, custom types) apply from your prompt",
        "The server loads matching records and pre-aggregated datasets (counts, sums, stage breakdowns) as a runtime seed",
        "A dedicated model generates self-contained HTML that binds to OSTRATA.renderDataset and other runtime APIs",
        "The view is stored with its original prompt, schema context, and HTML version",
        "When you open the view, fresh seed data is injected at load time so numbers stay current",
      ],
    },
    {
      id: "views-create",
      title: "Creating views",
      keywords: ["create", "/view", "/report", "create_live_view", "new view"],
      paragraphs: [
        "Create views in Operations by describing what you want in plain language.",
      ],
      listItems: [
        "Create a kanban of my deals by stage",
        "Dashboard of deals closing this quarter",
        "Contacts created this month as a table",
        "Kanban of deals in negotiation",
      ],
      relatedLinks: [{ label: "Examples", href: "#views-examples" }],
    },
    {
      id: "views-open",
      title: "Opening and sharing",
      keywords: ["open", "url", "list", "share", "link"],
      paragraphs: [
        "All workspace members with access to the underlying objects can open a view from Views or from a thread link.",
        "Views live at /dashboard/views/[id]. Non-owners can view but cannot modify.",
      ],
    },
    {
      id: "views-modify",
      title: "Refining a view",
      keywords: ["modify", "refine", "change", "layout", "element picker", "chat dock"],
      paragraphs: [
        "Open a view you own and use the Modify chat dock to describe changes — layout, colors, filters, chart type, column order.",
        "Use the element picker to select part of the view and ask for a targeted change. Pilot regenerates HTML while keeping the original prompt context.",
        "Only the view owner can modify. Others see a read-only version.",
      ],
      listItems: [
        "Make the kanban columns wider",
        "Add a bar chart for revenue by stage",
        "Filter to deals over $50,000",
        "Use a darker theme for the dashboard",
      ],
    },
    {
      id: "views-types",
      title: "View types and layout",
      keywords: ["table", "kanban", "chart", "dashboard", "case queue", "layout"],
      paragraphs: [
        "Pilot chooses layout from your wording: tables for lists, kanban for stage columns, dashboards for multi-widget summaries, charts when you ask for bar/line/pie views.",
        "Mention the object, grouping field (e.g. stage), and any filters in your prompt for best results.",
      ],
    },
    {
      id: "views-permissions",
      title: "Permissions and data",
      keywords: ["permission", "access", "empty", "filter", "profile"],
      paragraphs: [
        "Live views respect your permission profile — you only see objects and fields you can read in Operations.",
        "If the workspace has no matching records, the view may appear empty. Date filters (e.g. “created this month”) are applied when seed data is built.",
      ],
    },
    {
      id: "views-examples",
      title: "Live view examples",
      keywords: ["examples", "prompt", "sample", "copy"],
      paragraphs: ["Copy or adapt these prompts in Operations:"],
      listItems: [
        "Create a kanban of my deals by stage",
        "Contacts created this month as a table",
        "Kanban of deals in negotiation",
        "Dashboard: revenue by stage with a bar chart",
        "Case queue of open support tickets sorted by priority",
        "Table of contacts at Acme with email and phone",
        "Chart: deal count by owner for this quarter",
        "Modify: make the kanban columns wider",
        "Modify: add a filter for deals over $50k",
        "Modify: switch the chart to a horizontal bar",
        "Regenerate the view with the same prompt but include close date",
      ],
    },
  ];
}
