import { ADDRESS_FIELD_TYPE } from "@/lib/workspace/address-field";
import { COUNTRY_FIELD_TYPE } from "@/lib/workspace/country-field";
import {
  SELECT_FIELD_TYPE,
  selectOptionFromLabel,
  type SelectFieldOption,
} from "@/lib/workspace/select-field";
import {
  ASSIGNEE_FIELD_API_NAME,
  OWNER_FIELD_API_NAME,
  REMINDER_AT_FIELD_API_NAME,
  REMINDER_SENT_AT_FIELD_API_NAME,
  SET_REMINDER_FIELD_API_NAME,
  USERS_OBJECT_NAME,
} from "@/lib/workspace/users-schema";

/** Default industry picklist for Companies (seeded on new workspaces). */
const STANDARD_INDUSTRY_SELECT_OPTIONS: readonly SelectFieldOption[] = [
  selectOptionFromLabel("Software & Technology", "software_technology"),
  selectOptionFromLabel("Financial Services", "financial_services"),
  selectOptionFromLabel("Healthcare & Life Sciences", "healthcare_life_sciences"),
  selectOptionFromLabel("Manufacturing", "manufacturing"),
  selectOptionFromLabel("Retail & E-commerce", "retail_ecommerce"),
  selectOptionFromLabel("Professional Services", "professional_services"),
  selectOptionFromLabel("Real Estate", "real_estate"),
  selectOptionFromLabel("Education", "education"),
  selectOptionFromLabel("Energy & Utilities", "energy_utilities"),
  selectOptionFromLabel("Media & Entertainment", "media_entertainment"),
] as const;

export type DefaultObjectSchemaFieldTemplate = {
  name: string;
  apiName?: string;
  type: string;
  required?: boolean;
  /** When true, field is omitted from record layouts / create forms. */
  hiddenFromLayout?: boolean;
  selectOptions?: readonly SelectFieldOption[];
  currencyCode?: string;
  currencyDecimals?: number;
  autoNumberFormat?: string;
  autoNumberStart?: number;
  /** When type is lookup, the related standard object name (e.g. "Companies"). */
  lookupTargetObjectName?: string;
  lookupCardinality?: "one" | "many";
};

export type DefaultObjectSchemaTemplate = {
  name: string;
  fields: DefaultObjectSchemaFieldTemplate[];
};

/** Required Owner lookup → Users (injected onto every CRM object except Users). */
export const OWNER_FIELD_TEMPLATE: DefaultObjectSchemaFieldTemplate = {
  name: "Owner",
  apiName: OWNER_FIELD_API_NAME,
  type: "lookup",
  required: true,
  lookupTargetObjectName: USERS_OBJECT_NAME,
  lookupCardinality: "one",
};

/** Whether this standard object should receive the Owner field. */
export function templateIncludesOwnerField(templateName: string): boolean {
  return templateName !== USERS_OBJECT_NAME;
}

export const DEFAULT_OBJECT_SCHEMAS: readonly DefaultObjectSchemaTemplate[] = [
  {
    name: "Companies",
    fields: [
      { name: "Name", apiName: "name", type: "text_short", required: true },
      {
        name: "Type",
        apiName: "type",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("Prospect Organization", "prospect_organization"),
          selectOptionFromLabel("Customer Organization", "customer_organization"),
          selectOptionFromLabel("Partner Organization", "partner_organization"),
          selectOptionFromLabel("Competitor", "competitor"),
          selectOptionFromLabel("Other", "other"),
        ],
      },
      {
        name: "Industry",
        apiName: "industry",
        type: SELECT_FIELD_TYPE,
        selectOptions: STANDARD_INDUSTRY_SELECT_OPTIONS,
        required: false,
      },
      { name: "Annual revenue", apiName: "annual_revenue", type: "currency", required: false },
      { name: "Employee count", apiName: "employee_count", type: "number", required: false },
      { name: "Website", apiName: "website", type: "url", required: false },
      { name: "Country", apiName: "country", type: COUNTRY_FIELD_TYPE, required: false },
      { name: "Address", apiName: "address", type: ADDRESS_FIELD_TYPE, required: false },
      { name: "Phone", apiName: "phone", type: "phone", required: false },
      {
        name: "Parent company",
        apiName: "parent_company",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Companies",
        lookupCardinality: "one",
      },
      {
        name: "Source",
        apiName: "source",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("Website Form", "website_form"),
          selectOptionFromLabel("Phone Request", "phone_request"),
          selectOptionFromLabel("Partner Intro", "partner_intro"),
          selectOptionFromLabel("Data Import", "data_import"),
          selectOptionFromLabel("Event Booth", "event_booth"),
          selectOptionFromLabel("Internal Entry", "internal_entry"),
          selectOptionFromLabel("Registry", "registry"),
          selectOptionFromLabel("Other", "other"),
        ],
      },
      { name: "SIREN", apiName: "siren", type: "text_short", required: false },
      { name: "SIRET", apiName: "siret", type: "text_short", required: false },
      { name: "VAT number", apiName: "vat_number", type: "text_short", required: false },
      { name: "Legal form", apiName: "legal_form", type: "text_short", required: false },
      { name: "NAF code", apiName: "naf_code", type: "text_short", required: false },
      { name: "Registration date", apiName: "registration_date", type: "date", required: false },
      {
        name: "Legal status",
        apiName: "legal_status",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("Active", "active"),
          selectOptionFromLabel("Closed", "closed"),
          selectOptionFromLabel("Inactive", "inactive"),
        ],
      },
      { name: "Enrichment date", apiName: "enrichment_date", type: "date", required: false },
      { name: "BODACC last event", apiName: "bodacc_last_event", type: "text_short", required: false },
      { name: "BODACC alert", apiName: "bodacc_alert", type: "checkbox", required: false },
      { name: "Description", apiName: "description", type: "text_long", required: false },
      { name: "AI Insights", apiName: "ai_insights", type: "ai_long_text", required: false },
      { name: "AI Score", apiName: "ai_score", type: "ai_score", required: false },
    ],
  },
  {
    name: "Contacts",
    fields: [
      { name: "First name", apiName: "first_name", type: "text_short", required: true },
      { name: "Last name", apiName: "last_name", type: "text_short", required: true },
      { name: "Email", apiName: "email", type: "email", required: false },
      { name: "Phone", apiName: "phone", type: "phone", required: false },
      { name: "Title", apiName: "title", type: "text_short", required: false },
      {
        name: "Company",
        apiName: "company",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Companies",
        lookupCardinality: "one",
      },
      {
        name: "Reports to",
        apiName: "reports_to",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Contacts",
        lookupCardinality: "one",
      },
      { name: "Birthdate", apiName: "birthdate", type: "date", required: false },
      { name: "Address", apiName: "address", type: ADDRESS_FIELD_TYPE, required: false },
      {
        name: "Lifecycle stage",
        apiName: "lifecycle_stage",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("Prospecting", "prospecting"),
          selectOptionFromLabel("Working", "working"),
          selectOptionFromLabel("Customer", "customer"),
          selectOptionFromLabel("Former customer", "former_customer"),
        ],
      },
      {
        name: "Contact source",
        apiName: "contact_source",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("Web form", "web_form"),
          selectOptionFromLabel("Meta campaign", "meta_campaign"),
          selectOptionFromLabel("Adwords campaign", "adwords_campaign"),
          selectOptionFromLabel("Registry", "registry"),
        ],
      },
      { name: "Registry role", apiName: "registry_role", type: "text_short", required: false },
      { name: "Registry import date", apiName: "registry_import_date", type: "date", required: false },
      { name: "Registry contact", apiName: "is_registry_contact", type: "checkbox", required: false },
      { name: "Description", apiName: "description", type: "text_long", required: false },
      { name: "AI Score", apiName: "ai_score", type: "ai_score", required: false },
    ],
  },
  {
    name: "Leads",
    fields: [
      { name: "First name", apiName: "first_name", type: "text_short", required: true },
      { name: "Last name", apiName: "last_name", type: "text_short", required: true },
      { name: "Company name", apiName: "company_name", type: "text_short", required: true },
      { name: "Email", apiName: "email", type: "email", required: false },
      { name: "Phone", apiName: "phone", type: "phone", required: false },
      {
        name: "Lead source",
        apiName: "lead_source",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("Website Form", "website_form"),
          selectOptionFromLabel("Phone Request", "phone_request"),
          selectOptionFromLabel("Partner Intro", "partner_intro"),
          selectOptionFromLabel("Data Import", "data_import"),
          selectOptionFromLabel("Event Booth", "event_booth"),
          selectOptionFromLabel("Other", "other"),
        ],
      },
      {
        name: "Status",
        apiName: "status",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("New", "new"),
          selectOptionFromLabel("Working", "working"),
          selectOptionFromLabel("Qualified", "qualified"),
          selectOptionFromLabel("Converted", "converted"),
          selectOptionFromLabel("Not a fit", "not_a_fit"),
        ],
      },
      { name: "Description", apiName: "description", type: "text_long", required: false },
    ],
  },
  {
    name: "Deals",
    fields: [
      { name: "Name", apiName: "name", type: "text_short", required: true },
      {
        name: "Amount",
        apiName: "amount",
        type: "currency",
        required: false,
        currencyDecimals: 2,
      },
      {
        name: "Stage",
        apiName: "stage",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("Qualification", "qualification"),
          selectOptionFromLabel("Solution Review", "solution_review"),
          selectOptionFromLabel("Proposal Sent", "proposal_sent"),
          selectOptionFromLabel("Negotiation", "negotiation"),
          selectOptionFromLabel("Closed Won", "closed_won"),
          selectOptionFromLabel("Closed Lost", "closed_lost"),
        ],
        required: false,
      },
      { name: "Probability", apiName: "probability", type: "percent", required: false },
      { name: "Close date", apiName: "close_date", type: "date", required: false },
      {
        name: "Primary contact",
        apiName: "primary_contact",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Contacts",
        lookupCardinality: "one",
      },
      {
        name: "Company",
        apiName: "company",
        type: "lookup",
        required: true,
        lookupTargetObjectName: "Companies",
        lookupCardinality: "one",
      },
      { name: "Description", apiName: "description", type: "text_long", required: false },
      { name: "AI Insights", apiName: "ai_insights", type: "ai_long_text", required: false },
      { name: "AI Score", apiName: "ai_score", type: "ai_score", required: false },
    ],
  },
  {
    name: "Deal Products",
    fields: [
      {
        name: "Line number",
        apiName: "line_number",
        type: "auto_number",
        required: true,
        autoNumberFormat: "DLI-{0000}",
        autoNumberStart: 1,
      },
      {
        name: "Deal",
        apiName: "deal",
        type: "lookup",
        required: true,
        lookupTargetObjectName: "Deals",
        lookupCardinality: "one",
      },
      {
        name: "Product",
        apiName: "product",
        type: "lookup",
        required: true,
        lookupTargetObjectName: "Products",
        lookupCardinality: "one",
      },
      { name: "Quantity", apiName: "quantity", type: "number", required: true },
      { name: "Unit price", apiName: "unit_price", type: "currency", required: false },
      { name: "Discount", apiName: "discount", type: "percent", required: false },
      { name: "Description", apiName: "description", type: "text_long", required: false },
    ],
  },
  {
    name: "Products",
    fields: [
      { name: "Name", apiName: "name", type: "text_short", required: true },
      { name: "SKU", apiName: "sku", type: "text_short", required: false },
      { name: "Family", apiName: "family", type: "text_short", required: false },
      { name: "List price", apiName: "list_price", type: "currency", required: false },
      { name: "Active", apiName: "active", type: "checkbox", required: false },
      { name: "Description", apiName: "description", type: "text_long", required: false },
    ],
  },
  {
    name: "Cases",
    fields: [
      {
        name: "Case number",
        apiName: "case_number",
        type: "auto_number",
        required: true,
        autoNumberFormat: "CASE-{00000}",
        autoNumberStart: 10000,
      },
      { name: "Subject", apiName: "subject", type: "text_short", required: true },
      {
        name: "Company",
        apiName: "company",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Companies",
        lookupCardinality: "one",
      },
      {
        name: "Contact",
        apiName: "contact",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Contacts",
        lookupCardinality: "one",
      },
      {
        name: "Status",
        apiName: "status",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("New", "new"),
          selectOptionFromLabel("In progress", "in_progress"),
          selectOptionFromLabel("Awaiting customer", "awaiting_customer"),
          selectOptionFromLabel("Resolved", "resolved"),
          selectOptionFromLabel("Closed", "closed"),
        ],
      },
      {
        name: "Priority",
        apiName: "priority",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("Low", "low"),
          selectOptionFromLabel("Normal", "normal"),
          selectOptionFromLabel("High", "high"),
          selectOptionFromLabel("Urgent", "urgent"),
        ],
      },
      { name: "Description", apiName: "description", type: "text_long", required: false },
    ],
  },
  {
    name: "Tasks",
    fields: [
      { name: "Title", apiName: "title", type: "text_short", required: true },
      {
        name: "Assignee",
        apiName: ASSIGNEE_FIELD_API_NAME,
        type: "lookup",
        required: true,
        lookupTargetObjectName: USERS_OBJECT_NAME,
        lookupCardinality: "one",
      },
      { name: "Due date", apiName: "due_date", type: "datetime", required: false },
      {
        name: "Status",
        apiName: "status",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          { label: "Open", apiName: "open" },
          { label: "In Progress", apiName: "in_progress" },
          { label: "Done", apiName: "done" },
        ],
        required: false,
      },
      {
        name: "Priority",
        apiName: "priority",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          { label: "Low", apiName: "low" },
          { label: "Medium", apiName: "medium" },
          { label: "High", apiName: "high" },
        ],
        required: false,
      },
      { name: "Related to", apiName: "related_to", type: "text_short", required: false },
      { name: "Comments", apiName: "comments", type: "text_long", required: false },
      {
        name: "Set reminder",
        apiName: SET_REMINDER_FIELD_API_NAME,
        type: "checkbox",
        required: false,
      },
      {
        name: "Reminder at",
        apiName: REMINDER_AT_FIELD_API_NAME,
        type: "datetime",
        required: false,
      },
      {
        name: "Reminder sent at",
        apiName: REMINDER_SENT_AT_FIELD_API_NAME,
        type: "datetime",
        required: false,
        hiddenFromLayout: true,
      },
    ],
  },
  {
    name: USERS_OBJECT_NAME,
    fields: [
      { name: "Name", apiName: "name", type: "text_short", required: true },
      { name: "Email", apiName: "email", type: "email", required: false },
    ],
  },
  {
    name: "Events",
    fields: [
      { name: "Subject", apiName: "subject", type: "text_short", required: true },
      { name: "Start datetime", apiName: "start_datetime", type: "datetime", required: true },
      { name: "End datetime", apiName: "end_datetime", type: "datetime", required: false },
      {
        name: "Contact",
        apiName: "contact",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Contacts",
        lookupCardinality: "one",
      },
      {
        name: "Deal",
        apiName: "deal",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Deals",
        lookupCardinality: "one",
      },
      { name: "Location", apiName: "location", type: "text_short", required: false },
      { name: "Description", apiName: "description", type: "text_long", required: false },
      { name: "Meeting link", apiName: "meeting_link", type: "url", required: false },
      {
        name: "Google calendar event id",
        apiName: "google_calendar_event_id",
        type: "text_short",
        required: false,
      },
    ],
  },
  {
    name: "Contracts",
    fields: [
      {
        name: "Contract number",
        apiName: "contract_number",
        type: "auto_number",
        required: true,
        autoNumberFormat: "CTR-{0000}",
        autoNumberStart: 1,
      },
      { name: "Name", apiName: "name", type: "text_short", required: true },
      {
        name: "Company",
        apiName: "company",
        type: "lookup",
        required: true,
        lookupTargetObjectName: "Companies",
        lookupCardinality: "one",
      },
      { name: "Start date", apiName: "start_date", type: "date", required: false },
      { name: "End date", apiName: "end_date", type: "date", required: false },
      {
        name: "Status",
        apiName: "status",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("Draft", "draft"),
          selectOptionFromLabel("Pending signature", "pending_signature"),
          selectOptionFromLabel("Active", "active"),
          selectOptionFromLabel("Expired", "expired"),
        ],
      },
    ],
  },
  {
    name: "Dashboards",
    fields: [
      { name: "Title", apiName: "name", type: "text_short", required: true },
      { name: "Position", apiName: "position", type: "number", required: false },
      {
        name: "Page layout id",
        apiName: "page_layout_id",
        type: "text_short",
        required: false,
      },
    ],
  },
  {
    name: "Orders",
    fields: [
      {
        name: "Order number",
        apiName: "order_number",
        type: "auto_number",
        required: true,
        autoNumberFormat: "ORD-{00000}",
        autoNumberStart: 10000,
      },
      { name: "Name", apiName: "name", type: "text_short", required: true },
      {
        name: "Company",
        apiName: "company",
        type: "lookup",
        required: true,
        lookupTargetObjectName: "Companies",
        lookupCardinality: "one",
      },
      {
        name: "Contract",
        apiName: "contract",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Contracts",
        lookupCardinality: "one",
      },
      {
        name: "Deal",
        apiName: "deal",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Deals",
        lookupCardinality: "one",
      },
      { name: "Order date", apiName: "order_date", type: "date", required: false },
      {
        name: "Status",
        apiName: "status",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("Draft", "draft"),
          selectOptionFromLabel("Submitted", "submitted"),
          selectOptionFromLabel("Fulfilled", "fulfilled"),
          selectOptionFromLabel("Cancelled", "cancelled"),
        ],
      },
    ],
  },
  {
    name: "Order Products",
    fields: [
      {
        name: "Line number",
        apiName: "line_number",
        type: "auto_number",
        required: true,
        autoNumberFormat: "ORI-{0000}",
        autoNumberStart: 1,
      },
      {
        name: "Order",
        apiName: "order",
        type: "lookup",
        required: true,
        lookupTargetObjectName: "Orders",
        lookupCardinality: "one",
      },
      {
        name: "Product",
        apiName: "product",
        type: "lookup",
        required: true,
        lookupTargetObjectName: "Products",
        lookupCardinality: "one",
      },
      { name: "Quantity", apiName: "quantity", type: "number", required: true },
      { name: "Unit price", apiName: "unit_price", type: "currency", required: false },
    ],
  },
  {
    name: "Quotes",
    fields: [
      {
        name: "Quote number",
        apiName: "quote_number",
        type: "auto_number",
        required: true,
        autoNumberFormat: "QTE-{0000}",
        autoNumberStart: 1,
      },
      { name: "Name", apiName: "name", type: "text_short", required: true },
      {
        name: "Deal",
        apiName: "deal",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Deals",
        lookupCardinality: "one",
      },
      {
        name: "Company",
        apiName: "company",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Companies",
        lookupCardinality: "one",
      },
      {
        name: "Contact",
        apiName: "contact",
        type: "lookup",
        required: false,
        lookupTargetObjectName: "Contacts",
        lookupCardinality: "one",
      },
      { name: "Expiration date", apiName: "expiration_date", type: "date", required: false },
      { name: "Address", apiName: "address", type: ADDRESS_FIELD_TYPE, required: false },
      {
        name: "Status",
        apiName: "status",
        type: SELECT_FIELD_TYPE,
        selectOptions: [
          selectOptionFromLabel("Draft", "draft"),
          selectOptionFromLabel("Shared", "shared"),
          selectOptionFromLabel("Approved", "approved"),
          selectOptionFromLabel("Rejected", "rejected"),
        ],
      },
      { name: "Total", apiName: "total", type: "currency", required: false },
    ],
  },
  {
    name: "Quote Items",
    fields: [
      {
        name: "Line number",
        apiName: "line_number",
        type: "auto_number",
        required: true,
        autoNumberFormat: "QTI-{0000}",
        autoNumberStart: 1,
      },
      {
        name: "Quote",
        apiName: "quote",
        type: "lookup",
        required: true,
        lookupTargetObjectName: "Quotes",
        lookupCardinality: "one",
      },
      {
        name: "Product",
        apiName: "product",
        type: "lookup",
        required: true,
        lookupTargetObjectName: "Products",
        lookupCardinality: "one",
      },
      { name: "Quantity", apiName: "quantity", type: "number", required: true },
      { name: "Unit price", apiName: "unit_price", type: "currency", required: false },
      { name: "Discount", apiName: "discount", type: "percent", required: false },
      { name: "Line total", apiName: "line_total", type: "currency", required: false },
    ],
  },
] as const;

export const DEFAULT_OBJECT_SCHEMA_NAMES = DEFAULT_OBJECT_SCHEMAS.map((s) => s.name);
