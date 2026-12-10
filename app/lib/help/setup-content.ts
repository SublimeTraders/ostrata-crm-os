import type { HelpGuideSection } from "@/lib/help/types";

export function getSetupSections(): HelpGuideSection[] {
  return [
    {
      id: "setup-overview",
      title: "Setup",
      keywords: ["setup", "admin", "configure", "workspace"],
      paragraphs: ["Workspace admin area for schema, access, and integrations."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Choose a section from the Setup sidebar. The guide panel updates to match the page you are on.",
          ],
          listItems: [
            "Objects & Fields — define record types and columns",
            "Data import — bulk load records from CSV or Excel",
            "AI and Agents — batch-generate AI Insights and AI Score fields",
            "Members & Permissions — control who can access data",
            "Logs — audit record changes, Pilot turns, and MCP tool use (14-day retention)",
          ],
        },
      ],
    },
    {
      id: "setup-settings",
      title: "Workspace settings",
      keywords: [
        "settings",
        "workspace settings",
        "name",
        "pilot name",
        "avatar",
        "join code",
        "currency",
        "language",
        "locale",
        "ai insights",
        "billing",
        "seats",
        "seat",
      ],
      paragraphs: [
        "Configure workspace identity, how new members join, regional defaults, and billing contact details.",
      ],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Workspace settings controls branding, onboarding, and org defaults. Everything on this page applies to the whole workspace — not individual members.",
          ],
        },
        {
          title: "Workspace name",
          paragraphs: [
            "The label members see for your organization. It does not change CRM data or object names.",
          ],
          listItems: [
            "Shown in the Setup sidebar header and workspace switcher surfaces",
            "Used in join-request and approval emails when someone asks to access this workspace",
            "Visible in the Telegram mini-app header when members open OSTRATA from Telegram",
          ],
          tip: "Renaming the workspace updates labels immediately after save. Existing records, permissions, and integrations are unchanged.",
        },
        {
          title: "Pilot name & avatar",
          paragraphs: [
            "Pilot is the AI assistant in Operations. One avatar image is shared for both the workspace and Pilot.",
          ],
          listItems: [
            "Pilot name — appears on assistant messages, empty states, and thread UI in Operations",
            "Avatar — shown next to Pilot in chat and in Setup; upload JPEG, PNG, WebP, or GIF",
            "Save names — click Save identity after editing workspace or Pilot name",
          ],
          tip: "Changing Pilot name or avatar only affects UI labels. It does not retrain Pilot or alter conversation history.",
        },
        {
          title: "Joining this workspace",
          paragraphs: [
            "The workspace code is how new users request access after creating an account.",
          ],
          listItems: [
            "Copy the code from the panel at the top of this page and share it with teammates",
            "New users enter the code during onboarding; their request appears in Setup → Approvals",
            "You approve or reject there and assign a permission profile on approve",
          ],
        },
        {
          title: "Default currency",
          paragraphs: [
            "The ISO currency code used for money fields across the workspace.",
          ],
          listItems: [
            "Controls how money values are formatted in Operations record cards and live views",
            "Applies to new money fields you create after the change",
            "Does not convert existing stored amounts — only display formatting and defaults for new columns",
          ],
          tip: "Pick currency before defining money fields if you operate in a single region. Changing later does not rewrite historical values.",
        },
        {
          title: "Workspace language",
          paragraphs: [
            "The language used when AI Insights are generated for records in this workspace.",
          ],
          listItems: [
            "Applies to AI Insights summaries and next-action text for every member",
            "Does not change menus, labels, or Pilot chat — those follow each member’s interface language under Personal",
            "Changing language does not rewrite existing insights until you regenerate a record or run a batch job",
          ],
          tip: "Set this to the language your team reads on records. Members can still use a different interface language.",
        },
        {
          title: "Details panel",
          listItems: [
            "Read-only snapshot: your role, workspace status, member count, created date",
            "Useful for confirming you are in the correct workspace before making changes",
          ],
        },
        {
          title: "Company & billing",
          paragraphs: [
            "Legal name, address, and billing email for invoices and payment records. This is separate from workspace branding and does not appear in Operations.",
          ],
          listItems: [
            "Legal company name and address — used on billing documents",
            "Billing email — where invoice notifications are sent",
            "Tax / VAT ID — optional; include if required for your region",
          ],
        },
        {
          title: "When you save changes",
          listItems: [
            "Identity (name, Pilot, avatar) — visible to all members on next page load",
            "Currency — affects formatting going forward; review money fields after changing",
            "Language — new AI Insights generate in the selected language; regenerate existing insights to rewrite them",
            "Billing — stored for account records only; no impact on CRM or Pilot behavior",
            "Join code — tied to workspace slug; share the current code after any slug change",
          ],
        },
      ],
    },
    {
      id: "setup-seats",
      title: "Seats",
      keywords: [
        "seat",
        "seats",
        "siège",
        "sièges",
        "guest",
        "invité",
        "licence",
        "license",
        "free",
        "pro",
        "paid",
        "platform",
      ],
      paragraphs: [
        "One user = one seat. Access follows seats, not Stripe alone. New workspaces start on Free with {upToFreeSeats}. Paid (PRO) and platform-granted seats unlock multi-account, MCP, API keys, and related automation for the assigned person.",
      ],
      guideBlocks: [
        {
          title: "Free vs PRO seats",
          paragraphs: [
            "Free seats ({upToSeats} on new Free workspaces): CRM access — Operations, views, dashboards, import, plugins. Personal limits: 1 email (Gmail or Outlook), 1 Calendar, 1 Drive. No MCP, REST API keys, Telegram, webhooks, or a {overflowMember} member without a paid seat.",
            "Paid seats (PRO via Stripe) and platform seats (admin grant): count as pro. The assigned user can use MCP, REST API keys, and Drive AI context. Having at least one pro seat in the workspace unlocks multiple email/calendar accounts, a second Drive, Telegram, and webhooks.",
            "Members without any seat are guests.",
          ],
          listItems: [
            "Buy or change paid seats on Setup → Billing (same result as Pricing; self-serve max 50 paid seats)",
            "Invite or approve join with Assign seat — a free or paid seat is consumed when they accept/join",
            "Toggle seat on/off per member (needs an available seat; a {overflowMember} person needs PRO)",
            "Cancel PRO: paid seats are removed; Free pool ({upToFreeSeats}) is restored for Free-model workspaces; extra connections beyond Free limits are disconnected",
            "Past-due locks paid access until the card is updated; platform seats keep pro entitlements while active",
          ],
          tip: "Guest limits: read-only standard objects (max 25 records), no Operations interaction, no integrations, no live-view sharing.",
        },
      ],
    },
    {
      id: "setup-billing",
      title: "Billing",
      keywords: [
        "billing",
        "stripe",
        "subscription",
        "invoice",
        "vat",
        "card",
        "pricing",
        "pro",
        "free",
        "ai credit",
      ],
      paragraphs: [
        "Optional Stripe PRO seat subscription, payment method, and company tax details. Free CRM does not require a card. Platform-granted seats do not require Stripe.",
      ],
      guideBlocks: [
        {
          title: "Billing",
          paragraphs: [
            "Setup → Billing shows subscription status when you have one, plus invoice profile and card updates.",
            "There is no card trial. Start Free ({upToPeople}, €3 AI credit once). Subscribe to PRO for paid seats and €5 AI allowance per month while the subscription is active. Prices are excl. VAT; tax is calculated at checkout. AI top-ups work on Free and PRO.",
          ],
          listItems: [
            "Change paid seat quantity with the slider (cannot go below assigned paid seats)",
            "Update card when payment fails (past due)",
            "Cancel at period end or resume before it ends — you keep Free limits after cancel",
          ],
        },
      ],
    },
    {
      id: "setup-members",
      title: "Members",
      keywords: ["members", "invite", "invite members", "email invite", "deactivate"],
      paragraphs: ["Invite people by email and manage who belongs to this workspace."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Members lists everyone with access. Use email invites for people you know; join-code requests are handled on the Approvals page.",
          ],
        },
        {
          title: "Inviting by email",
          listItems: [
            "Open the invite flow and enter an email address",
            "Choose a permission profile before sending — this sets their access from day one",
            "Check Assign seat to give them full access on acceptance; leave it unchecked to add them as a guest",
            "The recipient receives a join link by email",
            "Pending invites appear in the members list until accepted or expired",
          ],
        },
        {
          title: "Managing members",
          listItems: [
            "View role, permission profile, and status for each person",
            "Change profile — reassign access without removing the member",
            "Toggle the seat switch to grant or revoke a seat (needs an available seat to turn on)",
            "Deactivate — revokes login and Pilot access; records they created stay in the CRM",
          ],
        },
        {
          title: "Roles on this page",
          listItems: [
            "Owner / Admin — can open Setup",
            "Member — Operations and Views only",
            "Guest — no seat assigned; read-only standard objects, no Operations interaction",
          ],
          tip: "Join-code requests (someone who signed up and entered your workspace code) are reviewed under Setup → Approvals, not here.",
        },
      ],
    },
    {
      id: "setup-approvals",
      title: "Approvals",
      keywords: ["approvals", "join request", "pending", "approve", "reject"],
      paragraphs: ["Review people who requested access using your workspace join code."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "When a new user signs up and enters your workspace code, their request lands here until you approve or reject it.",
          ],
        },
        {
          title: "Reviewing a request",
          listItems: [
            "Each row shows the requester’s name, email, and when they asked to join",
            "Select a permission profile before approving — required for access to start",
            "Assign seat is checked by default — uncheck it to add them as a guest instead",
            "Approve — adds them as a member; they receive a confirmation email",
            "Reject — dismisses the request; they receive a notification email",
          ],
        },
        {
          title: "Badge & empty state",
          listItems: [
            "A count badge on Approvals in the sidebar shows pending requests",
            "When no requests are pending, the list is empty — nothing to action",
          ],
          tip: "Email invites sent from Members skip this page because you pre-assign a profile when sending the invite.",
        },
      ],
    },
    {
      id: "setup-permissions",
      title: "Permissions",
      keywords: ["permissions", "profile", "access", "read", "edit", "create", "delete"],
      paragraphs: ["Permission profiles control what members and API keys can see and change."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Profiles are reusable access templates. Assign them when inviting members, approving join requests, or creating API keys.",
          ],
        },
        {
          title: "Profile list",
          listItems: [
            "Each profile shows how many members and API keys use it",
            "Open a profile to edit object and field rules",
            "Create profile — start from scratch with a descriptive name (e.g. Sales, Read-only)",
            "Admin profile — locked full access; cannot be deleted",
          ],
        },
        {
          title: "What profiles control",
          listItems: [
            "Object access — view, create, update, delete per record type",
            "Field access — optional read/edit overrides per column",
            "Pilot and REST API both enforce the active member’s or key’s profile",
          ],
          tip: "Create restrictive profiles before inviting people or issuing API keys. You can widen access later.",
        },
        {
          title: "Record notes",
          listItems: [
            "View on an object includes reading its notes",
            "Update includes creating and deleting notes (no separate notes permission)",
            "Guest view-only can read notes, cannot write",
          ],
        },
      ],
      relatedLinks: [{ label: "Record notes in Operations", href: "#operations-notes" }],
    },
    {
      id: "setup-permissions-new",
      title: "Create permission profile",
      keywords: ["permissions", "create profile", "new profile"],
      paragraphs: ["Define object and field access for a new permission profile."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Build a new access template before assigning it to members or API keys.",
          ],
        },
        {
          title: "Naming",
          listItems: [
            "Use a clear name — e.g. Sales rep, Read-only analyst, Integration bot",
            "Members see profile names when admins assign access",
          ],
        },
        {
          title: "Setting rules",
          listItems: [
            "Start with object-level rules — which record types can be viewed or edited",
            "Add field overrides only where you need to hide or lock specific columns",
            "View includes notes; Update includes creating and deleting notes",
            "Save the profile, then assign it from Members, Approvals, or API keys",
          ],
          tip: "Least privilege first. Deny delete on objects where members should only read or update.",
        },
      ],
    },
    {
      id: "setup-permissions-edit",
      title: "Edit permission profile",
      keywords: ["permissions", "edit profile", "object access", "field access"],
      paragraphs: ["Update rules for an existing permission profile."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Changes apply immediately to every member and API key using this profile.",
          ],
        },
        {
          title: "Object rules",
          listItems: [
            "Toggle view / create / update / delete per object type",
            "View includes reading notes; Update includes creating and deleting notes",
            "Members lose access to objects you remove from their profile on next request",
          ],
        },
        {
          title: "Field rules",
          listItems: [
            "Optional per-field read and edit overrides",
            "Useful to hide internal fields from certain roles",
          ],
        },
        {
          title: "Before you delete",
          listItems: [
            "Reassign members and revoke or reissue API keys that use this profile",
            "The locked Admin profile cannot be deleted",
          ],
          tip: "Pilot respects these rules in real time — test with a member account after major changes.",
        },
      ],
    },
    {
      id: "setup-objects",
      title: "Objects",
      keywords: ["objects", "contacts", "deals", "custom object", "api name", "schema"],
      paragraphs: ["Record types in your CRM — standard and custom objects."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Objects define what kinds of records exist: Contacts, Deals, Companies, and any custom types you add.",
          ],
        },
        {
          title: "Object list",
          listItems: [
            "Standard objects — built-in CRM types; cannot be deleted",
            "Custom objects — create for industry-specific record types",
            "Open an object to manage its fields, order, and settings",
          ],
        },
        {
          title: "Creating a custom object",
          listItems: [
            "Choose a display name and API name at creation",
            "API name is used by Pilot and REST API — avoid changing it after go-live",
            "Add fields on the Fields page or from the object detail view",
          ],
          tip: "Define objects before fields. Add lookup fields to connect objects — see Fields for relationship types.",
        },
      ],
      relatedLinks: [{ label: "CRM basics — objects", href: "#crm-objects-and-records" }],
    },
    {
      id: "setup-objects-detail",
      title: "Object settings",
      keywords: ["object detail", "rename object", "attachments", "api name"],
      paragraphs: ["Configure a single object type."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Manage one object’s display name, API name, attachments, field list, and field order.",
          ],
        },
        {
          title: "Rename & API name",
          listItems: [
            "Display name — updates labels in Operations, Views, and forms",
            "API name — stable identifier for Pilot and integrations; changing it breaks existing API calls",
          ],
        },
        {
          title: "Fields on this object",
          listItems: [
            "Drag to reorder — affects Operations record cards and web forms",
            "Show in layout — hide optional fields from Operations, Live Views, and Telegram while keeping them searchable",
            "Required fields cannot be hidden from the layout",
            "Add field — create a new column on this object",
            "Open a field — edit type, picklist values, or delete",
          ],
        },
        {
          title: "Attachments",
          listItems: [
            "Enable when members should upload files on records of this type",
            "Disable to hide attachment UI for this object",
          ],
          tip: "Deleting a custom object is irreversible and removes all its records and fields.",
        },
      ],
    },
    {
      id: "setup-fields",
      title: "Fields",
      keywords: [
        "fields",
        "column",
        "picklist",
        "select",
        "lookup",
        "type",
        "relationship",
        "order",
      ],
      paragraphs: ["Schema columns grouped by object."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Fields are columns on each object. Pilot reads field types and API names when searching, filtering, creating, and updating records.",
          ],
        },
        {
          title: "Browsing fields",
          listItems: [
            "Fields are grouped by object — expand an object to see its columns",
            "Open a field to edit label, type-specific options, or delete",
            "Create field — add a column to the selected object",
          ],
        },
        {
          title: "Text & contact types",
          listItems: [
            "Text (short) — names, titles, single-line values",
            "Text (long) — notes and descriptions",
            "Email, Phone, URL — validated formats for contact data",
          ],
        },
        {
          title: "Numbers & dates",
          listItems: [
            "Number, Percent — numeric values",
            "Currency — money; formatted with workspace default currency",
            "Date, Datetime — scheduling and filters",
            "Auto number — read-only sequential IDs generated by the system",
          ],
        },
        {
          title: "Choice & location types",
          listItems: [
            "Select — picklist of fixed options; drag to reorder options",
            "Checkbox — yes/no flags",
            "Country — ISO country dropdown",
            "Address — structured street, city, region, postal code",
          ],
        },
        {
          title: "Lookup — linking objects",
          paragraphs: [
            "Lookup fields connect a record to one record on another object. They are how relationships are modeled in OSTRATA.",
          ],
          listItems: [
            "Example — Case.Contact → one Contact; Case.Company → one Company",
            "Choose target object when creating the lookup field — including Users for workspace members",
            "Owner is a required Users lookup on every object; new records default to the creator",
            "Pilot sets lookups by display name (e.g. “contact: Sarah Chen” or a member’s name)",
            "Related records appear on record cards when other objects link back",
          ],
          tip: "See CRM basics → Relationships in the help center for the full data model. Use clear API names — deal_stage, not field_3.",
        },
        {
          title: "Users lookups",
          listItems: [
            "Users is a standard object that represents workspace members (like Salesforce User)",
            "Create any lookup and select Users as the target — e.g. Owner, Assignee, or custom fields",
            "Users cannot be created as CRM records; membership is managed under Setup → Members",
          ],
        },
        {
          title: "AI field types",
          listItems: [
            "AI field (Long text) — generates a summary and next-action recommendation from record context, in the workspace language (Setup → Settings)",
            "AI field (Score) — generates a 0–100 score; optional scoring prompt on the field",
            "Read-only in forms — values are filled by AI, not typed by members",
            "Status — generating, ready, or error; Operations shows a sparkle control to refresh one record",
            "Bulk import skips AI generation — use Setup → AI and Agents after import",
          ],
        },
      ],
      relatedLinks: [{ label: "CRM basics — all field types", href: "#crm-fields-and-types" }],
    },
    {
      id: "setup-fields-detail",
      title: "Field settings",
      keywords: ["field detail", "picklist", "select", "lookup", "relationship", "api name"],
      paragraphs: ["Configure a single field on an object."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Edit one field’s label, help text, type-specific options, and API name.",
          ],
        },
        {
          title: "Label & help text",
          listItems: [
            "Label — what members see on record cards and forms",
            "Help text — optional hint shown during data entry",
          ],
        },
        {
          title: "Select (picklist)",
          listItems: [
            "Add, reorder, or deactivate options",
            "Option order affects dropdowns and filters in Operations",
            "API names for options are fixed after creation",
          ],
        },
        {
          title: "Lookup (relationship)",
          listItems: [
            "Target object — which record type this field can point to",
            "Each lookup stores one related record ID plus a display name",
            "Changing target object after data exists can invalidate existing links — plan before go-live",
            "Reverse lookups — other objects that point here show as related records automatically",
          ],
        },
        {
          title: "Other types",
          listItems: [
            "Currency — inherits workspace default currency for display",
            "Address — sub-fields for street, city, region, postal code, country",
            "API name — fixed after creation; used by Pilot and REST API",
          ],
        },
        {
          title: "Delete field",
          paragraphs: [
            "Removes that column’s data from every record on this object. This cannot be undone.",
          ],
          tip: "To hide a field from some roles without deleting data, use permission field rules instead.",
        },
      ],
    },
    {
      id: "setup-forms",
      title: "Web forms",
      keywords: ["forms", "embed", "public", "submission", "web form"],
      paragraphs: ["Embeddable forms that create CRM records."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Web forms let external visitors submit data that creates records on a chosen object.",
          ],
        },
        {
          title: "Form list",
          listItems: [
            "Each form targets one object type",
            "Open a form to edit fields, publish embed code, or view submissions",
            "Create form — start a new public form",
          ],
        },
        {
          title: "Typical workflow",
          listItems: [
            "Create form → map inputs to object fields → publish embed snippet",
            "Submissions create records; deleting a form does not delete records already created",
          ],
          tip: "Ensure your team’s permission profiles allow create access on the target object.",
        },
      ],
    },
    {
      id: "setup-forms-new",
      title: "Create web form",
      keywords: ["forms", "create form", "new form"],
      paragraphs: ["Start a new embeddable form."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: ["Define a new public form and choose which object receives submissions."],
        },
        {
          title: "Setup steps",
          listItems: [
            "Name the form for internal reference",
            "Select target object — each submission creates a record of that type",
            "Add and map fields after creation",
          ],
        },
      ],
    },
    {
      id: "setup-forms-edit",
      title: "Edit web form",
      keywords: ["forms", "embed", "submissions", "publish"],
      paragraphs: ["Configure fields, publish, and review submissions for one form."],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Map form inputs to object fields, customize copy, publish the embed snippet, and review submissions.",
          ],
        },
        {
          title: "Fields & mapping",
          listItems: [
            "Add inputs and map each to an object field",
            "Help text — optional guidance for respondents",
            "Reorder fields to control layout in the embed",
          ],
        },
        {
          title: "Publish & submissions",
          listItems: [
            "Copy embed code to your website or landing page",
            "Submissions log — see what was received and when",
            "Each successful submission creates a CRM record",
          ],
        },
      ],
    },
    {
      id: "setup-import",
      title: "Data import",
      keywords: [
        "import",
        "bulk",
        "csv",
        "excel",
        "xlsx",
        "migrate",
        "migration",
        "external crm",
        "data import",
      ],
      paragraphs: [
        "Workspace admins can bulk import records from CSV or Excel using a guided wizard. Standard objects, custom objects, and optional related records in the same file are supported.",
      ],
      relatedLinks: [
        { label: "CRM basics — data import", href: "#crm-data-import" },
        { label: "Import — upload file", href: "#setup-import-upload" },
        { label: "Import — related records", href: "#setup-import-related" },
      ],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Import rows from a spreadsheet or CRM export into standard or custom objects. Every row is validated before any data is written.",
          ],
        },
        {
          title: "Wizard steps",
          listItems: [
            "Upload — CSV or Excel, up to 10 MB and 10,000 rows",
            "Source — Spreadsheet, External CRM (suggested mappings), or custom mapping",
            "Map columns — match file headers to OSTRATA fields",
            "Related object — optional embedded company (or other) data in the same file",
            "Duplicates — create, skip, or update matched records",
            "Validate — all-or-nothing check; fix every error before import runs",
          ],
        },
        {
          title: "After import",
          listItems: [
            "Imports run in the background — check Import history for status",
            "You receive an in-app notification when the job finishes",
            "Re-importing the same file with Update merges non-empty values into matched records",
            "Bulk import does not generate AI fields — use Setup → AI and Agents to fill them in batch",
            "REST API — same workflow at POST /api/v1/import/jobs (workspace admin key)",
          ],
          tip: "Schema is frozen at validation. If you add fields mid-import, start a new import.",
        },
      ],
    },
    {
      id: "setup-export",
      title: "Data export",
      keywords: [
        "export",
        "backup",
        "csv",
        "zip",
        "schedule",
        "encoding",
        "utf-8",
        "data export",
        "download",
      ],
      paragraphs: [
        "Workspace admins can export CRM records to CSV files bundled in a ZIP — on demand or on a recurring weekly or monthly schedule per workspace.",
      ],
      relatedLinks: [
        { label: "CRM basics — data export", href: "#crm-data-export" },
        { label: "Data export — schedule", href: "#setup-export-schedule" },
      ],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "Download a copy of your workspace data for backup, migration, or analysis. Each object is exported as a separate CSV inside a ZIP file.",
          ],
        },
        {
          title: "Export now",
          listItems: [
            "Choose file encoding (UTF-8 recommended)",
            "Optionally replace line breaks with spaces for easier re-import",
            "Include all objects or pick specific objects with the searchable multi-select",
            "Export runs in the background — you receive an email and in-app notification when it finishes",
          ],
        },
        {
          title: "Retention",
          listItems: [
            "ZIP download links expire after 48 hours",
            "Export history log entries are permanent and cannot be deleted",
            "Expired exports remain in the history table with an Expired status",
          ],
          tip: "Use Include all objects on scheduled exports so newly created objects are included on each run.",
        },
      ],
    },
    {
      id: "setup-export-schedule",
      title: "Data export — schedule",
      keywords: [
        "schedule export",
        "weekly export",
        "monthly export",
        "cron",
        "timezone",
        "recurring export",
      ],
      paragraphs: [
        "Each workspace can have one recurring export schedule with its own day, hour, and timezone — independent of other workspaces.",
      ],
      relatedLinks: [{ label: "Setup — Data export", href: "#setup-export" }],
      guideBlocks: [
        {
          title: "Schedule options",
          listItems: [
            "Weekly — pick a day of the week",
            "Monthly — pick a day of the month (1–28)",
            "Start and end dates define the active window",
            "Preferred start hour uses the admin’s personal timezone from Personal settings",
          ],
        },
        {
          title: "Queue note",
          paragraphs: [
            "Exact start time depends on background job queue activity, similar to other scheduled workspace tasks.",
          ],
        },
      ],
    },
    {
      id: "setup-import-upload",
      title: "Import — upload file",
      keywords: [
        "import upload",
        "csv",
        "excel",
        "xlsx",
        "xls",
        "headers",
        "file size",
        "row limit",
        "10 mb",
        "10000",
      ],
      paragraphs: [
        "Upload a CSV or Excel file exported from a spreadsheet or another CRM. OSTRATA reads the first worksheet and treats the first row as column headers.",
      ],
      relatedLinks: [{ label: "CRM basics — bulk data import", href: "#crm-data-import" }],
      guideBlocks: [
        {
          title: "Supported formats",
          listItems: [
            "CSV (.csv)",
            "Excel (.xlsx, .xls) — only the first sheet is imported",
            "UTF-8 or standard Excel encoding; dates are parsed from cell values",
          ],
        },
        {
          title: "Limits",
          listItems: [
            "Maximum file size: 10 MB",
            "Maximum data rows: 10,000 (header row not counted)",
            "Blank rows are skipped; completely empty files are rejected",
          ],
        },
        {
          title: "File structure",
          listItems: [
            "First row must be column headers — every column needs a unique header name",
            "One primary object per file (e.g. all rows are Contacts, or all rows are Companies)",
            "Related object columns are optional — map them in a later wizard step",
            "At least one data row is required after the header",
          ],
        },
        {
          title: "Before you upload",
          listItems: [
            "Remove totals, subtotals, footers, and notes rows from the export",
            "Delete or hide extra worksheets you do not need (Excel)",
            "Export one object type per file when data is not combined in one row",
            "For separate company and contact files, import Companies first, then Contacts",
          ],
          tip: "One file with contact rows and company columns can use embedded related-object mapping instead of two separate imports.",
        },
      ],
    },
    {
      id: "setup-import-mapping",
      title: "Import — column mapping",
      keywords: [
        "import mapping",
        "columns",
        "external crm",
        "embedded",
        "company",
        "field types",
        "picklist",
        "auto number",
      ],
      paragraphs: [
        "Match each file column to an OSTRATA field on the primary object. Unmapped columns are ignored. Required fields must be mapped or satisfied by defaults.",
      ],
      relatedLinks: [
        { label: "Import — related records", href: "#setup-import-related" },
        { label: "CRM basics — bulk data import", href: "#crm-data-import" },
      ],
      guideBlocks: [
        {
          title: "Source presets",
          listItems: [
            "Spreadsheet — generic CSV or Excel; map columns manually",
            "External CRM — suggests common export column names (contacts, companies, deals)",
            "Custom mapping — no automatic suggestions",
          ],
        },
        {
          title: "Field mapping rules",
          listItems: [
            "Text, email, phone, URL, date, and currency fields accept typical export values",
            "Select / picklist fields accept option labels or internal values",
            "Lookup fields on the primary object are not filled from arbitrary columns — use embedded related-object mapping instead",
            "Required fields must be mapped; validation fails if a required value is missing",
          ],
        },
        {
          title: "Fields that behave differently",
          listItems: [
            "Auto-number — generated by OSTRATA on create; map legacy IDs (e.g. CASE-1234) to a text field",
            "Computed quote totals — read-only; cannot be imported",
            "Events — imported records sync to Google Calendar when your account is connected",
          ],
          tip: "If a column looks like a legacy ID but maps to an auto-number field, OSTRATA warns you to use a text field instead.",
        },
      ],
    },
    {
      id: "setup-import-related",
      title: "Import — related records",
      keywords: [
        "import related",
        "embedded",
        "company",
        "companies",
        "lookup",
        "link",
        "related object",
        "contacts and companies",
      ],
      paragraphs: [
        "When each row includes details for a related object — for example company name and website on contact rows — you can create or update those related records and link them automatically in the same import job.",
      ],
      relatedLinks: [
        { label: "Import — column mapping", href: "#setup-import-mapping" },
        { label: "CRM basics — bulk data import", href: "#crm-data-import" },
      ],
      guideBlocks: [
        {
          title: "When to use embedded mapping",
          listItems: [
            "Your export combines primary and related data in one row (common CRM contact exports)",
            "You want Companies (or another object) created and linked without a separate import file",
            "Each row shares a match key for the related record (usually company name)",
          ],
        },
        {
          title: "How it works",
          listItems: [
            "Choose the related object type (e.g. Companies)",
            "Map file columns to fields on that object (name, website, industry, etc.)",
            "Pick the column that identifies each related record — rows with the same value share one related record",
            "Choose the lookup field on the primary object that should point to the related record (e.g. Contact → Company)",
            "OSTRATA creates or updates related records first, then creates primary records with the link set",
          ],
        },
        {
          title: "Example",
          paragraphs: [
            "A contact export with columns Email, First name, Company name, and Company website: map Email and names to Contacts, enable embedded Companies, map Company name → Name and Company website → Website, set Company name as the match key, and link via the Company lookup on Contacts.",
          ],
        },
        {
          title: "Duplicate handling applies to both",
          listItems: [
            "Related records use the same Create / Skip / Update mode as primary records",
            "Companies and name-based objects match on normalized name",
            "Validation shows separate create, update, and skip counts for primary and related records",
          ],
          tip: "If companies and contacts are in separate files, import Companies first, then import Contacts without embedded mapping.",
        },
      ],
    },
    {
      id: "setup-import-duplicates",
      title: "Import — duplicate handling",
      keywords: [
        "import duplicate",
        "update",
        "skip",
        "create",
        "match",
        "email",
        "phone",
        "re-import",
        "merge",
      ],
      paragraphs: [
        "Choose what happens when an imported row matches an existing record in your workspace. This applies to both the primary object and any embedded related object.",
      ],
      relatedLinks: [{ label: "Import — validate", href: "#setup-import-validate" }],
      guideBlocks: [
        {
          title: "Modes",
          listItems: [
            "Create — always insert a new record, even when a match exists",
            "Skip — leave existing records unchanged; unmatched rows are still created",
            "Update — merge non-empty import values into matched records (recommended for re-imports and migrations)",
          ],
        },
        {
          title: "How records are matched",
          listItems: [
            "Contacts — email address first, then normalized phone number",
            "Companies and most name-based objects — normalized name",
            "Embedded related records — match key column you choose (usually company name)",
          ],
        },
        {
          title: "Update mode behavior",
          listItems: [
            "Only non-empty values in the file overwrite existing field values",
            "Empty cells leave the current value unchanged",
            "Re-importing an updated CRM export refreshes changed fields without duplicating records",
          ],
          tip: "Update is the default. Use Create only when you intentionally want duplicates.",
        },
      ],
    },
    {
      id: "setup-import-validate",
      title: "Import — validate",
      keywords: [
        "import validate",
        "dry run",
        "errors",
        "all or nothing",
        "validation",
        "schema frozen",
      ],
      paragraphs: [
        "OSTRATA validates every row before writing any data. One error blocks the entire import — fix the file or mapping and validate again.",
      ],
      relatedLinks: [
        { label: "Import — duplicate handling", href: "#setup-import-duplicates" },
        { label: "Import history", href: "#setup-import-history" },
      ],
      guideBlocks: [
        {
          title: "What validation checks",
          listItems: [
            "Required fields have values on every row",
            "Email, phone, date, currency, and select values are valid for their field type",
            "Duplicate match preview — counts of creates, updates, and skips for primary and related records",
            "Embedded mapping — match key, link field, and related field mappings are complete",
            "Events — Google Calendar connection when importing Events (warning if disconnected)",
          ],
        },
        {
          title: "All-or-nothing commit",
          listItems: [
            "No partial imports — if any row fails, nothing is written",
            "Schema is frozen at validation — adding fields mid-import requires starting a new job",
            "After validation passes, run the import; large jobs execute in the background",
          ],
        },
        {
          title: "Duplicate matching (summary)",
          listItems: [
            "Contacts — email, then normalized phone",
            "Companies and name-based objects — normalized name",
            "Update mode merges only non-empty import values into matched records",
          ],
          tip: "Review the validation summary counts before running. They reflect your duplicate mode and embedded mapping.",
        },
      ],
    },
    {
      id: "setup-import-history",
      title: "Import history",
      keywords: ["import history", "import status", "notification", "background"],
      paragraphs: ["Past imports, job status, and completion notifications."],
      guideBlocks: [
        {
          title: "Job statuses",
          listItems: [
            "Draft — upload started but import not finished; no CRM data written",
            "Running — import in progress",
            "Completed — records created or updated",
            "Failed — no partial data; fix the file and import again",
          ],
        },
        {
          title: "Cleaning up drafts",
          listItems: [
            "Remove — delete a single history row (any job that is not running)",
            "Clear drafts — remove all draft sessions for the workspace",
            "Starting a new import discards your other draft and ready sessions",
            "Drafts older than 7 days are removed automatically when you open this page",
          ],
        },
      ],
    },
    {
      id: "setup-ai-and-agents",
      title: "AI and Agents",
      keywords: [
        "ai",
        "agents",
        "ai field",
        "ai fields",
        "batch",
        "bulk ai",
        "ai insights",
        "ai score",
        "generate",
        "regenerate",
        "missing",
        "created date",
        "mass update",
      ],
      paragraphs: [
        "Workspace admins can batch-generate AI field (Long text) and AI field (Score) values for records that match filters. Jobs run in the background while you work elsewhere.",
      ],
      relatedLinks: [
        { label: "CRM basics — AI field types", href: "#crm-fields-and-types" },
        { label: "Setup — Fields", href: "#setup-fields" },
        { label: "Setup — Data import", href: "#setup-import" },
      ],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "After bulk import or when older records never received AI values, run a batch job here instead of refreshing records one by one in Operations.",
          ],
          listItems: [
            "Only objects that already have AI fields appear in the object dropdown",
            "One batch job runs at a time per workspace",
            "Progress, cancel, and recent job history are shown on this page",
          ],
        },
        {
          title: "Filters",
          listItems: [
            "Object — the record type whose AI fields should be generated",
            "Created from / Created to — include records whose created_at falls in this date range (inclusive)",
            "Preview count — updates when you change object, dates, or mode",
          ],
          tip: "Use a narrow date range first to confirm counts before running a large batch.",
        },
        {
          title: "Which records to process",
          listItems: [
            "Missing or failed only — skips records that already have ready AI values; includes empty and error states",
            "Regenerate all — recalculates AI fields even when values already exist",
            "Records with AI fields currently generating are skipped until they finish",
          ],
        },
        {
          title: "Limits & behavior",
          listItems: [
            "Maximum 500 records per batch — if more match, only the earliest 500 by created date are queued",
            "Each record refreshes all AI fields on that object in one pass",
            "Insights text uses the workspace language from Setup → Settings, not each member’s interface language",
            "Bulk import does not auto-generate AI fields — run a batch here after import when needed",
            "Manual sparkle refresh in Operations still works for individual records",
          ],
        },
        {
          title: "During and after a batch",
          listItems: [
            "Start batch — job moves to running; progress bar shows processed / total",
            "Leave the page — the job continues in the background",
            "Cancel — stops after the current chunk; already-finished records keep their new values",
            "You receive one in-app notification when the batch finishes — not one per record",
            "Recent jobs — lists past batches with succeeded, failed, and status",
          ],
        },
      ],
    },
    {
      id: "setup-api",
      title: "API keys",
      keywords: ["api", "key", "keys", "api keys", "rest", "integration", "developer", "pro"],
      paragraphs: [
        "Issue REST API keys bound to permission profiles. Creating and using a key requires a PRO seat (paid or platform) for the key owner.",
      ],
      relatedLinks: [{ label: "REST API documentation", href: "/docs/api" }],
      guideBlocks: [
        {
          title: "What this page is for",
          paragraphs: [
            "API keys authenticate programmatic access to your workspace. Each key inherits exactly one permission profile.",
            "Same rule as MCP: the member who owns the key needs a paid or platform seat.",
          ],
        },
        {
          title: "Creating a key",
          listItems: [
            "Create a permission profile first if you need custom access",
            "Confirm you have a PRO seat (subscribe or ask an admin to assign a paid seat)",
            "Issue key — name it for the integration (Zapier, internal ETL, etc.)",
            "Copy the secret immediately — it is only shown once",
          ],
        },
        {
          title: "Managing keys",
          listItems: [
            "Revoke — disable a compromised or unused key",
            "Keys inherit the attached profile — use workspace admin for bulk import APIs",
            "Use Bearer authentication on /api/v1 endpoints",
          ],
          tip: "Bulk import jobs live at /api/v1/import/jobs. See REST API documentation for the full workflow.",
        },
      ],
    },
    {
      id: "setup-webhooks",
      title: "Webhooks",
      keywords: [
        "webhook",
        "webhooks",
        "n8n",
        "outbound",
        "inbound",
        "event",
        "automation",
        "header auth",
        "bearer",
        "pro",
      ],
      paragraphs: [
        "Configure outbound record events and inbound endpoints that create or update CRM records from external JSON. Webhooks require a PRO workspace (at least one paid or platform seat).",
        "Use the Event logs tab to verify deliveries while testing integrations.",
      ],
      relatedLinks: [
        { label: "REST API documentation", href: "/docs/api" },
        { label: "Setup → Webhooks", href: "/dashboard/webhooks" },
      ],
      guideBlocks: [
        {
          title: "Outbound webhooks",
          listItems: [
            "OSTRATA POSTs JSON when selected objects are created, updated, or deleted.",
            "Point each rule at a subscriber URL (your automation platform, custom service, etc.).",
            "Header auth, basic auth, or HMAC signature — match what the subscriber expects.",
            "Per-rule toggle to include bulk import events (off by default).",
            "Editable test payload sends webhook.test without touching live records.",
          ],
        },
        {
          title: "Inbound webhooks",
          listItems: [
            "External systems POST JSON to /api/webhooks/inbound/{id} with Bearer whk_… token.",
            "Map JSON paths to CRM fields: create, update, or upsert on a target object.",
            "Assign a permission profile to cap what the endpoint can write.",
          ],
        },
        {
          title: "Event logs",
          listItems: [
            "Filter by direction (inbound/outbound), date, status, and webhook rule.",
            "Inspect received payload, mapped fields, HTTP response, and record link.",
            "Logs retained 14 days.",
          ],
        },
        {
          title: "Example: n8n",
          paragraphs: [
            "These steps use n8n as a concrete reference. The same flow works on any tool that can receive authenticated POST webhooks or send Bearer-authenticated HTTP requests.",
          ],
          listItems: [
            "Outbound — In n8n, add a Webhook node: HTTP Method POST, Authentication Header Auth.",
            "Copy the Production URL (e.g. https://your-n8n.example/webhook/abc-123).",
            "In OSTRATA Setup → Webhooks → Outbound, add a rule: pick objects and events, paste the URL, choose Header auth.",
            "Save and copy the header secret shown once. In n8n Header Auth, use the same header name (default X-OSTRATA-Webhook-Key) and secret value.",
            "Activate the workflow, click Test in OSTRATA, and confirm the delivery in Event logs.",
            "Inbound — In OSTRATA Setup → Webhooks → Inbound, create an endpoint, map JSON paths, and copy the URL plus whk_… token shown once.",
            "In n8n, add an HTTP Request node: POST to the inbound URL, Bearer Auth, JSON body from the prior node.",
            "Run the workflow and verify payload, mapped fields, and record link under Event logs (Inbound).",
          ],
          tip: "Changing authentication on an existing outbound rule generates new credentials on save. Update the subscriber credential (e.g. n8n Header Auth) before sending live traffic.",
        },
      ],
      codeBlocks: [
        {
          label: "Subscriber header auth",
          language: "text",
          code: "Authentication: Header Auth\nName: X-OSTRATA-Webhook-Key\nValue: <secret copied from OSTRATA after save>",
        },
        {
          label: "Inbound HTTP request",
          language: "text",
          code: "Method: POST\nURL: https://your-ostrata.example/api/webhooks/inbound/<webhook-id>\nAuthentication: Bearer Auth\nToken: whk_<token copied once from Setup>",
        },
        {
          label: "Example inbound JSON body",
          language: "json",
          code: '{\n  "customer": {\n    "email": "ada@example.com",\n    "name": "Ada Lovelace"\n  }\n}',
        },
      ],
    },
    {
      id: "setup-logs",
      title: "Logs",
      keywords: [
        "logs",
        "audit",
        "activity",
        "mcp",
        "crud",
        "pilot",
        "retention",
        "admin",
      ],
      paragraphs: [
        "Review workspace activity and MCP tool invocations. Entries are retained for 14 days.",
        "Chat message text, webhook HTTP payloads, and full MCP request bodies are not stored — only compact summaries.",
      ],
      relatedLinks: [
        { label: "Setup → Logs", href: "/dashboard/logs" },
        { label: "Personal → MCP", href: "/dashboard/personal/mcp" },
      ],
      guideBlocks: [
        {
          title: "Activity tab",
          listItems: [
            "Record create, update, and delete events with object API name and record id.",
            "Pilot turn summaries (channel, turn kind, tools used) without message content.",
            "Filter by category, source, member, and date range.",
            "Export the current filters to CSV (up to 5,000 rows per download).",
          ],
        },
        {
          title: "MCP tab",
          listItems: [
            "Every MCP tool call with connection name and member who owns the connection.",
            "Success or error status, duration, and compact input summary.",
            "Export the current filters to CSV (up to 5,000 rows per download).",
            "High-volume read tools log object names and limits only — not full filter payloads.",
          ],
        },
        {
          title: "Retention",
          listItems: [
            "Logs older than 14 days are purged automatically.",
            "Revoking an MCP connection or removing a member preserves historical rows; actor may show as unknown if the user was deleted.",
          ],
        },
      ],
    },
  ];
}
