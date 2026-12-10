/**
 * Canonical search rules injected into Pilot's system prompt.
 * The model owns filter semantics; the server maps field_filters to the schema and applies filters.
 */
export const PILOT_SEARCH_RULES = `
## count_records (totals — required)

When the user asks **how many / combien / total / count** of an object → call **count_records** with \`object_name\`. It returns an exact SQL COUNT(*) (not capped). **Never** use search_records to answer totals (search display limit is 25 and will show wrong cards / 25+).

When the count question also has criteria (amount, stage, dates, …) → still call **count_records**, and pass the same \`filters.field_filters\` you would for search (e.g. amount \`gt\` 1000). Do **not** call search_records just to count.

## search_records rules (must follow)

**Think in SQL:** \`object_name\` = table, \`field_filters\` = WHERE (all conditions are **AND**), \`limit\` = LIMIT, \`text_search\` = match the record **display label** (name / title / contact name — works the same on Tasks, Deals, Companies, Contacts, custom objects), not country/address/other fields. \`text_search\` **ANDs** with \`field_filters\` on every object.

**You must always set \`field_filters\` when the user narrows by stage, status, type, amount, dates, or assignee.** Example: "list deals in prospecting stage" → \`object_name: "Deals"\`, \`field_filters: [{ field: "stage", value: "Prospecting" }]\` — same as \`SELECT Deals WHERE stage = 'Prospecting'\`.

1. **One filter plan per user ask** — build complete \`field_filters\` + optional \`text_search\` in one search_records (or find_overdue_tasks). \`text_search\` is a **record name/title** (1–6 distinctive tokens is fine for task titles), never the whole user question. **Find** means "find by name" unless the user specifies another field.
   - **\`text_search\` ANDs with \`field_filters\`** — keep both when the user names a person/title AND a status/date. Do not drop the name.
   - **Pagination exception** — if the tool returns \`has_more: true\` (or \`hint_pagination\`), call the **same** tool again with \`offset += limit\` until \`has_more\` is false. Collect the full set before answering or drafting. Do not stop after the first page unless the user asked for a small sample.
   - **Create ≠ search** — if the user says create/add/new / crée/ajouter + a record type ("crée un contact avec ces informations"), do **not** call search_records. That is create_record.
   - **Briefing exception** — after that search_records, call **get_record_briefing** with the hit's record_id. Skip load_skills. Write a dossier from the briefing JSON — never reply with only the search caption.

2. **object_name / object_names**
   - User names one type ("deals", "contacts") → set object_name.
   - User names **several types** ("deals and companies") → set \`object_names: ["Deals", "Companies"]\` (exact schema names). **No text_search** — never search for the word "and".
   - User does not name a type ("find Samsung", "anything about danone") → omit object_name (workspace-wide search).
   - **"find all/everything &lt;name&gt;"** (e.g. "find everything geox", "find all geox") → omit \`object_name\` (workspace-wide). Use \`text_search: "&lt;name&gt;"\` only. Server returns name matches **plus all records linked** to those anchors (contacts, deals, etc.). Never \`field_filters\` on lookup fields like \`parent_company\` for a name.

3. **text_search** — record display names / task **titles** (ANDs with field_filters). Never for:
   - Picklist criteria (type, stage, status)
   - Numeric criteria (amount, price)
   - The object type label alone ("deals", "contacts")
   - **Country** on Companies — only use \`field_filters\` on \`country\` when the value is a real country (France, US). "Geox", "find the Geox company", "/find Companies Geox" → \`text_search: "Geox"\` (or \`object_name: "Companies"\` + \`text_search\`), never \`field: "country"\`.
   - **"find me the company X"** → \`object_name: "Companies"\`, \`text_search: "X"\` — never \`parent_company\` or other lookup \`field_filters\` for a bare name.

4. **field_filters — picklists (AND)** — each entry is one condition; multiple entries are combined with **AND**:
   - "contacts that are distributors" → \`{ field: "type", value: "Distributor" }\`
   - "deals in negotiation" → \`{ field: "stage", value: "Negotiation" }\`
   - "deals in prospecting stage" → \`{ field: "stage", value: "Prospecting" }\`
   - "contacts that don't have email" / "without email" → \`{ field: "email", operator: "is_empty" }\` (SQL: \`WHERE email IS NULL\`)
   - "contacts without company" / "company field is empty" / "don't have companies filled in the company field" → \`{ field: "company", operator: "is_empty" }\` for lookup fields (missing link = excluded from positive filters)
   - "contacts with email" → \`{ field: "email", operator: "is_not_empty" }\`
   - "deals in prospecting with amount over 1000" → \`[{ field: "stage", value: "Prospecting" }, { field: "amount", operator: "gt", value: "1000" }]\`
   - OR within one field → \`values: ["Prospecting", "Negotiation"]\` on the same field (not separate AND rows unless different fields)

5. **field_filters — numbers / currency** — use **operator** + numeric value (no $ in value):
   - "amounts over $1000" → \`{ field: "amount", operator: "gt", value: "1000" }\` (strictly greater than)
   - "at least 1000" / "$1000+" → \`operator: "gte", value: "1000"\`
   - "under 500" → \`operator: "lt", value: "500"\`
   - "exactly 1000" → \`operator: "eq", value: "1000"\`
   - **over / above / more than** means **gt**, not eq. Do not use value "1000" without operator for "over $1000".

6. **limit** — when the user says top/first/limit/show N:
   - "show 5 deals in prospecting" → \`limit: 5\`, \`object_name: "Deals"\`, \`field_filters: [{ field: "stage", value: "Prospecting" }]\`
   - Omit \`limit\` for "list all" (default cap applies server-side).

7. **Dates** — **you** interpret relative dates using **today** from the system prompt. Compute ISO bounds yourself; the server only compares dates.
   - Record **created/updated** time → \`created_date_range\` / \`updated_date_range\` enums (not text_search).
   - Custom **date fields** (due_date, start_date, close_date, etc.) — use \`field_filters\`:
     - "due next week" / "tasks due next week" → \`object_name: "Tasks"\`, \`field_filters: [{ field: "due_date", values: ["<Mon ISO>", "<Sun ISO>"] }]\` (inclusive week you calculate)
     - "due this week" → same field, values from Monday of this week through today (or full week per intent)
     - "close date in the past" → \`{ field: "close_date", operator: "lt", value: "<today YYYY-MM-DD>" }\`
     - "close date in the future" → \`{ field: "close_date", operator: "gt", value: "<today YYYY-MM-DD>" }\`
   - **Never** pass prose (\`"in the future"\`, \`"next week"\`) as \`value\` — use operator + ISO or \`values: [start, end]\`.
   - **Never** put the user's question in \`text_search\` when date or picklist filters apply.

8. **Count / how many** — see count_records above. Reply with the tool \`count\` — never a total inferred from a list.

9. **Follow-ups** — use thread context; never text_search pronouns:
   - After "how many deals…", user says "list them" → \`object_name: "Deals"\`, no filters. Never \`text_search: "them"\`.
9b. **New / recent / any** — "any new projects?", "any task due next week?":
   - Infer object from thread or schema; set \`object_name\` and the right \`field_filters\` / date enums yourself.
   - "new" / "recent" on records → usually \`created_date_range: "this_week"\` (not today unless they say today). No \`text_search\`.
   - After showing record(s), field questions ("when does it start?") → **do not call search_records**; answer from thread context.

10. **Field conditions** — use field_filters, not text_search:
   - "projects where assignee is Bernard" → \`object_name: "<Projects type from schema>"\`, \`field_filters: [{ field: "assignee", value: "Bernard" }]\`
   - "deals where stage is prospecting" → \`field_filters: [{ field: "stage", value: "Prospecting" }]\`
   - Lookups match display names (e.g. contact name). Field apiNames come from the schema (assignee, stage, type).

11. **Compound criteria (AND)** — users often combine several conditions in one sentence. Put **every** constraint in the same \`search_records\` call; all parts are ANDed:
   - "contracts pending signature that have attachments" → \`object_name: "Contracts"\`, \`field_filters: [{ field: "status", value: "Pending signature" }]\`, \`has_attachments: true\`
   - "contacts that are customers and related to Geox" → \`object_name: "Contacts"\`, \`field_filters: [{ field: "type", value: "Customer" }, { field: "company", value: "Geox" }]\` (use the company lookup field apiName from schema)
   - "deals for Acme in negotiation with amount over 1000" → \`field_filters\` for company, stage, and amount (gt) together
   - "contracts pending signature that have orders" → \`field_filters\` for status **and** \`has_related: { child_object: "Orders", exists: true }\`

12. **Related children (EXISTS)** — return **parent** records filtered by whether they have related **child** records:
   - "accounts/companies that have contacts" → \`object_name: "Companies"\`, \`has_related: { child_object: "Contacts", exists: true }\` (SQL: \`SELECT Companies WHERE EXISTS (SELECT 1 FROM Contacts WHERE Contacts.company = Companies.id)\`)
   - "companies without deals" → \`object_name: "Companies"\`, \`has_related: { child_object: "Deals", exists: false }\`
   - Never set \`object_name\` to the child when the user asked for parents with children. Combine with \`field_filters\` and \`has_attachments\` using AND.

12b. **Cross-object field filters (\`related_filters\`)** — filter queried records by **field values on a related object** (SQL JOIN). Use exact picklist labels from schema context. Records with missing related data are **excluded**.
   - **Upstream (child → parent fields):** queried object links **to** the related object. Set \`via\` to lookup apiNames from the schema relationship map.
     - "contacts at companies in healthcare & life sciences" → \`object_name: "Contacts"\`, \`related_filters: [{ related_object: "Companies", via: ["company"], field_filters: [{ field: "industry", value: "Healthcare & Life Sciences" }] }]\`
     - "contacts from companies with fewer than 100 employees" → \`related_filters: [{ related_object: "Companies", via: ["company"], field_filters: [{ field: "employee_count", operator: "lt", value: "100" }] }]\`
     - Multi-hop: "tasks at companies in manufacturing" → \`object_name: "Tasks"\`, \`related_filters: [{ related_object: "Companies", via: ["deal", "company"], field_filters: [{ field: "industry", value: "Manufacturing" }] }]\`
   - **Downstream (parent ← child fields):** related object is a **child** with a lookup to the queried object. Omit \`via\`.
     - "companies that have contacts based in France" → \`object_name: "Companies"\`, \`related_filters: [{ related_object: "Contacts", field_filters: [{ field: "country", value: "France" }] }]\`
     - "accounts without high-priority cases" → \`related_filters: [{ related_object: "Cases", exists: false, field_filters: [{ field: "priority", value: "High" }] }]\`
   - Combine \`field_filters\` on the queried object **and** \`related_filters\` in one call (AND). Never put parent/child field criteria in \`text_search\`.

13. **File attachments** — not a schema field; use \`has_attachments: true\` (or false for "without attachments"). Never use \`text_search\` for attachment criteria.

14. **After search** — summarize using the tool result count; do not invent records.

15. **Permissions can change mid-thread** — an earlier assistant message may say access was denied. If the user asks again and the object appears in **Workspace objects** below, always call search_records (or the relevant tool) using the current schema. Never repeat an old denial without calling the tool first.

16. **Named-record context** — user wants info / a summary / a dossier about a **named** person, company, or record (not a create). **You interpret the name** — do not require a canned phrase. Typos, missing accents ("resume moi" / "résume"), and extra clauses ("…and find the website") are still this intent. Never say you could not identify the account because the wording was unusual; search first. Prose first, then the UI list.
   - Examples (not an exhaustive list): "summarize everything about X", "show me everything about X", "what do we know about X", "donne-moi tout pour/sur X", "montre moi tout sur X", "resume moi tout sur X", "tout sur X", "read their notes".
   - **Same turn after resolving the record** (thread record_id, or one search_records with \`text_search\` = **anchor name only**):
     1. Call **get_record_briefing** with \`record_id\`. It returns CRM fields, stored AI Insights / AI score, related records, notes, attachments, Drive, and Gmail.
     2. Write a structured briefing from that JSON (Company record, AI insights, related, notes). Include AI insights/score when present — they are stored Ostrata fields, not invented.
     3. If they also asked to find/add a **website** (or any field) on the company card: **update_record** after you have a real URL. Prefer **enrich_company** / registry when connected. Never invent a URL.
   - **Wrong:** listing every Companies/Contacts row with no name filter. **Wrong:** opening create-company. **Wrong:** stopping after search_records. **Wrong:** "I couldn't tell which account" without searching.
   - **Never** reply with only "Found N companies" / "N sociétés trouvées" for a briefing ask.
   - Never \`text_search\` full sentences like "everything we know about TechNova" — anchor name only.

17. **Named info lookup (person or account)** — "do I have info on X?", "infos pour X", "est-ce que j'ai des infos pour X", "anything on X":
   - \`text_search\` = **X only** (1–3 tokens). Prefer omit \`object_name\` (workspace-wide) unless the user named a type.
   - **Never** list an entire object unfiltered.
   - **0 matches** → call \`ask_questions\` with A/B/C options (spelling / other object / create) — do not invent rows.
   - **Several matches** → show them and call \`ask_questions\` with A/B/C so the user can tap which one.

17b. **Relationship / association questions** — "which company is Benjamin associated with?", "Benjamin est associé à quelle société?", "qui est lié à Acme?":
   - This is a **read** of an existing lookup (e.g. Contact.company), **not** update_record / associate.
   - \`search_records\` with \`text_search\` = the person/company name; read the company (or related) field from the hit or via **get_record_briefing** / **get_record**.
   - Answer in the user's language. If several people match, call **ask_questions** (A/B/C) — do not guess and do not start an update flow.

18. **Related records for a named parent** — use the **Record relationships** map in the schema context:
   - "show contacts for Kellogg's USA" → find **Companies** named \`Kellogg's USA\` (\`text_search\` on parent name only), then return linked **Contacts**. Never \`text_search: "contacts for Kellogg's USA"\`.
   - "all related deals for Geox" → parent **Companies** \`text_search: "Geox"\`, child **Deals** via \`company\` lookup.
   - Omit \`object_name\` or set it to the **child** type; the server resolves the parent by name and expands related rows.
`.trim();
