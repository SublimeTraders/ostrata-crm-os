/** Seed allowlist for Standard Views (OS-73). Api names from toApiName(object name). */
export const STANDARD_VIEW_SEED_API_NAMES = [
  "companies",
  "contacts",
  "dashboards",
  "deals",
  "tasks",
  "contracts",
  "leads",
  "orders",
] as const;

export type StandardViewSeedApiName = (typeof STANDARD_VIEW_SEED_API_NAMES)[number];

export type StandardViewSeedTemplate = {
  apiName: StandardViewSeedApiName;
  title: string;
  icon: string;
  color: string;
  viewType: "list" | "kanban";
  allowedTypes: Array<"list" | "kanban">;
  kanbanFieldApiName: string | null;
  columns: string[];
  searchFields: string[];
  operationsSortOrder: number;
};

export const STANDARD_VIEW_SEED_TEMPLATES: readonly StandardViewSeedTemplate[] = [
  {
    apiName: "companies",
    title: "Companies",
    icon: "building-2",
    color: "#1d4ed8",
    viewType: "list",
    allowedTypes: ["list"],
    kanbanFieldApiName: null,
    columns: ["name", "type", "industry", "website", "phone", "country"],
    searchFields: ["name", "website"],
    operationsSortOrder: 0,
  },
  {
    apiName: "contacts",
    title: "Contacts",
    icon: "users",
    color: "#0f766e",
    viewType: "list",
    allowedTypes: ["list"],
    kanbanFieldApiName: null,
    columns: ["first_name", "last_name", "email", "phone", "title", "company"],
    searchFields: ["first_name", "last_name", "email"],
    operationsSortOrder: 1,
  },
  {
    apiName: "dashboards",
    title: "Dashboards",
    icon: "layout-dashboard",
    color: "#0369a1",
    viewType: "list",
    allowedTypes: ["list"],
    kanbanFieldApiName: null,
    columns: ["name", "created_by", "created_at", "updated_at"],
    searchFields: ["name"],
    operationsSortOrder: 2,
  },
  {
    apiName: "deals",
    title: "Deals",
    icon: "handshake",
    color: "#7c3aed",
    viewType: "kanban",
    allowedTypes: ["list", "kanban"],
    kanbanFieldApiName: "stage",
    columns: ["name", "amount", "stage", "probability", "company", "primary_contact"],
    searchFields: ["name"],
    operationsSortOrder: 3,
  },
  {
    apiName: "tasks",
    title: "Tasks",
    icon: "list-todo",
    color: "#c2410c",
    viewType: "list",
    allowedTypes: ["list"],
    kanbanFieldApiName: null,
    columns: ["title", "assignee", "status", "priority", "due_date", "owner"],
    searchFields: ["title"],
    operationsSortOrder: 4,
  },
  {
    apiName: "contracts",
    title: "Contracts",
    icon: "file-text",
    color: "#15803d",
    viewType: "list",
    allowedTypes: ["list"],
    kanbanFieldApiName: null,
    columns: ["contract_number", "name", "company", "status", "start_date", "end_date"],
    searchFields: ["name", "contract_number"],
    operationsSortOrder: 5,
  },
  {
    apiName: "leads",
    title: "Leads",
    icon: "user-plus",
    color: "#be123c",
    viewType: "list",
    allowedTypes: ["list"],
    kanbanFieldApiName: null,
    columns: ["first_name", "last_name", "company_name", "email", "status", "lead_source"],
    searchFields: ["first_name", "last_name", "email", "company_name"],
    operationsSortOrder: 6,
  },
  {
    apiName: "orders",
    title: "Orders",
    icon: "shopping-cart",
    color: "#a16207",
    viewType: "list",
    allowedTypes: ["list"],
    kanbanFieldApiName: null,
    columns: ["order_number", "name", "company", "status", "order_date"],
    searchFields: ["name", "order_number"],
    operationsSortOrder: 7,
  },
] as const;

export const DEFAULT_STANDARD_VIEW_CATEGORY_NAME = "CRM";
