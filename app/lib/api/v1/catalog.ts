export type ApiCatalogMethod = "GET" | "POST" | "PATCH" | "DELETE";

export type ApiCatalogEntry = {
  method: ApiCatalogMethod;
  path: string;
  summary: string;
  permission: string;
  since: string;
  deprecated?: boolean;
  exampleCurl?: string;
};

export const API_V1_VERSION = "v1";
export const API_V1_BASE_PATH = "/api/v1";

export const API_V1_CATALOG: ApiCatalogEntry[] = [
  {
    method: "GET",
    path: "/api/v1",
    summary: "API index and endpoint catalog",
    permission: "Any valid API key",
    since: "2026-06-03",
  },
  {
    method: "GET",
    path: "/api/v1/objects",
    summary: "List objects visible to the key",
    permission: "Object view (via permission profile)",
    since: "2026-06-03",
    exampleCurl: `curl -H "Authorization: Bearer osk_YOUR_KEY" \\
  "https://YOUR_APP/api/v1/objects"`,
  },
  {
    method: "POST",
    path: "/api/v1/objects",
    summary: "Create a custom object",
    permission: "object.create",
    since: "2026-06-03",
    exampleCurl: `curl -X POST -H "Authorization: Bearer osk_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Projects","apiName":"projects"}' \\
  "https://YOUR_APP/api/v1/objects"`,
  },
  {
    method: "GET",
    path: "/api/v1/objects/:objectApiName",
    summary: "Get one object and readable fields",
    permission: "Object view",
    since: "2026-06-03",
  },
  {
    method: "PATCH",
    path: "/api/v1/objects/:objectApiName",
    summary: "Update object name or API name",
    permission: "object.update",
    since: "2026-06-03",
  },
  {
    method: "DELETE",
    path: "/api/v1/objects/:objectApiName",
    summary: "Delete a custom object (not default CRM objects)",
    permission: "object.delete",
    since: "2026-06-03",
  },
  {
    method: "GET",
    path: "/api/v1/objects/:objectApiName/fields",
    summary: "List readable fields on an object",
    permission: "Object view",
    since: "2026-06-03",
  },
  {
    method: "POST",
    path: "/api/v1/objects/:objectApiName/fields",
    summary: "Add a field to an object",
    permission: "field.create",
    since: "2026-06-03",
  },
  {
    method: "GET",
    path: "/api/v1/objects/:objectApiName/fields/:fieldApiName",
    summary: "Get one field definition",
    permission: "Object view + field read",
    since: "2026-06-03",
  },
  {
    method: "PATCH",
    path: "/api/v1/objects/:objectApiName/fields/:fieldApiName",
    summary: "Update field label, API name, type, or options",
    permission: "field.update",
    since: "2026-06-03",
  },
  {
    method: "DELETE",
    path: "/api/v1/objects/:objectApiName/fields/:fieldApiName",
    summary: "Remove a field from an object",
    permission: "field.delete",
    since: "2026-06-03",
  },
  {
    method: "GET",
    path: "/api/v1/objects/:objectApiName/records",
    summary: "List records (limit, offset, optional q text search)",
    permission: "Record view on object",
    since: "2026-06-03",
    exampleCurl: `curl -H "Authorization: Bearer osk_YOUR_KEY" \\
  "https://YOUR_APP/api/v1/objects/contacts/records?limit=20&offset=0"`,
  },
  {
    method: "POST",
    path: "/api/v1/objects/:objectApiName/records",
    summary: "Create a record",
    permission: "Record create on object",
    since: "2026-06-03",
    exampleCurl: `curl -X POST -H "Authorization: Bearer osk_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"name":"Jane Doe","fields":{"email":"jane@example.com"}}' \\
  "https://YOUR_APP/api/v1/objects/contacts/records"`,
  },
  {
    method: "GET",
    path: "/api/v1/objects/:objectApiName/records/:recordId",
    summary: "Get one record",
    permission: "Record view on object",
    since: "2026-06-03",
  },
  {
    method: "PATCH",
    path: "/api/v1/objects/:objectApiName/records/:recordId",
    summary: "Update a record",
    permission: "Record update on object + field edit",
    since: "2026-06-03",
  },
  {
    method: "DELETE",
    path: "/api/v1/objects/:objectApiName/records/:recordId",
    summary: "Delete a record",
    permission: "Record delete on object",
    since: "2026-06-03",
  },
  {
    method: "GET",
    path: "/api/v1/objects/:objectApiName/records/:recordId/notes",
    summary: "List notes on a record (newest first)",
    permission: "Record view on object",
    since: "2026-08-18",
    exampleCurl: `curl -H "Authorization: Bearer osk_YOUR_KEY" \\
  "https://YOUR_APP/api/v1/objects/contacts/records/RECORD_ID/notes"`,
  },
  {
    method: "POST",
    path: "/api/v1/objects/:objectApiName/records/:recordId/notes",
    summary: "Create a note on a record",
    permission: "Record update on object",
    since: "2026-08-18",
    exampleCurl: `curl -X POST -H "Authorization: Bearer osk_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"body":"Follow-up after the demo.","source":"api"}' \\
  "https://YOUR_APP/api/v1/objects/contacts/records/RECORD_ID/notes"`,
  },
  {
    method: "DELETE",
    path: "/api/v1/objects/:objectApiName/records/:recordId/notes/:noteId",
    summary: "Delete a note",
    permission: "Record update on object",
    since: "2026-08-18",
  },
  {
    method: "GET",
    path: "/api/v1/import/jobs",
    summary: "List bulk import jobs",
    permission: "Workspace admin profile on API key",
    since: "2026-06-18",
    exampleCurl: `curl -H "Authorization: Bearer osk_YOUR_KEY" \\
  "https://YOUR_APP/api/v1/import/jobs?limit=25"`,
  },
  {
    method: "POST",
    path: "/api/v1/import/jobs",
    summary: "Create a bulk import job (JSON rows or multipart file)",
    permission: "Workspace admin profile on API key",
    since: "2026-06-18",
    exampleCurl: `curl -X POST -H "Authorization: Bearer osk_YOUR_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"fileName":"contacts.csv","headers":["first_name","email"],"rows":[{"first_name":"Ada","email":"ada@example.com"}],"primaryObjectApiName":"contacts"}' \\
  "https://YOUR_APP/api/v1/import/jobs"`,
  },
  {
    method: "GET",
    path: "/api/v1/import/jobs/:jobId",
    summary: "Get import job status, config, and validation",
    permission: "Workspace admin profile on API key",
    since: "2026-06-18",
  },
  {
    method: "PATCH",
    path: "/api/v1/import/jobs/:jobId",
    summary: "Update import mappings and settings",
    permission: "Workspace admin profile on API key",
    since: "2026-06-18",
  },
  {
    method: "DELETE",
    path: "/api/v1/import/jobs/:jobId",
    summary: "Delete an import job (not while running)",
    permission: "Workspace admin profile on API key",
    since: "2026-06-18",
  },
  {
    method: "POST",
    path: "/api/v1/import/jobs/:jobId/validate",
    summary: "Validate all rows (all-or-nothing dry-run)",
    permission: "Workspace admin profile on API key",
    since: "2026-06-18",
  },
  {
    method: "POST",
    path: "/api/v1/import/jobs/:jobId/run",
    summary: "Run a validated import job in the background",
    permission: "Workspace admin profile on API key",
    since: "2026-06-18",
    exampleCurl: `curl -X POST -H "Authorization: Bearer osk_YOUR_KEY" \\
  "https://YOUR_APP/api/v1/import/jobs/JOB_UUID/run"`,
  },
];

export function buildApiV1Index() {
  return {
    version: API_V1_VERSION,
    basePath: API_V1_BASE_PATH,
    authentication: {
      type: "bearer",
      header: "Authorization: Bearer osk_…",
    },
    endpoints: API_V1_CATALOG.filter((entry) => entry.path !== "/api/v1"),
  };
}

export function substituteCatalogExampleUrl(example: string, baseUrl: string): string {
  return example.replace(/https:\/\/YOUR_APP/g, baseUrl.replace(/\/$/, ""));
}
