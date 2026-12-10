import {
  API_V1_BASE_PATH,
  API_V1_CATALOG,
  API_V1_VERSION,
  type ApiCatalogEntry,
  type ApiCatalogMethod,
} from "@/lib/api/v1/catalog";

export type ApiDocsGuideSection = {
  id: string;
  title: string;
  keywords: string[];
  paragraphs: string[];
  codeBlocks?: { label?: string; language: string; code: string }[];
  listItems?: string[];
  image?: { src: string; alt: string };
};

export type ApiDocsEndpointDoc = ApiCatalogEntry & {
  docId: string;
  description: string;
  pathParams?: { name: string; description: string }[];
  queryParams?: { name: string; description: string; required?: boolean }[];
  requestBodyExample?: Record<string, unknown>;
  responseBodyExample?: Record<string, unknown>;
};

export type ApiDocsNavItem = {
  id: string;
  label: string;
  keywords: string[];
  kind: "guide" | "endpoint";
};

export type ApiDocsNavGroup = {
  title: string;
  items: ApiDocsNavItem[];
};

export function catalogEntryKey(entry: Pick<ApiCatalogEntry, "method" | "path">): string {
  return `${entry.method} ${entry.path}`;
}

export function endpointDocId(entry: Pick<ApiCatalogEntry, "method" | "path">): string {
  const slug = entry.path
    .replace(/^\/api\/v1\/?/, "")
    .replace(/:/g, "")
    .replace(/\//g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return `${entry.method.toLowerCase()}${slug ? `-${slug}` : "-index"}`;
}

const ENDPOINT_DOCS: Partial<
  Record<
    string,
    Pick<
      ApiDocsEndpointDoc,
      | "description"
      | "pathParams"
      | "queryParams"
      | "requestBodyExample"
      | "responseBodyExample"
    >
  >
> = {
  "GET /api/v1/objects": {
    description:
      "Returns all object types the API key may view, including standard CRM objects (Contacts, Deals, etc.) and custom objects. Each object includes readable field metadata.",
    responseBodyExample: {
      data: {
        objects: [
          {
            apiName: "contacts",
            name: "Contacts",
            isDefault: true,
            fields: [{ apiName: "email", name: "Email", type: "email", required: false }],
          },
        ],
      },
    },
  },
  "POST /api/v1/objects": {
    description: "Creates a new custom object type in the workspace. Requires object.create on the key's permission profile.",
    requestBodyExample: { name: "Projects", apiName: "projects", attachmentsEnabled: true },
    responseBodyExample: {
      data: { object: { apiName: "projects", name: "Projects", isDefault: false, fields: [] } },
    },
  },
  "GET /api/v1/objects/:objectApiName": {
    description: "Fetches a single object by its API name, including field definitions the key may read.",
    pathParams: [{ name: "objectApiName", description: "Stable API name (e.g. contacts, deals)." }],
  },
  "PATCH /api/v1/objects/:objectApiName": {
    description: "Updates the display name and/or API name of an object.",
    pathParams: [{ name: "objectApiName", description: "Current API name of the object." }],
    requestBodyExample: { name: "Customers", apiName: "customers" },
  },
  "DELETE /api/v1/objects/:objectApiName": {
    description:
      "Deletes a custom object and its schema. Default CRM objects cannot be deleted.",
    pathParams: [{ name: "objectApiName", description: "API name of the custom object." }],
    responseBodyExample: { data: { deleted: true } },
  },
  "GET /api/v1/objects/:objectApiName/fields": {
    description: "Lists field definitions on an object that the API key may read.",
    pathParams: [{ name: "objectApiName", description: "Parent object API name." }],
  },
  "POST /api/v1/objects/:objectApiName/fields": {
    description:
      "Adds a new field to an object schema. Lookups accept lookup.targetObjectApiName or lookupTargetObjectApiName. Picklists accept selectOptions or options, with label or name.",
    pathParams: [{ name: "objectApiName", description: "Parent object API name." }],
    requestBodyExample: {
      name: "Industry",
      apiName: "industry",
      type: "select",
      required: false,
      selectOptions: [{ label: "SaaS", apiName: "saas" }],
    },
  },
  "GET /api/v1/objects/:objectApiName/fields/:fieldApiName": {
    description: "Returns one field definition.",
    pathParams: [
      { name: "objectApiName", description: "Parent object API name." },
      { name: "fieldApiName", description: "Field API name." },
    ],
  },
  "PATCH /api/v1/objects/:objectApiName/fields/:fieldApiName": {
    description: "Updates field label, API name, type, select options, or currency code.",
    pathParams: [
      { name: "objectApiName", description: "Parent object API name." },
      { name: "fieldApiName", description: "Field API name." },
    ],
    requestBodyExample: { name: "Industry segment" },
  },
  "DELETE /api/v1/objects/:objectApiName/fields/:fieldApiName": {
    description: "Removes a user-defined field from an object.",
    pathParams: [
      { name: "objectApiName", description: "Parent object API name." },
      { name: "fieldApiName", description: "Field API name." },
    ],
  },
  "GET /api/v1/objects/:objectApiName/records": {
    description:
      "Lists records for an object. Field values in responses are filtered to what the key may read.",
    pathParams: [{ name: "objectApiName", description: "Object API name (e.g. contacts)." }],
    queryParams: [
      { name: "limit", description: "Max records to return (1–100, default 25).", required: false },
      {
        name: "offset",
        description: "Number of matching records to skip for pagination (0–10,000, default 0).",
        required: false,
      },
      { name: "q", description: "Optional text search across record name and fields.", required: false },
    ],
    responseBodyExample: {
      data: {
        records: [{ id: "uuid", name: "Jane Doe", fields: { email: "jane@example.com" } }],
        count: 1,
        offset: 0,
        limit: 25,
        hasMore: false,
      },
    },
  },
  "POST /api/v1/objects/:objectApiName/records": {
    description: "Creates a record. Writable fields are limited by the permission profile.",
    pathParams: [{ name: "objectApiName", description: "Object API name." }],
    requestBodyExample: {
      name: "Jane Doe",
      fields: { email: "jane@example.com", status: "active" },
    },
  },
  "GET /api/v1/objects/:objectApiName/records/:recordId": {
    description: "Returns a single record by UUID.",
    pathParams: [
      { name: "objectApiName", description: "Object API name." },
      { name: "recordId", description: "Record UUID." },
    ],
  },
  "PATCH /api/v1/objects/:objectApiName/records/:recordId": {
    description: "Updates record name and/or field values.",
    pathParams: [
      { name: "objectApiName", description: "Object API name." },
      { name: "recordId", description: "Record UUID." },
    ],
    requestBodyExample: { fields: { status: "customer" } },
  },
  "DELETE /api/v1/objects/:objectApiName/records/:recordId": {
    description: "Permanently deletes a record.",
    pathParams: [
      { name: "objectApiName", description: "Object API name." },
      { name: "recordId", description: "Record UUID." },
    ],
  },
  "GET /api/v1/objects/:objectApiName/records/:recordId/notes": {
    description:
      "Lists notes on a record, newest first. Notes are a child of the record (not a schema field). View follows parent record view.",
    pathParams: [
      { name: "objectApiName", description: "Object API name." },
      { name: "recordId", description: "Record UUID." },
    ],
    responseBodyExample: {
      data: {
        notes: [
          {
            id: "…",
            body: "Follow-up after the demo.",
            preview: "Follow-up after the demo.",
            source: "user",
            createdBy: "…",
            createdByName: "Elena Stan",
            createdAt: "2026-08-18T12:00:00.000Z",
            isSystem: false,
          },
        ],
      },
    },
  },
  "POST /api/v1/objects/:objectApiName/records/:recordId/notes": {
    description:
      "Creates a note on a record. Requires record update. Pass source=system for notetaker/integration notes (displayed as System).",
    pathParams: [
      { name: "objectApiName", description: "Object API name." },
      { name: "recordId", description: "Record UUID." },
    ],
    requestBodyExample: { body: "Follow-up after the demo.", source: "api" },
    responseBodyExample: {
      data: {
        note: {
          id: "…",
          body: "Follow-up after the demo.",
          preview: "Follow-up after the demo.",
          source: "api",
          createdBy: "…",
          createdByName: "Integration bot",
          createdAt: "2026-08-18T12:00:00.000Z",
          isSystem: false,
        },
      },
    },
  },
  "DELETE /api/v1/objects/:objectApiName/records/:recordId/notes/:noteId": {
    description: "Deletes a note. Requires record update on the parent object.",
    pathParams: [
      { name: "objectApiName", description: "Object API name." },
      { name: "recordId", description: "Record UUID." },
      { name: "noteId", description: "Note UUID." },
    ],
    responseBodyExample: { data: { deleted: true, noteId: "…" } },
  },
  "GET /api/v1/import/jobs": {
    description:
      "Lists bulk import jobs for the workspace. Requires a workspace admin permission profile on the API key.",
    queryParams: [
      { name: "limit", description: "Max jobs to return (1–100, default 25).", required: false },
    ],
    responseBodyExample: {
      data: {
        jobs: [
          {
            id: "…",
            fileName: "contacts.csv",
            status: "succeeded",
            rowCount: 120,
            primaryObject: { apiName: "contacts", name: "Contacts" },
          },
        ],
      },
    },
  },
  "POST /api/v1/import/jobs": {
    description:
      "Creates a bulk import job. Send JSON with headers and rows, or multipart/form-data with a file field plus primaryObjectApiName. Discards other draft sessions for the key actor. Same validation and duplicate rules as Setup → Data import.",
    requestBodyExample: {
      fileName: "contacts.csv",
      headers: ["first_name", "last_name", "email"],
      rows: [{ first_name: "Ada", last_name: "Lovelace", email: "ada@example.com" }],
      primaryObjectApiName: "contacts",
      sourceType: "external_crm",
      duplicateMode: "update",
      primaryMappings: [
        { fileColumn: "first_name", fieldApiName: "first_name" },
        { fileColumn: "email", fieldApiName: "email" },
      ],
      embedded: {
        enabled: true,
        objectApiName: "companies",
        linkFieldApiName: "company",
        matchKeyColumn: "company_name",
        mappings: [{ fileColumn: "company_name", fieldApiName: "name" }],
      },
    },
    responseBodyExample: {
      data: {
        job: {
          id: "…",
          status: "draft",
          primaryObject: { apiName: "contacts", name: "Contacts" },
        },
      },
    },
  },
  "GET /api/v1/import/jobs/:jobId": {
    description: "Returns one import job with config, validation result, and result summary when finished.",
    pathParams: [{ name: "jobId", description: "Import job UUID." }],
  },
  "PATCH /api/v1/import/jobs/:jobId": {
    description: "Updates source type, primary object, duplicate mode, column mappings, or embedded object config.",
    pathParams: [{ name: "jobId", description: "Import job UUID." }],
    requestBodyExample: {
      duplicateMode: "update",
      primaryMappings: [{ fileColumn: "email", fieldApiName: "email" }],
    },
  },
  "DELETE /api/v1/import/jobs/:jobId": {
    description: "Removes an import job from history. Cannot delete running jobs.",
    pathParams: [{ name: "jobId", description: "Import job UUID." }],
    responseBodyExample: { data: { deleted: true } },
  },
  "POST /api/v1/import/jobs/:jobId/validate": {
    description:
      "Runs an all-or-nothing dry-run on every row. On success the job status becomes validated and can be run.",
    pathParams: [{ name: "jobId", description: "Import job UUID." }],
  },
  "POST /api/v1/import/jobs/:jobId/run": {
    description:
      "Executes a validated import job in the background. Returns 202 Accepted when the platform supports deferred work; otherwise waits and returns the finished job.",
    pathParams: [{ name: "jobId", description: "Import job UUID." }],
    responseBodyExample: {
      data: { jobId: "…", status: "running" },
    },
  },
};

export type EndpointDocExtra = Pick<
  ApiDocsEndpointDoc,
  | "description"
  | "pathParams"
  | "queryParams"
  | "requestBodyExample"
  | "responseBodyExample"
>;

export function buildDocumentedEndpoints(
  extras: Partial<Record<string, EndpointDocExtra>>,
): ApiDocsEndpointDoc[] {
  return API_V1_CATALOG.filter((entry) => entry.path !== "/api/v1").map((entry) => {
    const extra = extras[catalogEntryKey(entry)];
    return {
      ...entry,
      docId: endpointDocId(entry),
      description: extra?.description ?? entry.summary,
      pathParams: extra?.pathParams,
      queryParams: extra?.queryParams,
      requestBodyExample: extra?.requestBodyExample,
      responseBodyExample: extra?.responseBodyExample,
    };
  });
}

export function getDocumentedEndpoints(): ApiDocsEndpointDoc[] {
  return buildDocumentedEndpoints(ENDPOINT_DOCS);
}

export function getApiDocsGuideSections(baseUrl: string): ApiDocsGuideSection[] {
  const apiBase = `${baseUrl.replace(/\/$/, "")}${API_V1_BASE_PATH}`;

  return [
    {
      id: "introduction",
      title: "Introduction",
      keywords: ["overview", "rest", "headless", "crm", "v1"],
      paragraphs: [
        "The OSTRATA REST API lets external systems read and write workspace data: custom objects, fields, and records. It mirrors the same permission model as workspace members — each integration key is bound to a permission profile that controls what the key can do.",
        "The API is versioned under /api/v1. Breaking changes will ship under a new version prefix; non-breaking additions stay on v1.",
      ],
    },
    {
      id: "authentication",
      title: "Authentication",
      keywords: ["auth", "bearer", "api key", "osk", "token", "header"],
      paragraphs: [
        "Every request must include a workspace integration API key in the Authorization header. Keys are created by a workspace admin in Setup → API and are shown only once at creation.",
        "Revoked keys are rejected immediately. Keys do not expire automatically — rotate by creating a new key and revoking the old one.",
      ],
      codeBlocks: [
        {
          label: "Header",
          language: "http",
          code: "Authorization: Bearer osk_YOUR_SECRET_KEY",
        },
      ],
      listItems: [
        "Keys start with the prefix osk_.",
        "Never commit keys to source control or expose them in client-side apps.",
        "Assign the narrowest permission profile that satisfies the integration.",
      ],
    },
    {
      id: "getting-started",
      title: "Getting started",
      keywords: ["quickstart", "curl", "first request", "setup"],
      paragraphs: [
        "You need an API key from a workspace administrator. If you are building an integration for a customer workspace, ask their admin to create a dedicated permission profile (Setup → Permissions) and an integration key (Setup → API) with that profile.",
        "Replace the base URL below with your OSTRATA deployment origin (same host you use in the browser).",
      ],
      codeBlocks: [
        {
          label: "List contacts",
          language: "bash",
          code: `curl -s -H "Authorization: Bearer osk_YOUR_KEY" \\
  "${apiBase}/objects/contacts/records?limit=5"`,
        },
        {
          label: "Create a contact",
          language: "bash",
          code: `curl -s -X POST \\
  -H "Authorization: Bearer osk_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Jane Doe","fields":{"email":"jane@example.com"}}' \\
  "${apiBase}/objects/contacts/records"`,
        },
      ],
    },
    {
      id: "requests-and-responses",
      title: "Requests and responses",
      keywords: ["json", "format", "errors", "data", "envelope"],
      paragraphs: [
        "Request and response bodies are JSON. Use Content-Type: application/json on POST and PATCH requests with a body.",
        "Successful responses use a data envelope. Errors use an error object with code and message.",
      ],
      codeBlocks: [
        {
          label: "Success",
          language: "json",
          code: `{
  "data": { "record": { "id": "…", "name": "Jane Doe", "fields": {} } }
}`,
        },
        {
          label: "Error",
          language: "json",
          code: `{
  "error": {
    "code": "forbidden",
    "message": "This API key does not have permission for this action."
  }
}`,
        },
      ],
      listItems: [
        "unauthorized (401) — missing or invalid API key",
        "forbidden (403) — key valid but action not allowed by profile",
        "not_found (404) — object, field, or record not found",
        "bad_request (400) — validation failed",
        "conflict (409) — duplicate name or API name",
      ],
    },
    {
      id: "permissions",
      title: "Permissions",
      keywords: ["profiles", "rbac", "access", "capabilities"],
      paragraphs: [
        "Authorization is enforced from the permission profile attached to the API key — not from the admin who created the key. Create narrow profiles for integrations (e.g. “Zapier — contacts sync”) with only the object, field, and record rights required.",
        "Record responses omit field values the profile cannot read. Create and update requests ignore fields the profile cannot edit.",
      ],
      listItems: [
        "object.create / object.update / object.delete — schema-level object changes",
        "field.create / field.update / field.delete — field definitions on objects",
        "Per-object record view / create / update / delete — configured in the profile matrix",
        "Per-field read / edit — optional overrides per object",
      ],
    },
    {
      id: "objects-and-fields",
      title: "Objects and fields",
      keywords: ["schema", "api name", "custom object", "metadata"],
      paragraphs: [
        "Objects are addressed by apiName (e.g. contacts, deals, projects). Fields use apiName within their parent object.",
        "Standard CRM objects ship with every workspace. Custom objects are created via the API or Setup UI.",
      ],
    },
    {
      id: "records",
      title: "Records",
      keywords: ["data", "custom_data", "fields", "rows"],
      paragraphs: [
        "Records expose a name plus a fields object (maps to stored custom data). Lookup and address fields use the same key conventions as the OSTRATA UI.",
        "Each record also has a notes timeline (child of the record, not a schema field). List/create/delete notes under /records/:recordId/notes. View follows parent record view; create and delete follow parent record update.",
        "List records supports limit (1–100), offset (0–10,000), and q for text search. Responses include count, offset, limit, and hasMore for pagination.",
        "For large migrations, use bulk import jobs under /import/jobs instead of creating records one at a time.",
      ],
    },
    {
      id: "bulk-import",
      title: "Bulk import",
      keywords: ["import", "bulk", "csv", "migration", "jobs", "validate"],
      paragraphs: [
        "Bulk import mirrors Setup → Data import: create a job, map columns, validate every row, then run. Requires a workspace admin permission profile on the API key.",
        "Same limits apply: 10 MB files, 10,000 data rows, one primary object per job, optional one embedded related object. Validation is all-or-nothing — no partial writes.",
        "Workflow: POST /import/jobs → PATCH mappings (optional) → POST …/validate → POST …/run. Jobs run in the background; poll GET …/jobs/:jobId for status.",
      ],
      codeBlocks: [
        {
          label: "Create and validate",
          language: "bash",
          code: `curl -s -X POST \\
  -H "Authorization: Bearer osk_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"fileName":"contacts.csv","headers":["email"],"rows":[{"email":"ada@example.com","first_name":"Ada","last_name":"Lovelace"}],"primaryObjectApiName":"contacts","duplicateMode":"update"}' \\
  "${apiBase}/import/jobs"

curl -s -X POST \\
  -H "Authorization: Bearer osk_YOUR_KEY" \\
  "${apiBase}/import/jobs/JOB_ID/validate"`,
        },
        {
          label: "Run import",
          language: "bash",
          code: `curl -s -X POST \\
  -H "Authorization: Bearer osk_YOUR_KEY" \\
  "${apiBase}/import/jobs/JOB_ID/run"`,
        },
      ],
      listItems: [
        "JSON body — supply headers and rows directly (max 10,000 rows)",
        "Multipart — upload CSV or Excel (.csv, .xlsx, .xls) with primaryObjectApiName form field",
        "Standard and custom objects — primaryObjectApiName matches object API names",
        "embedded — create/update related records from the same rows and link via a lookup field",
        "duplicateMode — create, skip, or update (Contacts match email/phone; name-based objects match normalized name)",
        "Auto-number fields are system-generated; computed quote totals cannot be imported",
        "Events sync to Google Calendar when the API key actor has calendar connected",
      ],
    },
    {
      id: "inbound-webhooks",
      title: "Inbound webhooks",
      keywords: ["webhook", "inbound", "n8n", "automation", "whk"],
      paragraphs: [
        "Workspace admins create inbound endpoints in Setup → Webhooks. External systems POST JSON to receive CRM record creates or updates.",
        "Authenticate with Authorization: Bearer whk_… (token shown once when the endpoint is created).",
        "Field mapping in Setup defines how JSON paths map to CRM fields. Action can be create, update, or upsert (match on a field such as email).",
      ],
      codeBlocks: [
        {
          label: "POST inbound payload",
          language: "bash",
          code: `curl -s -X POST \\
  -H "Authorization: Bearer whk_YOUR_TOKEN" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Ada Lovelace","email":"ada@example.com"}' \\
  "${baseUrl}/api/webhooks/inbound/WEBHOOK_ID"`,
        },
      ],
      listItems: [
        "201 — record created; 200 — record updated",
        "Response body: { record_id, action: \"created\" | \"updated\" }",
        "Permission profile on the endpoint caps field-level write access",
        "Outbound record events are configured separately in Setup → Webhooks (not on /api/v1)",
      ],
    },
  ];
}

export function endpointGroupTitle(path: string): string {
  if (path.includes("/import/")) return "Bulk import";
  if (path.includes("/notes")) return "Notes";
  if (path.includes("/records")) return "Records";
  if (path.includes("/fields")) return "Fields";
  return "Objects";
}

export const API_DOCS_NAV_GUIDE_TITLE = "Guide";

export function buildApiDocsNavFromParts(
  guideSections: ApiDocsGuideSection[],
  endpoints: ApiDocsEndpointDoc[],
  guideTitle: string,
  groupTitleForPath: (path: string) => string,
  mcpGuideSections: ApiDocsGuideSection[] = [],
  mcpGuideTitle = "MCP",
): ApiDocsNavGroup[] {
  const guideGroup: ApiDocsNavGroup = {
    title: guideTitle,
    items: guideSections.map((section) => ({
      id: section.id,
      label: section.title,
      kind: "guide" as const,
      keywords: section.keywords,
    })),
  };

  const groups = new Map<string, ApiDocsNavItem[]>();

  for (const entry of endpoints) {
    const title = groupTitleForPath(entry.path);
    const items = groups.get(title) ?? [];
    items.push({
      id: entry.docId,
      label: `${entry.method} ${entry.path.replace("/api/v1", "")}`,
      kind: "endpoint",
      keywords: [
        entry.method,
        entry.path,
        entry.summary,
        entry.permission,
        entry.description,
      ],
    });
    groups.set(title, items);
  }

  const endpointGroups: ApiDocsNavGroup[] = [...groups.entries()].map(([title, items]) => ({
    title,
    items,
  }));

  const mcpGroup: ApiDocsNavGroup | null =
    mcpGuideSections.length > 0
      ? {
          title: mcpGuideTitle,
          items: mcpGuideSections.map((section) => ({
            id: section.id,
            label: section.title,
            kind: "guide" as const,
            keywords: section.keywords,
          })),
        }
      : null;

  return mcpGroup ? [guideGroup, mcpGroup, ...endpointGroups] : [guideGroup, ...endpointGroups];
}

export function buildApiDocsNav(): ApiDocsNavGroup[] {
  return buildApiDocsNavFromParts(
    getApiDocsGuideSections("https://YOUR_APP"),
    getDocumentedEndpoints(),
    API_DOCS_NAV_GUIDE_TITLE,
    endpointGroupTitle,
  );
}

export function methodBadgeClass(method: ApiCatalogMethod): string {
  switch (method) {
    case "GET":
      return "api-docs-method--get";
    case "POST":
      return "api-docs-method--post";
    case "PATCH":
      return "api-docs-method--patch";
    case "DELETE":
      return "api-docs-method--delete";
    default:
      return "";
  }
}

export const API_DOCS_PUBLIC_PATH = "/docs/api";

export function apiDocsVersionLabel(): string {
  return `v${API_V1_VERSION}`;
}

export {
  buildApiDocsNavForLocale,
  getApiDocsGuideSectionsForLocale,
  getApiDocsUiStrings,
  getDocumentedEndpointsForLocale,
  type ApiDocsUiStrings,
} from "@/lib/api/v1/docs-content-locale";
