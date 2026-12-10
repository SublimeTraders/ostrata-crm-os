export type PilotSkillDefinition = {
  name: string;
  label: string;
  description: string;
  /** Full skill body returned by load_skills. */
  content: string;
  isActive: boolean;
};

const NOTES = `# notes

## When to use
User asks to add, create, or save a **note** on an existing person/company/record (FR: "crée une note", "ajoute une note", "mets ça en note").

## Critical — NOTE TOOL vs Description
- Use **create_note** (object_name + record_id + body). This writes the **Notes timeline**, not a schema field.
- NEVER **update_record** / **Description** for a note request.
- NEVER invent a Notes object or create_record a "note".
- \`body\` must be the text you produced — never paste the user's request (wrong: "un résumé des echanges dans les mails").

## Email-exchange notes
When the user wants a note summarizing emails / échanges / mails with a named contact:

1. search_records (\`text_search\` = the name) to get \`record_id\` and the contact **email**.
2. list_gmail_messages with \`query\` = \`(from:EMAIL OR to:EMAIL OR cc:EMAIL) newer_than:2y\` — **sent AND received**. Omit time_range. If no email on the record, use person_name.
3. get_gmail_message for threads you need to summarize.
4. Write a short plain-text recap (no markdown **, no headers, no quoted replies). Group by topic. Then create_note.

Example FR: "crée moi une note sur Julien Pierrat avec un résumé des echanges dans les mails"
`;

const DATA_MANIPULATION = `# data-manipulation

## When to use
Searching, filtering, counting, grouping, creating, updating, deleting CRM records.

## Critical rules
1. For "how many / combien / total / count" → call **count_records**. NEVER use search_records for totals — those are capped for display and will show wrong cards.
2. If the count has criteria (amount over X, stage, dates) → still count_records, with filters.field_filters (e.g. amount gt 1000). Example FR: "combien de deals à plus de 1000 €".
3. For browse/list → search_records with filters. If \`has_more\`, page with offset until false before answering — same for every object (Tasks, Deals, Companies, Contacts, custom).
4. **Name + filters together** — \`text_search\` ANDs with \`field_filters\` on all objects. "Open deals for Acme" / "contacts named Julien that are distributors" → keep both; never drop the name when adding stage/status/date filters.
5. **Named-record context** (any phrasing for info/summary/dossier about a **named** person, company, or account — typos and missing accents included):
   - This is **search/retrieve**, never create. **You extract the name.**
   - Search with \`text_search\` = **that name only** (omit object_name for workspace-wide).
   - Then call **get_record_briefing** with \`record_id\`. It returns fields, stored AI insights/score, notes, Drive, Gmail.
   - If they also asked to find/add a website (or any field) on the company card: **update_record** after a real value; **enrich_company** when registry is available. Never invent a URL.
   - Never an unfiltered list of all companies, never the create-company chooser, never "could not identify the account" without searching, never only "Found N companies".
6. CRM tools are called directly — never load a skill for a count, search, or briefing.
7. Object and field names come from the Workspace objects schema — never invent fields.
8. Batch creates/updates when possible.
9. **Notes** — load the **notes** skill. create_note is the Notes timeline, never Description.

## Count example
User: "j'ai combien de contacts"
→ count_records({ object_name: "Contacts" })
→ Reply with the exact count from the tool result.
`;

const CASCADE_CREATE = `# cascade-create

## When to use
ONE user request creates SEVERAL linked records — e.g. "crée le contact Jean Dupont chez Acme et prépare un devis pour le produit CRM Pro" / "create contact X at company Y with a quote for product Z". Typical chains: Company → Contact → Quote → Quote Item.

## Tool
Use **create_related_records** with steps in dependency order (parents first). NEVER chain multiple create_record calls, and NEVER start_company_create inside a cascade — companies are created directly by this tool without the interactive card.

## Rules
1. Each step gets a unique \`temp_id\`. Later steps reference earlier records with \`{{temp_id}}\` in lookup/relation fields — it is replaced by the created record's display name.
2. Resolve existing records first: if the company/contact/product already exists (search_records), do NOT recreate it — put its real name directly in the lookup field instead of a {{placeholder}} step.
3. Quotes/quote items: product references must name an existing product; amounts/quantities come from the user or the product record — never invented.
4. Field values use api names from the Workspace objects schema. Contacts: first_name/last_name are person names only; employer goes in company.
5. For relative dates call resolve_datetime first.
6. Partial results are honest: report exactly which records were created and which failed — never claim the full chain succeeded when a step failed.

## Example (FR)
"Crée un contact Marie Curie chez la nouvelle société RadiumTech avec un devis pour le produit CRM Pro"
→ create_related_records({ steps: [
  { temp_id: "company1", object_name: "companies", fields: { name: "RadiumTech" } },
  { temp_id: "contact1", object_name: "contacts", fields: { first_name: "Marie", last_name: "Curie", company: "{{company1}}" } },
  { temp_id: "quote1", object_name: "quotes", fields: { name: "Devis RadiumTech — CRM Pro", company: "{{company1}}", contact: "{{contact1}}" } },
  { temp_id: "item1", object_name: "quote_items", fields: { quote: "{{quote1}}", product: "CRM Pro", quantity: "1" } }
] })
`;

const LIVE_VIEW_BUILDING = `# live-view-building

## When to use
User wants to create or modify a live view (table, kanban, chart, dashboard layout).

## Intent gate
Purely informational questions ("what is a live view?") → answer directly. Do NOT load this skill or run tools.

## Flow
1. load_skills(["live-view-building"])
2. Call create_live_view (or the modify tools) with clear object_names and a prompt describing the view
`;

const GMAIL = `# gmail

## When to use
List or read Gmail messages. Personal Gmail connection required.

## Rules
- Always call list_gmail_messages / get_gmail_message — never invent emails.
- Named-record briefings use **get_record_briefing** (includes Gmail). Extra list_gmail_messages only when they asked to read specific mail.
- For a **note summarizing exchanges** with a contact: query \`(from:EMAIL OR to:EMAIL) in:anywhere\` (sent and received), **omit time_range**, then create_note — never Description.
- Historical / operator searches: pass **query** with native Gmail operators (\`after:\`, \`before:\`, \`in:sent\`, etc.) and **never** also pass time_range (query wins; time_range is ignored).
- Relative inbox windows only: time_range alone (today / yesterday / this_week) with no query.
- Each date window needs a fresh list call (do not reuse prior window snapshots).
- Outbound compose uses the **email compose panel** (email-compose skill) — do not send via a Gmail send tool in chat.
`;

const DRIVE = `# drive

## When to use
Search or read Google Drive files. Workspace Drive is admin-connected (separate from personal Gmail).

## Rules
- Personal Gmail does NOT grant Drive access.
- Keyword search → search_google_drive; then read_google_drive_file for contents.
- Named-record briefings use **get_record_briefing** (includes Drive). Extra search_google_drive only when they asked to find specific files.
- Folder browse may be two-step (find folder → folder_id).
`;

const CALENDAR = `# calendar

## When to use
List, create, update, or delete Google Calendar events.

## Rules
- Use TODAY / timezone from User Context for relative dates.
- Confirm destructive clears carefully.
`;

const EMAIL_COMPOSE = `# email-compose

## When to use
User asks to write/draft/send email to a contact.

## Rules
- Open the in-app email compose panel (server path). Do not write the full email body in chat.
- Never claim you sent mail unless the panel/send flow completed.
`;

const OVERDUE_FOLLOWUPS = `# overdue-followups

## When to use
User wants overdue Tasks, investor/email follow-ups, relances, or any phrasing like "process all overdue email follow-up tasks" / "prepare follow-ups for late tasks". They should NOT need to name tools, pagination, or APIs — you own the orchestration.

## What success looks like
The turn MUST end with **prepare_followup_batch** and the Follow-up **review card**. Contact search cards alone are not the answer. Drafts ready for bulk approve → send → CRM update.

## Flow (finish in one turn — you choose tools; do not ask the user for steps)
1. **Collect ALL overdue tasks**
   - Call **find_overdue_tasks** (prefer over hand-built search_records date filters).
   - Count-only asks → \`count_only: true\`, reply with exact count, stop.
   - If \`has_more\` is true (or \`hint_pagination\` is set): call **find_overdue_tasks again** with \`offset += limit\` (same filters) until \`has_more\` is false. Union all pages before continuing. Do not draft from the first page only.
   - Optional \`text_search\` for a named investor/title ANDs with overdue filters — keep it when the user named someone.

2. **Resolve people + Gmail (per distinct contact)**
   - Parse the person from each task **title / related_to** (e.g. "Test 1 contact julien pierrat" → Julien Pierrat).
   - Deduplicate by person: one **get_contact_email_history** per person, then one draft **per overdue task** (same to_email is fine).
   - Prefer get_contact_email_history(person_name or email). Avoid broad Contacts search_records that dump unrelated people into the UI.

3. **Classify each thread before drafting (critical)**
   Use Gmail history to decide tone — do **not** treat every past reply as an active conversation:
   - **Active / awaiting reply**: you (or the workspace) sent the last meaningful message and they have not answered, OR there is a clear open question / pending commitment. Draft a polite nudge that references the open point.
   - **Historical positive only**: they replied positively earlier (thanks / interest) but later follow-ups went unanswered, or the last inbound is old and closed. Treat as a **re-open / soft bump**, not "continuing our ongoing discussion." Avoid implying an active thread that does not exist.
   - **No history / never mailed**: introduce context briefly; do not invent prior exchanges.
   - Prefer the **latest** thread direction (last_inbound_at vs last_outbound_at) over older enthusiastic replies.

4. **prepare_followup_batch** once with drafts for the full collected set (real \`to_email\`, subject, body, \`task_record_id\` / \`contact_record_id\` / gmail_thread_id / in_reply_to when continuing a real thread). Queues drafts only.
5. Stop. Tell the user to review the card, approve, and click **Send approved**. **Never claim email was sent.** Never stop after Gmail with "I will prepare drafts next" — call prepare_followup_batch in this turn.

## Rules
- Never call send_gmail_message / raw Composio send tools for this flow.
- Be honest about counts from tool results. Reply with the tool's \`count\` — never invent.
- If Gmail returns needsReconnect, tell the user to reconnect Personal → Connect.
- Do not ask the user to "run offset" or name API functions — page and chain tools yourself.
`;

const REGISTRY = `# registry

## When to use
French company registry enrich/import (BODACC, dirigeants). Requires Setup → Integrations → French registry enabled.

## Rules
- If disabled, tell the user an admin must enable it — do not invent registry data.
`;

const METADATA_BUILDING = `# metadata-building

## When to use
Creating or changing custom objects and fields (schema).

## Rules
- Workspace admins only for mutations.
- After schema changes, new CRM tools appear automatically — do not hardcode old field lists.
`;

const ROLES = `# roles

## When to use
Permission-aware reads/writes. Respect member capabilities; on denial explain clearly.
`;

const XLSX = `# xlsx

## When to use
User asks to create, edit, analyze, or summarize spreadsheet data (Excel/CSV-like tables).

## Flow
1. Use count_records / group_by_records / search_records for the source data.
2. Prefer CRM tools for totals and breakdowns — do not invent row counts.
3. When generating a spreadsheet for download is unavailable in this turn, explain clearly and offer a markdown table or live view instead.
4. Never claim a file was emailed/uploaded unless a tool confirmed it.

## Patterns
- Pipeline by stage → group_by_records (object_name "Deals", field "stage") then present as a table.
- Contact export preview → search_records with a clear limit, then tabular markdown.
`;

const PDF = `# pdf

## When to use
User asks to extract text from a PDF, validate PDF fields, or summarize a PDF attachment on a CRM record.

## Flow
1. Prefer attachment/context already injected in the turn (Pilot attachment context).
2. If no PDF content is available, ask which record/file — do not invent PDF text.
3. For CRM numbers inside a PDF, still verify with count_records / search_records when the user asks for totals.
`;

const DOCX = `# docx

## When to use
User wants Word-document style output (proposal outline, meeting notes template, contract checklist).

## Flow
1. Draft structured markdown the user can copy into Word when a native .docx tool is not available.
2. Pull CRM facts with search_records / count_records — never invent deal amounts or contact emails.
3. Offer a live view only when the user wants an interactive workspace page, not a document.
`;

const PPTX = `# pptx

## When to use
User wants a slide outline or presentation structure (deck for QBR, pipeline review).

## Flow
1. Produce a slide-by-slide outline in markdown (Title / Bullets / Speaker notes).
2. Use CRM tools for metrics (count_records, group_by_records). Label estimates clearly if data was capped by search.
3. If a native PowerPoint export tool is unavailable, say so and keep the outline copy-paste ready.
`;

const CODE_INTERPRETER = `# code-interpreter

## When to use
Multi-step analysis, transforms, or calculations that are awkward as a single CRM tool call.

## Rules
1. Prefer count_records / group_by_records / search_records for simple CRM aggregates — do not "simulate" SQL in prose.
2. When sandboxed code execution is unavailable this turn, describe the algorithm and use CRM tools for the data you can fetch.
3. Never claim code ran or files were written unless a tool result confirms it.
4. Keep PII minimization — only fetch fields needed for the analysis.
`;

const RESEARCH = `# research

External web lookup only when CRM tools cannot answer. Never use for Ostrata CRM data.
`;

const PROACTIVE_OUTREACH = `# proactive-outreach

## When to use
mode=proactive only. Phrase nudges using User Context (tone, address_as, job_role).

## Rules
- Default read-only CRM tools.
- Deliver via notification adapter — do not ask_questions.
- Dedup: same subject record should not be nudged repeatedly the same day.
`;

export const PILOT_STANDARD_SKILLS: readonly PilotSkillDefinition[] = [
  {
    name: "data-manipulation",
    label: "Data Manipulation",
    description: "Searching, filtering, counting, creating, and updating records",
    content: DATA_MANIPULATION,
    isActive: true,
  },
  {
    name: "notes",
    label: "Notes",
    description:
      "Timeline notes (create_note) — never Description. Includes email-exchange summaries.",
    content: NOTES,
    isActive: true,
  },
  {
    name: "cascade-create",
    label: "Cascade Create",
    description:
      "Create several linked records in one request (company + contact + quote + items) via create_related_records",
    content: CASCADE_CREATE,
    isActive: true,
  },
  {
    name: "live-view-building",
    label: "Live View Building",
    description: "Creating and managing live views",
    content: LIVE_VIEW_BUILDING,
    isActive: true,
  },
  {
    name: "metadata-building",
    label: "Metadata Building",
    description: "Managing objects, fields, and relations",
    content: METADATA_BUILDING,
    isActive: true,
  },
  {
    name: "gmail",
    label: "Gmail",
    description: "List and read Gmail messages",
    content: GMAIL,
    isActive: true,
  },
  {
    name: "drive",
    label: "Google Drive",
    description: "Search and read Drive files",
    content: DRIVE,
    isActive: true,
  },
  {
    name: "calendar",
    label: "Google Calendar",
    description: "Calendar events",
    content: CALENDAR,
    isActive: true,
  },
  {
    name: "email-compose",
    label: "Email Compose",
    description: "Outbound email compose panel",
    content: EMAIL_COMPOSE,
    isActive: true,
  },
  {
    name: "overdue-followups",
    label: "Overdue Follow-ups",
    description:
      "Find overdue tasks, check Gmail history, draft follow-ups into an approval queue",
    content: OVERDUE_FOLLOWUPS,
    isActive: true,
  },
  {
    name: "registry",
    label: "French Registry",
    description: "Company registry enrich and import",
    content: REGISTRY,
    isActive: true,
  },
  {
    name: "roles",
    label: "Roles",
    description: "Permissions-aware operations",
    content: ROLES,
    isActive: true,
  },
  {
    name: "xlsx",
    label: "Excel & Spreadsheets",
    description: "Spreadsheet create/edit/analyze",
    content: XLSX,
    isActive: true,
  },
  {
    name: "pdf",
    label: "PDF Processing",
    description: "PDF extraction and validation",
    content: PDF,
    isActive: true,
  },
  {
    name: "docx",
    label: "Word Documents",
    description: "Word document processing",
    content: DOCX,
    isActive: true,
  },
  {
    name: "pptx",
    label: "PowerPoint",
    description: "PowerPoint processing",
    content: PPTX,
    isActive: true,
  },
  {
    name: "code-interpreter",
    label: "Code Interpreter",
    description: "Sandboxed analysis and bulk processing",
    content: CODE_INTERPRETER,
    isActive: true,
  },
  {
    name: "research",
    label: "Research",
    description: "External information gathering",
    content: RESEARCH,
    isActive: true,
  },
  {
    name: "proactive-outreach",
    label: "Proactive Outreach",
    description: "Nudge phrasing for proactive mode",
    content: PROACTIVE_OUTREACH,
    isActive: true,
  },
] as const;

export function listActiveSkills(): PilotSkillDefinition[] {
  return PILOT_STANDARD_SKILLS.filter((s) => s.isActive);
}

export function findSkillsByNames(names: string[]): PilotSkillDefinition[] {
  const set = new Set(names.map((n) => n.trim().toLowerCase()));
  return listActiveSkills().filter((s) => set.has(s.name.toLowerCase()));
}

export function buildSkillCatalogSection(skills: PilotSkillDefinition[]): string {
  const lines = [
    "## Skill Catalog",
    "",
    "Available Skills",
    "Skills provide detailed expertise for specialized tasks (live views, notes+email recap, Excel). Load a skill before those operations. CRM reads and writes (search_records, count_records, get_record_briefing, create_record, …) never need a skill — call them directly.",
    "",
  ];
  for (const s of skills) {
    lines.push(`${s.name}: ${s.description}`);
  }
  return lines.join("\n");
}
