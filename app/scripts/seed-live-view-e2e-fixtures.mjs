/**
 * Seed deterministic live views for Playwright E2E.
 *
 * Usage (from ostrata/):
 *   PLAYWRIGHT_TEST_EMAIL=user@example.com node ./scripts/seed-live-view-e2e-fixtures.mjs
 */

import { createClient } from "@supabase/supabase-js";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const FIXTURE_VIEW_IDS = {
  sidebarScroll: "e2e00000-0000-4000-8000-000000000001",
  frenchLabels: "e2e00000-0000-4000-8000-000000000002",
  recordList: "e2e00000-0000-4000-8000-000000000003",
  frenchChat: "e2e00000-0000-4000-8000-000000000004",
  emailCompose: "e2e00000-0000-4000-8000-000000000005",
};

const E2E_EMAIL_CONTACT_ID = "e2e00000-0000-4000-8000-000000000011";

function loadEnvLocal() {
  const path = resolve(process.cwd(), ".env.local");
  try {
    const raw = readFileSync(path, "utf8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = value;
    }
  } catch {
    console.warn("No .env.local found; using process environment.");
  }
}

function loadHtmlTemplate(name) {
  const path = resolve(process.cwd(), "e2e/fixtures/html", `${name}.html`);
  return readFileSync(path, "utf8");
}

function fillTemplate(html, { schemaId, recordId }) {
  return html.replaceAll("__SCHEMA_ID__", schemaId).replaceAll("__RECORD_ID__", recordId);
}

function pickE2ESchema(schemas) {
  return (
    schemas.find((entry) => entry.api_name === "contacts") ??
    schemas.find((entry) => entry.api_name === "contact") ??
    schemas.find((entry) => /contact/i.test(entry.name)) ??
    schemas[0]
  );
}

function pickDealsSchema(schemas) {
  return (
    schemas.find((entry) => entry.api_name === "deals") ??
    schemas.find((entry) => /deal/i.test(entry.name)) ??
    null
  );
}

function pickCompaniesSchema(schemas) {
  return (
    schemas.find((entry) => entry.api_name === "companies") ??
    schemas.find((entry) => /compan|societe|société/i.test(entry.name)) ??
    null
  );
}

const E2E_ANOTHER_DEAL_ID = "e2e00000-0000-4000-8000-000000000010";

async function main() {
  loadEnvLocal();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const email = process.env.PLAYWRIGHT_TEST_EMAIL;

  if (!url || !key) {
    console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    process.exit(1);
  }
  if (!email) {
    console.error("Missing PLAYWRIGHT_TEST_EMAIL");
    process.exit(1);
  }

  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: usersData, error: usersError } = await supabase.auth.admin.listUsers();
  if (usersError) {
    console.error("Could not list users:", usersError.message);
    process.exit(1);
  }

  const user = usersData.users.find((entry) => entry.email?.toLowerCase() === email.toLowerCase());
  if (!user) {
    console.error(`No auth user found for ${email}`);
    process.exit(1);
  }

  const { data: membership, error: membershipError } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (membershipError || !membership?.organization_id) {
    console.error("Could not resolve organization membership for test user");
    process.exit(1);
  }

  const organizationId = membership.organization_id;

  const { data: schemas, error: schemasError } = await supabase
    .from("custom_object_schemas")
    .select("id, name, api_name")
    .eq("org_id", organizationId)
    .order("created_at", { ascending: true });

  if (schemasError) {
    console.error("Could not load schemas:", schemasError.message);
    process.exit(1);
  }

  if (!schemas?.length) {
    const { data: insertedSchema, error: insertSchemaError } = await supabase
      .from("custom_object_schemas")
      .insert({
        org_id: organizationId,
        name: "Contacts",
        api_name: "contact",
        schema_definition: [
          { name: "name", type: "text", required: true },
          { name: "email", type: "text", required: false },
        ],
        created_by: user.id,
      })
      .select("id, name, api_name")
      .single();

    if (insertSchemaError || !insertedSchema) {
      console.error("Could not bootstrap Contacts schema:", insertSchemaError?.message);
      process.exit(1);
    }
    schemas = [insertedSchema];
    console.log("✓ Bootstrapped Contacts schema for E2E");
  }

  const schema = pickE2ESchema(schemas);
  console.log(`✓ Using E2E schema: ${schema.name} (${schema.id})`);

  const { data: records, error: recordsError } = await supabase
    .from("custom_records")
    .select("id, name")
    .eq("org_id", organizationId)
    .eq("schema_id", schema.id)
    .order("created_at", { ascending: true })
    .limit(1);

  if (recordsError) {
    console.error("Could not load records:", recordsError.message);
    process.exit(1);
  }

  if (!records?.length) {
    const { data: insertedRecord, error: insertRecordError } = await supabase
      .from("custom_records")
      .insert({
        org_id: organizationId,
        schema_id: schema.id,
        name: "E2E Sample Contact",
        custom_data: { email: "e2e@example.com" },
        created_by: user.id,
      })
      .select("id, name")
      .single();

    if (insertRecordError || !insertedRecord) {
      console.error("Could not bootstrap sample record:", insertRecordError?.message);
      process.exit(1);
    }
    records = [insertedRecord];
    console.log("✓ Bootstrapped E2E sample record");
  }

  const record = records[0];
  const bindings = { schemaId: schema.id, recordId: record.id };

  const emailContactName = "E2E Email Tony Hawk";
  const { data: emailContact, error: emailContactError } = await supabase
    .from("custom_records")
    .upsert(
      {
        id: E2E_EMAIL_CONTACT_ID,
        org_id: organizationId,
        schema_id: schema.id,
        name: emailContactName,
        custom_data: { email: "e2e-tony@example.com" },
        created_by: user.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    )
    .select("id, name")
    .single();

  if (emailContactError || !emailContact) {
    console.error("Could not upsert email compose contact:", emailContactError?.message);
    process.exit(1);
  }
  console.log(`✓ Email compose contact (${emailContact.id})`);

  const dealsSchema = pickDealsSchema(schemas);
  let anotherDeal = null;
  if (dealsSchema) {
    let companyId = null;
    let companyName = "E2E Sample Company";
    const companiesSchema = pickCompaniesSchema(schemas);
    if (companiesSchema) {
      const { data: existingCompanies } = await supabase
        .from("custom_records")
        .select("id, name")
        .eq("org_id", organizationId)
        .eq("schema_id", companiesSchema.id)
        .order("created_at", { ascending: true })
        .limit(1);
      if (existingCompanies?.length) {
        companyId = existingCompanies[0].id;
        companyName = existingCompanies[0].name;
      } else {
        const { data: insertedCompany, error: companyError } = await supabase
          .from("custom_records")
          .insert({
            org_id: organizationId,
            schema_id: companiesSchema.id,
            name: companyName,
            custom_data: {},
            created_by: user.id,
          })
          .select("id, name")
          .single();
        if (companyError || !insertedCompany) {
          console.error("Could not bootstrap E2E company for deal:", companyError?.message);
          process.exit(1);
        }
        companyId = insertedCompany.id;
        companyName = insertedCompany.name;
      }
    }

    const dealRow = {
      id: E2E_ANOTHER_DEAL_ID,
      org_id: organizationId,
      schema_id: dealsSchema.id,
      name: "E2E NL another deal",
      custom_data: {
        amount: "1000",
        ...(companyId
          ? { company: companyId, company__display: companyName }
          : {}),
      },
      created_by: user.id,
      updated_at: new Date().toISOString(),
    };
    const { data: upsertedDeal, error: dealError } = await supabase
      .from("custom_records")
      .upsert(dealRow, { onConflict: "id" })
      .select("id, name")
      .single();
    if (dealError || !upsertedDeal) {
      console.error("Could not upsert E2E another deal:", dealError?.message);
      process.exit(1);
    }
    anotherDeal = upsertedDeal;
    console.log(`✓ E2E another deal (${anotherDeal.id})`);
  } else {
    console.warn("⚠ No Deals schema found — skipping another deal fixture");
  }

  const views = [
    {
      id: FIXTURE_VIEW_IDS.sidebarScroll,
      title: "E2E Sidebar Scroll",
      prompt: "E2E fixture for sidebar scroll and viewport anchoring",
      html: fillTemplate(loadHtmlTemplate("sidebar-scroll"), bindings),
    },
    {
      id: FIXTURE_VIEW_IDS.frenchLabels,
      title: "E2E French Labels",
      prompt: "Vue E2E avec libellés en français",
      html: fillTemplate(loadHtmlTemplate("french-labels"), bindings),
    },
    {
      id: FIXTURE_VIEW_IDS.recordList,
      title: "E2E Record List",
      prompt: "E2E fixture for record list binding",
      html: fillTemplate(loadHtmlTemplate("record-list"), bindings),
    },
    {
      id: FIXTURE_VIEW_IDS.frenchChat,
      title: "E2E French Chat Prompts",
      prompt: "Vue vide pour tests de modification en langage naturel (français)",
      html: fillTemplate(loadHtmlTemplate("french-chat-blank"), bindings),
    },
    {
      id: FIXTURE_VIEW_IDS.emailCompose,
      title: "E2E Email Compose",
      prompt: "Fixture with data-compose-email button",
      html: fillTemplate(loadHtmlTemplate("email-compose-button"), {
        schemaId: schema.id,
        recordId: emailContact.id,
      }),
    },
  ];

  for (const view of views) {
    const row = {
      id: view.id,
      organization_id: organizationId,
      owner_user_id: user.id,
      title: view.title,
      description: "Playwright E2E fixture",
      prompt: view.prompt,
      html: view.html,
      html_version: 1,
      preview_storage_path: null,
      context: {
        schemaIds: [schema.id],
        schemaNames: [schema.name],
      },
      updated_at: new Date().toISOString(),
    };

    const { error } = await supabase.from("live_views").upsert(row, { onConflict: "id" });
    if (error) {
      console.error(`Failed to upsert ${view.title}:`, error.message);
      process.exit(1);
    }
    console.log(`✓ ${view.title} (${view.id})`);
  }

  const fixturesPath = resolve(process.cwd(), "e2e/.fixtures.json");
  mkdirSync(resolve(process.cwd(), "e2e"), { recursive: true });
  writeFileSync(
    fixturesPath,
    `${JSON.stringify(
      {
        sidebarScrollViewId: FIXTURE_VIEW_IDS.sidebarScroll,
        frenchLabelsViewId: FIXTURE_VIEW_IDS.frenchLabels,
        recordListViewId: FIXTURE_VIEW_IDS.recordList,
        frenchChatViewId: FIXTURE_VIEW_IDS.frenchChat,
        emailComposeViewId: FIXTURE_VIEW_IDS.emailCompose,
        emailContactRecordId: emailContact.id,
        emailContactName: emailContact.name,
        emailContactSchemaId: schema.id,
        schemaId: schema.id,
        recordId: record.id,
        recordName: record.name,
        ...(dealsSchema && anotherDeal
          ? {
              dealsSchemaId: dealsSchema.id,
              anotherDealRecordId: anotherDeal.id,
              anotherDealRecordName: anotherDeal.name,
            }
          : {}),
      },
      null,
      2,
    )}\n`,
    "utf8",
  );

  console.log(`\nWrote ${fixturesPath}`);
}

main();
