import type { HelpGuideSection } from "@/lib/help/types";

/** CRM data model concepts — public help center + reference for Setup guides. */
export function getCrmBasicsSections(): HelpGuideSection[] {
  return [
    {
      id: "crm-objects-and-records",
      title: "Objects and records",
      keywords: [
        "crm",
        "object",
        "objects",
        "record",
        "records",
        "schema",
        "contacts",
        "deals",
        "data model",
      ],
      paragraphs: [
        "OSTRATA stores CRM data as records grouped by object type. Objects are the templates; records are the rows.",
      ],
      guideBlocks: [
        {
          title: "Objects",
          paragraphs: [
            "An object is a record type — Contacts, Companies, Deals, Cases, and any custom types your admin creates. Each object has its own fields and permissions.",
          ],
          listItems: [
            "Standard objects — built into OSTRATA (Contacts, Deals, etc.)",
            "Custom objects — added in Setup → Objects for industry-specific data",
            "API name — stable identifier Pilot and the REST API use (e.g. contacts, deals)",
          ],
        },
        {
          title: "Records",
          listItems: [
            "Each row is one record — one contact, one deal, one case",
            "Records store values in fields defined on that object",
            "Notes and attachments are children of the record, not schema fields",
            "Pilot creates, searches, updates, and lists records in Operations",
            "Live views and web forms read records from one object at a time",
          ],
        },
        {
          title: "Who configures objects",
          listItems: [
            "Workspace admins define objects and fields in Setup",
            "Members work with records in Operations and Views — they do not change schema",
            "Bulk import (Setup → Data import) loads many records from CSV or Excel",
          ],
          tip: "Think of objects as tables and records as rows. Fields are the columns.",
        },
      ],
    },
    {
      id: "crm-fields-and-types",
      title: "Fields and field types",
      keywords: [
        "field",
        "fields",
        "column",
        "type",
        "field types",
        "picklist",
        "select",
        "currency",
        "lookup",
        "checkbox",
        "auto number",
        "ai field",
        "ai score",
        "ai insights",
        "schema",
      ],
      paragraphs: [
        "Fields are columns on an object. Each field has a type that controls validation, display, and how Pilot interprets values.",
      ],
      guideBlocks: [
        {
          title: "Fields",
          listItems: [
            "Every object has fields — name, email, stage, amount, etc.",
            "Label — what members see on record cards and forms",
            "API name — fixed after creation; Pilot maps natural language to this name",
            "Field order — drag to reorder on the object; affects Operations cards and web forms",
          ],
        },
        {
          title: "Text & contact",
          listItems: [
            "Text (short) — single-line text, names, titles",
            "Text (long) — multi-line notes and descriptions",
            "Email — validated email addresses",
            "Phone — phone numbers",
            "URL — web links",
          ],
        },
        {
          title: "Numbers & dates",
          listItems: [
            "Number — integers or decimals",
            "Percent — percentage values",
            "Currency — money; uses workspace default currency for formatting",
            "Date — calendar date without time",
            "Datetime — date and time (timezone-aware display)",
            "Auto number — system-generated sequential IDs",
          ],
        },
        {
          title: "Choice & location",
          listItems: [
            "Select (picklist) — fixed list of options; order affects dropdowns",
            "Checkbox — true/false flags",
            "Country — ISO country selection",
            "Address — structured street, city, region, postal code, country",
          ],
        },
        {
          title: "Lookup (relationships)",
          paragraphs: [
            "Lookup is a field type that links a record to one record on another object. See Relationships between objects for how links work in Pilot and related-record panels.",
          ],
          tip: "Use clear API names (deal_stage, not field_3). Pilot uses them when creating and filtering records.",
        },
        {
          title: "AI field types",
          listItems: [
            "AI field (Long text) — AI-generated summary and next-action recommendation from record context, written in the workspace language (Setup → Settings)",
            "AI field (Score) — AI-generated score from 0 to 100; optional scoring prompt on the field",
            "Read-only — members cannot type values; generation runs on save (except bulk import) or via manual refresh",
            "Status — generating while AI runs, ready when complete, error when generation fails",
            "Batch generation — workspace admins use Setup → AI and Agents to fill many records at once",
          ],
        },
        {
          title: "All field types (reference)",
          paragraphs: [
            "OSTRATA supports the following field types when creating columns in Setup → Fields.",
          ],
          listItems: [
            "Text (short) — single-line text",
            "Text (long) — multi-line notes and descriptions",
            "Email — validated email address",
            "Phone — phone number",
            "URL — web link",
            "Number — integer or decimal",
            "Percent — percentage value",
            "Currency — money; uses workspace default currency",
            "Date — calendar date without time",
            "Datetime — date and time",
            "Auto number — read-only sequential ID assigned on create",
            "Select — fixed picklist of options",
            "Checkbox — true/false flag",
            "Country — ISO country selection",
            "Address — street, city, region, postal code, country",
            "Lookup — link to one record on another object",
            "AI field (Long text) — AI summary and next action",
            "AI field (Score) — AI score 0–100",
          ],
        },
      ],
      relatedLinks: [
        { label: "Setup — Fields", href: "#setup-fields" },
        { label: "Setup — AI and Agents", href: "#setup-ai-and-agents" },
        { label: "Relationships between objects", href: "#crm-relationships" },
      ],
    },
    {
      id: "crm-relationships",
      title: "Relationships between objects",
      keywords: [
        "relationship",
        "relationships",
        "lookup",
        "link",
        "relate",
        "related records",
        "foreign key",
      ],
      paragraphs: [
        "Relationships connect records across objects using lookup fields.",
      ],
      guideBlocks: [
        {
          title: "How lookups work",
          listItems: [
            "A lookup field on object A points to one record on object B",
            "Example — Case.Contact points to a Contact; Case.Company points to a Company",
            "When you set a lookup, OSTRATA stores the link and a display name for Pilot",
            "Clearing a lookup removes the link; deleting a record may orphan lookups that pointed to it",
          ],
        },
        {
          title: "Designing relationships",
          listItems: [
            "Add a lookup field on the “many” side — many Cases can point to one Contact",
            "Choose target object when creating the field in Setup → Fields",
            "Name fields clearly — contact, company, deal — so Pilot understands intent",
            "One lookup = one related record; use separate fields for multiple relationship types",
          ],
        },
        {
          title: "Reverse lookups",
          listItems: [
            "When viewing a Contact, Operations can show Cases that link to that contact",
            "Reverse relations are discovered automatically from lookup fields on other objects",
            "Related-record panels in Operations list linked records without manual configuration",
          ],
        },
        {
          title: "Pilot & permissions",
          listItems: [
            "Pilot resolves lookup values by display name when creating records (e.g. “contact: Sarah Chen”)",
            "Members need view access on both objects to see linked records",
            "Field-level permissions can hide lookup columns from certain profiles",
          ],
          tip: "Define objects first, then add lookup fields to connect them. Pilot needs both sides to search and relate records. Use a Users lookup for Owner or any member assignment.",
        },
        {
          title: "Record ownership",
          listItems: [
            "Every record has a required Owner (workspace member), defaulting to the creator",
            "Reassign Owner when your permission profile allows edit on that field",
            "Ownership is assignment metadata — it does not hide records from other members with object access",
          ],
        },
        {
          title: "Tasks, assignees & reminders",
          listItems: [
            "Tasks require an Assignee (Users lookup)",
            "Due date is a date-time",
            "Enable Set reminder to choose Reminder at — the assignee gets an in-app notification when it fires",
          ],
        },
        {
          title: "Notification bell",
          listItems: [
            "The bell in the dashboard shows recent notifications with an unread count",
            "Sources include task reminders, platform announcements, and job completions",
            "Clear removes notifications (they are deleted, not just marked read)",
          ],
        },
      ],
    },
    {
      id: "crm-data-import",
      title: "Bulk data import",
      keywords: [
        "import",
        "bulk",
        "csv",
        "excel",
        "xlsx",
        "xls",
        "migrate",
        "migration",
        "external crm",
        "data load",
        "related records",
        "companies",
        "embedded",
        "duplicate",
        "limits",
      ],
      paragraphs: [
        "Workspace admins can import thousands of records at once from CSV or Excel — standard objects (Contacts, Companies, Deals, Events, Quotes, and more), custom objects, and optional related records in the same file.",
      ],
      relatedLinks: [
        { label: "Setup — Data import wizard", href: "#setup-import" },
        { label: "Setup — AI and Agents", href: "#setup-ai-and-agents" },
        { label: "Import — upload file", href: "#setup-import-upload" },
        { label: "Import — related records", href: "#setup-import-related" },
      ],
      guideBlocks: [
        {
          title: "When to use import",
          listItems: [
            "Moving data from a spreadsheet or another CRM into OSTRATA",
            "Loading hundreds or thousands of rows in one guided job",
            "Re-importing an updated export to refresh existing records (Update duplicate mode)",
            "Creating primary records and related records from one export (e.g. contacts with company columns)",
          ],
        },
        {
          title: "Supported file types",
          listItems: [
            "CSV (.csv) — comma- or tab-separated exports",
            "Excel (.xlsx, .xls) — first worksheet is used; extra sheets are ignored",
            "First row must be column headers; blank data rows are skipped",
            "Column headers must be unique within the file",
          ],
        },
        {
          title: "Limits",
          listItems: [
            "Maximum file size: 10 MB",
            "Maximum data rows: 10,000 (excluding the header row)",
            "One primary object per import job",
            "Optional one embedded related object per job (e.g. Companies on a Contacts import)",
          ],
          tip: "Split very large migrations into multiple files or jobs. Remove summary rows, totals, and footers before export.",
        },
        {
          title: "What imports can do",
          listItems: [
            "Create new records on any standard or custom object",
            "Update existing records when a row matches (email, phone, or name — see duplicate handling)",
            "Create or update related records from the same file and link them via a lookup field",
            "Map picklist/select values by label or internal value",
            "Import dates, currency, URLs, email, phone, and text fields",
            "Sync imported Events to Google Calendar when the importing admin has calendar connected",
          ],
        },
        {
          title: "What imports cannot do",
          listItems: [
            "Write auto-number fields — OSTRATA generates these; map legacy IDs to a text field instead",
            "Generate AI field values — bulk import skips AI; use Setup → AI and Agents after import",
            "Override computed quote totals or other read-only calculated fields",
            "Import partial data when validation fails — all rows must pass before anything is written",
            "Change object schema mid-job — field layout is frozen at validation",
          ],
        },
        {
          title: "How it works",
          listItems: [
            "Upload → choose source preset → pick primary object → map columns",
            "Optionally map a related object (embedded) from extra columns in the same file",
            "Choose duplicate handling (Create, Skip, or Update)",
            "Validate every row — fix all errors before running",
            "Run in the background; admins receive an in-app notification when finished",
          ],
        },
        {
          title: "Who can import",
          listItems: [
            "Setup → Data import — workspace owners and admins only",
            "REST API — POST /api/v1/import/jobs with a workspace admin API key (same rules and limits)",
          ],
          tip: "Members create records individually in Operations, Views, or web forms. Bulk load is an admin capability.",
        },
      ],
    },
    {
      id: "crm-data-export",
      title: "Bulk data export",
      keywords: [
        "export",
        "backup",
        "csv",
        "zip",
        "schedule",
        "encoding",
        "data export",
        "download",
      ],
      paragraphs: [
        "Workspace admins can export all or selected CRM objects to CSV files in a ZIP — manually or on a recurring schedule. Export complements import for backup and migration workflows.",
      ],
      relatedLinks: [
        { label: "Setup — Data export", href: "#setup-export" },
        { label: "CRM basics — bulk data import", href: "#crm-data-import" },
      ],
      guideBlocks: [
        {
          title: "When to use export",
          listItems: [
            "Periodic backup of workspace records",
            "Moving data to spreadsheets or another system",
            "Auditing record counts per object at a point in time",
          ],
        },
        {
          title: "Output format",
          listItems: [
            "One CSV per object (API names as filenames)",
            "System fields (id, name, timestamps, authors) plus all custom fields",
            "ZIP encoding selectable (UTF-8 default with BOM for Excel)",
            "Attachments are not included in v1 — data only",
          ],
        },
        {
          title: "After export",
          listItems: [
            "Email and in-app notification when the job completes",
            "Download from Setup → Data export within 48 hours",
            "Permanent log of what was exported, when, and record counts",
          ],
        },
      ],
    },
  ];
}
