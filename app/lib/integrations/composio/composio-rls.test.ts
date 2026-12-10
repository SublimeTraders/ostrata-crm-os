import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const migrationsDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../supabase/migrations",
);

let db: PGlite;

async function asRole(
  role: "anon" | "authenticated",
  userId: string | null,
  sql: string,
) {
  await db.exec("RESET ROLE");
  await db.query(`SELECT set_config('ostrata.uid', $1, false)`, [userId ?? ""]);
  await db.exec(`SET ROLE ${role}`);
  try {
    return await db.query(sql);
  } finally {
    await db.exec("RESET ROLE");
  }
}

async function expectRefused(
  role: "anon" | "authenticated",
  userId: string | null,
  sql: string,
) {
  await expect(asRole(role, userId, sql)).rejects.toThrow(/permission denied/i);
}

describe("Composio connection table privileges", () => {
  beforeAll(async () => {
    db = new PGlite();
    await db.exec(`
      CREATE SCHEMA IF NOT EXISTS auth;
      CREATE TABLE auth.users (id uuid PRIMARY KEY);
      CREATE TABLE public.organizations (id uuid PRIMARY KEY);
      CREATE TABLE public.organization_members (
        organization_id uuid NOT NULL,
        user_id uuid NOT NULL,
        role text NOT NULL
      );
      CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
      LANGUAGE sql STABLE AS $$
        SELECT NULLIF(current_setting('ostrata.uid', true), '')::uuid;
      $$;
      CREATE OR REPLACE FUNCTION public.current_user_org_id() RETURNS uuid
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT organization_id FROM public.organization_members
        WHERE user_id = auth.uid()
        LIMIT 1;
      $$;
      CREATE OR REPLACE FUNCTION public.is_workspace_admin(p_org_id uuid) RETURNS boolean
      LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
        SELECT EXISTS (
          SELECT 1 FROM public.organization_members om
          WHERE om.user_id = auth.uid()
            AND om.organization_id = p_org_id
            AND om.role IN ('owner', 'admin')
        );
      $$;
      CREATE ROLE anon NOLOGIN;
      CREATE ROLE authenticated NOLOGIN;
      CREATE ROLE service_role NOLOGIN;
      GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
      ALTER DEFAULT PRIVILEGES IN SCHEMA public
        GRANT ALL ON TABLES TO anon, authenticated, service_role;
    `);
    await db.exec(
      readFileSync(
        path.join(migrationsDir, "20261014180000_composio_google_outlook_connections.sql"),
        "utf8",
      ),
    );
    await db.exec(
      readFileSync(
        path.join(migrationsDir, "20261016100000_composio_oauth_binding.sql"),
        "utf8",
      ),
    );
    await db.exec(`
      INSERT INTO auth.users (id) VALUES ('${USER_A}'), ('${USER_B}');
      INSERT INTO public.organizations (id) VALUES ('${ORG_A}'), ('${ORG_B}');
      INSERT INTO public.organization_members (organization_id, user_id, role) VALUES
        ('${ORG_A}', '${USER_A}', 'owner'),
        ('${ORG_B}', '${USER_B}', 'member');
      INSERT INTO public.workspace_composio_drive_connections (
        organization_id, composio_connected_account_id, composio_user_id, account_email
      ) VALUES
        ('${ORG_A}', 'ca_org_a', 'cu_a', 'a@example.com'),
        ('${ORG_B}', 'ca_org_b', 'cu_b', 'b@example.com');
      INSERT INTO public.user_composio_connections (
        organization_id, user_id, toolkit, composio_connected_account_id, composio_user_id, account_email
      ) VALUES (
        '${ORG_A}', '${USER_A}', 'gmail', 'ca_user_a', '${USER_A}', 'a@example.com'
      );
      INSERT INTO public.organization_google_provider_settings (organization_id, provider)
      VALUES ('${ORG_A}', 'composio');
      INSERT INTO public.composio_oauth_requests (
        nonce, organization_id, user_id, toolkit, connection_request_id, expires_at
      ) VALUES (
        'nonce-a', '${ORG_A}', '${USER_A}', 'gmail', 'req-a', now() + interval '10 minutes'
      );
    `);
  });

  const tables = [
    "public.organization_google_provider_settings",
    "public.user_composio_connections",
    "public.workspace_composio_drive_connections",
    "public.composio_oauth_requests",
  ];

  it("refuses anon reads and writes", async () => {
    for (const table of tables) {
      await expectRefused("anon", null, `SELECT * FROM ${table}`);
      await expectRefused(
        "anon",
        null,
        `INSERT INTO ${table} DEFAULT VALUES`,
      );
    }
  });

  it("refuses authenticated writes on the connection tables", async () => {
    await expectRefused(
      "authenticated",
      USER_B,
      `INSERT INTO public.user_composio_connections (
        organization_id, user_id, toolkit, composio_connected_account_id, composio_user_id
      ) VALUES ('${ORG_B}', '${USER_B}', 'gmail', 'ca_new', '${USER_B}')`,
    );
    await expectRefused(
      "authenticated",
      USER_B,
      `UPDATE public.user_composio_connections SET account_email = 'stolen@example.com'`,
    );
    await expectRefused(
      "authenticated",
      USER_B,
      `DELETE FROM public.user_composio_connections`,
    );
    await expectRefused(
      "authenticated",
      USER_B,
      `INSERT INTO public.workspace_composio_drive_connections (
        organization_id, composio_connected_account_id, composio_user_id
      ) VALUES ('${ORG_B}', 'ca_new_drive', 'cu')`,
    );
    await expectRefused(
      "authenticated",
      USER_B,
      `UPDATE public.workspace_composio_drive_connections SET account_email = 'stolen@example.com'`,
    );
    await expectRefused(
      "authenticated",
      USER_B,
      `DELETE FROM public.workspace_composio_drive_connections`,
    );
  });

  it("hides another organization's rows from an authenticated member", async () => {
    const drives = await asRole(
      "authenticated",
      USER_B,
      "SELECT organization_id::text AS organization_id FROM public.workspace_composio_drive_connections",
    );
    expect(drives.rows.map((row) => row.organization_id)).toEqual([ORG_B]);

    const personal = await asRole(
      "authenticated",
      USER_B,
      "SELECT organization_id::text AS organization_id FROM public.user_composio_connections",
    );
    expect(personal.rows).toEqual([]);

    await expectRefused(
      "authenticated",
      USER_B,
      "SELECT * FROM public.composio_oauth_requests",
    );
  });
});
