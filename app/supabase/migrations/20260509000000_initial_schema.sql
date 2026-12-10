


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "public"."can_access_live_view"("p_view_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.live_views v
    WHERE v.id = p_view_id
      AND public.is_workspace_member(v.organization_id)
      AND (
        v.owner_user_id = auth.uid()
        OR EXISTS (
          SELECT 1
          FROM public.live_view_shares s
          WHERE s.view_id = v.id
            AND s.user_id = auth.uid()
        )
      )
  );
$$;


ALTER FUNCTION "public"."can_access_live_view"("p_view_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."can_access_pilot_thread"("p_thread_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pilot_threads t
    WHERE t.id = p_thread_id
      AND public.is_workspace_member(t.organization_id)
      AND (
        t.owner_user_id = auth.uid()
        OR EXISTS (
          SELECT 1
          FROM public.pilot_thread_shares s
          WHERE s.thread_id = t.id
            AND s.user_id = auth.uid()
        )
      )
  );
$$;


ALTER FUNCTION "public"."can_access_pilot_thread"("p_thread_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."can_access_record_attachment"("p_attachment_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.record_attachments a
    WHERE a.id = p_attachment_id
      AND public.is_workspace_member(a.organization_id)
  );
$$;


ALTER FUNCTION "public"."can_access_record_attachment"("p_attachment_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."can_insert_record_attachment"("p_org_id" "uuid", "p_schema_id" "uuid", "p_record_id" "uuid", "p_uploaded_by" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT p_uploaded_by = auth.uid()
    AND public.is_workspace_member(p_org_id)
    AND EXISTS (
      SELECT 1
      FROM public.custom_records r
      WHERE r.id = p_record_id
        AND r.org_id = p_org_id
        AND r.schema_id = p_schema_id
    );
$$;


ALTER FUNCTION "public"."can_insert_record_attachment"("p_org_id" "uuid", "p_schema_id" "uuid", "p_record_id" "uuid", "p_uploaded_by" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_organization_with_owner"("org_name" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  new_org_id uuid;
  uid uuid := auth.uid();
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'Not authenticated';
  END IF;
  IF trim(org_name) = '' THEN
    RAISE EXCEPTION 'Name required';
  END IF;
  IF EXISTS (SELECT 1 FROM organization_members WHERE user_id = uid) THEN
    RAISE EXCEPTION 'Already in an organization';
  END IF;

  INSERT INTO organizations (name)
  VALUES (trim(org_name))
  RETURNING id INTO new_org_id;

  INSERT INTO organization_members (user_id, organization_id, role)
  VALUES (uid, new_org_id, 'owner');

  RETURN new_org_id;
END;
$$;


ALTER FUNCTION "public"."create_organization_with_owner"("org_name" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."current_user_org_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE
    AS $$                              
    SELECT organization_id FROM organization_members                                                                  
    WHERE user_id = auth.uid()                              
    LIMIT 1;                                                                                                          
  $$;


ALTER FUNCTION "public"."current_user_org_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
BEGIN
  INSERT INTO public.profiles (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_live_view_owner"("p_view_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.live_views v
    WHERE v.id = p_view_id
      AND v.owner_user_id = auth.uid()
  );
$$;


ALTER FUNCTION "public"."is_live_view_owner"("p_view_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_pilot_thread_owner"("p_thread_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.pilot_threads t
    WHERE t.id = p_thread_id
      AND t.owner_user_id = auth.uid()
  );
$$;


ALTER FUNCTION "public"."is_pilot_thread_owner"("p_thread_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_workspace_admin"("p_org_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.user_id = auth.uid()
      AND om.organization_id = p_org_id
      AND om.role IN ('owner', 'admin')
  );
$$;


ALTER FUNCTION "public"."is_workspace_admin"("p_org_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."is_workspace_member"("p_org_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.organization_members om
    WHERE om.user_id = auth.uid()
      AND om.organization_id = p_org_id
  );
$$;


ALTER FUNCTION "public"."is_workspace_member"("p_org_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."member_has_object_permission"("p_org_id" "uuid", "p_schema_id" "uuid", "p_action" "text") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
DECLARE
  v_permissions jsonb;
  v_object jsonb;
  v_record jsonb;
  v_flag boolean;
BEGIN
  IF public.is_workspace_admin(p_org_id) THEN
    RETURN true;
  END IF;

  SELECT pp.permissions
  INTO v_permissions
  FROM public.organization_members om
  JOIN public.permission_profiles pp ON pp.id = om.permission_profile_id
  WHERE om.user_id = auth.uid()
    AND om.organization_id = p_org_id
  LIMIT 1;

  IF v_permissions IS NULL THEN
    RETURN false;
  END IF;

  v_record := COALESCE(v_permissions -> 'record', '{}'::jsonb);
  v_object := v_permissions -> 'objects' -> p_schema_id::text;

  IF p_action = 'view' THEN
    IF v_object ? 'view' THEN
      RETURN COALESCE((v_object ->> 'view')::boolean, false);
    END IF;
    RETURN COALESCE((v_record ->> 'create')::boolean, true)
      OR COALESCE((v_record ->> 'update')::boolean, true)
      OR COALESCE((v_record ->> 'delete')::boolean, true);
  END IF;

  IF v_object ? p_action THEN
    v_flag := (v_object ->> p_action)::boolean;
    RETURN COALESCE(v_flag, false);
  END IF;

  RETURN COALESCE((v_record ->> p_action)::boolean, true);
END;
$$;


ALTER FUNCTION "public"."member_has_object_permission"("p_org_id" "uuid", "p_schema_id" "uuid", "p_action" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."platform_delete_user_auth_blockers"("p_user_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'auth'
    AS $$
DECLARE
  v_email text;
BEGIN
  SELECT lower(trim(email))
  INTO v_email
  FROM auth.users
  WHERE id = p_user_id;

  DELETE FROM public.workspace_member_invites
  WHERE auth_user_id = p_user_id
     OR invited_by = p_user_id
     OR (v_email IS NOT NULL AND email = v_email);

  UPDATE public.custom_object_schemas SET created_by = NULL WHERE created_by = p_user_id;
  UPDATE public.custom_object_schemas SET updated_by = NULL WHERE updated_by = p_user_id;
  UPDATE public.custom_records SET created_by = NULL WHERE created_by = p_user_id;
  UPDATE public.custom_records SET updated_by = NULL WHERE updated_by = p_user_id;
  UPDATE public.organizations SET created_by = NULL WHERE created_by = p_user_id;
END;
$$;


ALTER FUNCTION "public"."platform_delete_user_auth_blockers"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."rls_auto_enable"() RETURNS "event_trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'pg_catalog'
    AS $$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$$;


ALTER FUNCTION "public"."rls_auto_enable"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$                                     
  BEGIN NEW.updated_at = now(); RETURN NEW; END;                                                                      
  $$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."workspace_avatar_org_id"("object_name" "text") RETURNS "uuid"
    LANGUAGE "sql" IMMUTABLE
    AS $$
  SELECT CASE
    WHEN object_name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/'
      THEN split_part(object_name, '/', 1)::uuid
    ELSE NULL
  END;
$$;


ALTER FUNCTION "public"."workspace_avatar_org_id"("object_name" "text") OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."custom_object_schemas" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "org_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "schema_definition" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "api_name" "text",
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid"
);


ALTER TABLE "public"."custom_object_schemas" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."custom_records" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "org_id" "uuid" NOT NULL,
    "schema_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "custom_data" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_by" "uuid",
    "updated_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "updated_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."custom_records" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."live_view_shares" (
    "view_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "shared_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."live_view_shares" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."live_view_threads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "view_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "messages" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."live_view_threads" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."live_views" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "prompt" "text" NOT NULL,
    "html" "text" DEFAULT ''::"text" NOT NULL,
    "html_version" integer DEFAULT 1 NOT NULL,
    "context" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "source_thread_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."live_views" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."object_links" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "org_id" "uuid" NOT NULL,
    "from_record_id" "uuid" NOT NULL,
    "to_record_id" "uuid" NOT NULL,
    "relationship_type" "text" NOT NULL
);


ALTER TABLE "public"."object_links" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."organization_ai_usage_daily" (
    "organization_id" "uuid" NOT NULL,
    "usage_date" "date" NOT NULL,
    "input_tokens" bigint DEFAULT 0 NOT NULL,
    "output_tokens" bigint DEFAULT 0 NOT NULL,
    "model_calls" integer DEFAULT 0 NOT NULL,
    "call_sites" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL
);


ALTER TABLE "public"."organization_ai_usage_daily" OWNER TO "postgres";


COMMENT ON TABLE "public"."organization_ai_usage_daily" IS 'Aggregated Pilot AI token usage per org per UTC day (service role writes).';



CREATE TABLE IF NOT EXISTS "public"."organization_members" (
    "user_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "role" "text" NOT NULL,
    "first_name" "text",
    "last_name" "text",
    "phone" "text",
    "username" "text",
    "permission_profile_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "organization_members_role_check" CHECK (("role" = ANY (ARRAY['owner'::"text", 'admin'::"text", 'member'::"text"])))
);


ALTER TABLE "public"."organization_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."organizations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "ai_model" "text" DEFAULT 'claude-haiku-4-5'::"text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "slack_workspace_id" "text",
    "stripe_customer_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "created_by" "uuid",
    "default_currency_code" "text" DEFAULT 'USD'::"text" NOT NULL,
    "pilot_name" "text" DEFAULT 'Pilot'::"text" NOT NULL,
    "avatar_path" "text",
    "workspace_slug" "text" NOT NULL,
    "schema_version" bigint DEFAULT 1 NOT NULL,
    "ai_daily_token_budget" integer,
    "ai_max_steps" smallint DEFAULT 3 NOT NULL,
    "ai_plan" "text" DEFAULT 'standard'::"text" NOT NULL,
    "live_view_model" "text",
    "live_view_model_mode" "text" DEFAULT 'auto'::"text" NOT NULL,
    CONSTRAINT "organizations_ai_plan_check" CHECK (("ai_plan" = ANY (ARRAY['standard'::"text", 'power'::"text"]))),
    CONSTRAINT "organizations_live_view_model_mode_check" CHECK (("live_view_model_mode" = ANY (ARRAY['auto'::"text", 'fixed'::"text"]))),
    CONSTRAINT "organizations_pilot_name_length" CHECK ((("char_length"("btrim"("pilot_name")) >= 1) AND ("char_length"("pilot_name") <= 80))),
    CONSTRAINT "organizations_workspace_slug_format" CHECK ((("workspace_slug" IS NOT NULL) AND ("char_length"(TRIM(BOTH FROM "workspace_slug")) = 18) AND (TRIM(BOTH FROM "workspace_slug") ~ '^[A-Za-z0-9]+-[a-z0-9]+$'::"text")))
);


ALTER TABLE "public"."organizations" OWNER TO "postgres";


COMMENT ON COLUMN "public"."organizations"."created_by" IS 'User who created the org row; used for RLS bootstrap before membership exists.';



COMMENT ON COLUMN "public"."organizations"."default_currency_code" IS 'ISO 4217 code used as default when creating currency fields and seeding deal amount.';



COMMENT ON COLUMN "public"."organizations"."pilot_name" IS 'Display name for the workspace AI assistant in Operations.';



COMMENT ON COLUMN "public"."organizations"."avatar_path" IS 'Object path in the workspace-avatars storage bucket (shared workspace + Pilot branding).';



COMMENT ON COLUMN "public"."organizations"."workspace_slug" IS 'Unique URL-safe identifier derived from workspace name; used to join a workspace.';



COMMENT ON COLUMN "public"."organizations"."schema_version" IS 'Incremented when workspace object/field schema changes; invalidates Pilot schema prompt cache.';



COMMENT ON COLUMN "public"."organizations"."ai_daily_token_budget" IS 'Max input+output tokens per UTC day for Pilot AI; NULL = unlimited.';



COMMENT ON COLUMN "public"."organizations"."ai_max_steps" IS 'Max tool+model steps per Pilot turn (standard default 3, power often 6).';



COMMENT ON COLUMN "public"."organizations"."ai_plan" IS 'standard | power — controls default step ceiling when ai_max_steps is not overridden.';



CREATE TABLE IF NOT EXISTS "public"."permission_profiles" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid",
    "api_name" "text" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "is_system" boolean DEFAULT false NOT NULL,
    "permissions" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "permission_profiles_api_name_check" CHECK (("api_name" ~ '^[a-z][a-z0-9_]*$'::"text"))
);


ALTER TABLE "public"."permission_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pilot_schema_context_cache" (
    "organization_id" "uuid" NOT NULL,
    "cache_scope" "text" NOT NULL,
    "context_kind" "text" NOT NULL,
    "content" "text" NOT NULL,
    "built_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "pilot_schema_context_cache_context_kind_check" CHECK (("context_kind" = ANY (ARRAY['search'::"text", 'crud'::"text"])))
);


ALTER TABLE "public"."pilot_schema_context_cache" OWNER TO "postgres";


COMMENT ON TABLE "public"."pilot_schema_context_cache" IS 'Cached markdown schema prompts for Pilot (scoped by schema_version + visible object set).';



CREATE TABLE IF NOT EXISTS "public"."pilot_thread_shares" (
    "thread_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "shared_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "opened_at" timestamp with time zone
);


ALTER TABLE "public"."pilot_thread_shares" OWNER TO "postgres";


COMMENT ON COLUMN "public"."pilot_thread_shares"."opened_at" IS 'When the recipient first opened this shared thread; NULL means unopened since share.';



CREATE TABLE IF NOT EXISTS "public"."pilot_threads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "title" "text" DEFAULT 'New thread'::"text" NOT NULL,
    "title_manually_set" boolean DEFAULT false NOT NULL,
    "create_draft" "jsonb",
    "messages" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "message_count" integer GENERATED ALWAYS AS ("jsonb_array_length"(COALESCE("messages", '[]'::"jsonb"))) STORED
);


ALTER TABLE "public"."pilot_threads" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."platform_admins" (
    "user_id" "uuid" NOT NULL
);


ALTER TABLE "public"."platform_admins" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "user_id" "uuid" NOT NULL,
    "last_seen_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    CONSTRAINT "profiles_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'inactive'::"text"])))
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


COMMENT ON TABLE "public"."profiles" IS 'App-level user row: last connection (last_seen_at), keyed by auth.users id.';



COMMENT ON COLUMN "public"."profiles"."status" IS 'Account access: active (default) or inactive (blocked from app).';



CREATE TABLE IF NOT EXISTS "public"."record_attachments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "schema_id" "uuid" NOT NULL,
    "record_id" "uuid" NOT NULL,
    "file_name" "text" NOT NULL,
    "mime_type" "text" NOT NULL,
    "size_bytes" integer NOT NULL,
    "storage_path" "text" NOT NULL,
    "uploaded_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "record_attachments_size_bytes_check" CHECK ((("size_bytes" > 0) AND ("size_bytes" <= 10485760)))
);


ALTER TABLE "public"."record_attachments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_activity" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "organization_id" "uuid",
    "action" "text" NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "user_activity_action_len" CHECK ((("char_length"("action") > 0) AND ("char_length"("action") <= 128)))
);


ALTER TABLE "public"."user_activity" OWNER TO "postgres";


COMMENT ON TABLE "public"."user_activity" IS 'Append-only user actions (sign-in, create org, create record, etc.).';



CREATE TABLE IF NOT EXISTS "public"."user_google_calendar_connections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'disconnected'::"text" NOT NULL,
    "encrypted_refresh_token" "text",
    "token_expires_at" timestamp with time zone,
    "connected_at" timestamp with time zone,
    "scopes" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "google_account_email" "text",
    "last_api_at" timestamp with time zone,
    "last_error" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "user_google_calendar_connections_status_check" CHECK (("status" = ANY (ARRAY['connected'::"text", 'disconnected'::"text", 'error'::"text"])))
);


ALTER TABLE "public"."user_google_calendar_connections" OWNER TO "postgres";


COMMENT ON TABLE "public"."user_google_calendar_connections" IS 'Per-user Google Calendar for Pilot. Tokens only via service role.';



CREATE TABLE IF NOT EXISTS "public"."workspace_api_keys" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "permission_profile_id" "uuid" NOT NULL,
    "key_prefix" "text" NOT NULL,
    "key_hash" "text" NOT NULL,
    "created_by" "uuid",
    "last_used_at" timestamp with time zone,
    "revoked_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "workspace_api_keys_key_prefix_check" CHECK (("char_length"("key_prefix") >= 8)),
    CONSTRAINT "workspace_api_keys_name_check" CHECK ((("char_length"(TRIM(BOTH FROM "name")) >= 1) AND ("char_length"("name") <= 120)))
);


ALTER TABLE "public"."workspace_api_keys" OWNER TO "postgres";


COMMENT ON TABLE "public"."workspace_api_keys" IS 'Integration API keys for external REST clients. Secrets stored as SHA-256 hash only.';



CREATE TABLE IF NOT EXISTS "public"."workspace_google_connections" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'disconnected'::"text" NOT NULL,
    "encrypted_refresh_token" "text",
    "token_expires_at" timestamp with time zone,
    "connected_by" "uuid",
    "connected_at" timestamp with time zone,
    "scopes" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "google_account_email" "text",
    "drive_config" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "last_api_at" timestamp with time zone,
    "last_error" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "workspace_google_connections_status_check" CHECK (("status" = ANY (ARRAY['connected'::"text", 'disconnected'::"text", 'error'::"text"])))
);


ALTER TABLE "public"."workspace_google_connections" OWNER TO "postgres";


COMMENT ON TABLE "public"."workspace_google_connections" IS 'Admin-connected Google Drive for workspace Pilot context. Tokens only via service role.';



CREATE TABLE IF NOT EXISTS "public"."workspace_join_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "message" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "permission_profile_id" "uuid",
    "reviewed_by" "uuid",
    "reviewed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "workspace_join_requests_message_length" CHECK ((("message" IS NULL) OR ("char_length"(TRIM(BOTH FROM "message")) <= 500))),
    CONSTRAINT "workspace_join_requests_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'rejected'::"text"])))
);


ALTER TABLE "public"."workspace_join_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."workspace_member_invites" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "organization_id" "uuid" NOT NULL,
    "email" "text" NOT NULL,
    "permission_profile_id" "uuid" NOT NULL,
    "invited_by" "uuid" NOT NULL,
    "token" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "accepted_at" timestamp with time zone,
    "auth_user_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "workspace_member_invites_email_normalized" CHECK (("email" = "lower"(TRIM(BOTH FROM "email")))),
    CONSTRAINT "workspace_member_invites_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'revoked'::"text", 'expired'::"text"])))
);


ALTER TABLE "public"."workspace_member_invites" OWNER TO "postgres";


ALTER TABLE ONLY "public"."custom_object_schemas"
    ADD CONSTRAINT "custom_object_schemas_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."custom_records"
    ADD CONSTRAINT "custom_records_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."live_view_shares"
    ADD CONSTRAINT "live_view_shares_pkey" PRIMARY KEY ("view_id", "user_id");



ALTER TABLE ONLY "public"."live_view_threads"
    ADD CONSTRAINT "live_view_threads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."live_view_threads"
    ADD CONSTRAINT "live_view_threads_view_id_key" UNIQUE ("view_id");



ALTER TABLE ONLY "public"."live_views"
    ADD CONSTRAINT "live_views_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."object_links"
    ADD CONSTRAINT "object_links_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."organization_ai_usage_daily"
    ADD CONSTRAINT "organization_ai_usage_daily_pkey" PRIMARY KEY ("organization_id", "usage_date");



ALTER TABLE ONLY "public"."organization_members"
    ADD CONSTRAINT "organization_members_pkey" PRIMARY KEY ("user_id", "organization_id");



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."permission_profiles"
    ADD CONSTRAINT "permission_profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pilot_schema_context_cache"
    ADD CONSTRAINT "pilot_schema_context_cache_pkey" PRIMARY KEY ("organization_id", "cache_scope", "context_kind");



ALTER TABLE ONLY "public"."pilot_thread_shares"
    ADD CONSTRAINT "pilot_thread_shares_pkey" PRIMARY KEY ("thread_id", "user_id");



ALTER TABLE ONLY "public"."pilot_threads"
    ADD CONSTRAINT "pilot_threads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."record_attachments"
    ADD CONSTRAINT "record_attachments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_activity"
    ADD CONSTRAINT "user_activity_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_google_calendar_connections"
    ADD CONSTRAINT "user_google_calendar_connections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_google_calendar_connections"
    ADD CONSTRAINT "user_google_calendar_connections_user_id_organization_id_key" UNIQUE ("user_id", "organization_id");



ALTER TABLE ONLY "public"."workspace_api_keys"
    ADD CONSTRAINT "workspace_api_keys_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspace_google_connections"
    ADD CONSTRAINT "workspace_google_connections_organization_id_key" UNIQUE ("organization_id");



ALTER TABLE ONLY "public"."workspace_google_connections"
    ADD CONSTRAINT "workspace_google_connections_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspace_join_requests"
    ADD CONSTRAINT "workspace_join_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."workspace_member_invites"
    ADD CONSTRAINT "workspace_member_invites_pkey" PRIMARY KEY ("id");



CREATE UNIQUE INDEX "custom_object_schemas_org_id_api_name_unique" ON "public"."custom_object_schemas" USING "btree" ("org_id", "api_name");



CREATE UNIQUE INDEX "custom_object_schemas_org_id_name_unique" ON "public"."custom_object_schemas" USING "btree" ("org_id", "name");



CREATE INDEX "live_view_shares_user_idx" ON "public"."live_view_shares" USING "btree" ("user_id", "shared_at" DESC);



CREATE INDEX "live_view_threads_view_idx" ON "public"."live_view_threads" USING "btree" ("view_id");



CREATE INDEX "live_views_org_owner_updated_idx" ON "public"."live_views" USING "btree" ("organization_id", "owner_user_id", "updated_at" DESC);



CREATE INDEX "live_views_org_updated_idx" ON "public"."live_views" USING "btree" ("organization_id", "updated_at" DESC);



CREATE INDEX "object_links_org_to_record_relationship_idx" ON "public"."object_links" USING "btree" ("org_id", "to_record_id", "relationship_type");



CREATE INDEX "organization_ai_usage_daily_date_idx" ON "public"."organization_ai_usage_daily" USING "btree" ("usage_date" DESC);



CREATE UNIQUE INDEX "organization_members_username_unique" ON "public"."organization_members" USING "btree" ("username") WHERE ("username" IS NOT NULL);



CREATE UNIQUE INDEX "organizations_workspace_slug_unique" ON "public"."organizations" USING "btree" ("lower"(TRIM(BOTH FROM "workspace_slug")));



CREATE UNIQUE INDEX "permission_profiles_org_api_name_unique" ON "public"."permission_profiles" USING "btree" ("organization_id", "api_name") WHERE ("organization_id" IS NOT NULL);



CREATE UNIQUE INDEX "permission_profiles_system_api_name_unique" ON "public"."permission_profiles" USING "btree" ("api_name") WHERE ("organization_id" IS NULL);



CREATE INDEX "pilot_thread_shares_unopened_idx" ON "public"."pilot_thread_shares" USING "btree" ("user_id") WHERE ("opened_at" IS NULL);



CREATE INDEX "pilot_thread_shares_user_idx" ON "public"."pilot_thread_shares" USING "btree" ("user_id", "shared_at" DESC);



CREATE INDEX "pilot_threads_org_owner_updated_idx" ON "public"."pilot_threads" USING "btree" ("organization_id", "owner_user_id", "updated_at" DESC);



CREATE INDEX "pilot_threads_org_updated_idx" ON "public"."pilot_threads" USING "btree" ("organization_id", "updated_at" DESC);



CREATE INDEX "record_attachments_org_record_idx" ON "public"."record_attachments" USING "btree" ("organization_id", "record_id", "created_at" DESC);



CREATE INDEX "record_attachments_org_schema_idx" ON "public"."record_attachments" USING "btree" ("organization_id", "schema_id", "created_at" DESC);



CREATE UNIQUE INDEX "record_attachments_storage_path_idx" ON "public"."record_attachments" USING "btree" ("storage_path");



CREATE INDEX "user_activity_user_created_idx" ON "public"."user_activity" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "user_google_calendar_connections_org_user_idx" ON "public"."user_google_calendar_connections" USING "btree" ("organization_id", "user_id");



CREATE UNIQUE INDEX "workspace_api_keys_key_hash_unique" ON "public"."workspace_api_keys" USING "btree" ("key_hash");



CREATE INDEX "workspace_api_keys_org_id_idx" ON "public"."workspace_api_keys" USING "btree" ("organization_id");



CREATE INDEX "workspace_api_keys_prefix_active_idx" ON "public"."workspace_api_keys" USING "btree" ("key_prefix") WHERE ("revoked_at" IS NULL);



CREATE INDEX "workspace_google_connections_org_id_idx" ON "public"."workspace_google_connections" USING "btree" ("organization_id");



CREATE UNIQUE INDEX "workspace_join_requests_one_pending_per_user" ON "public"."workspace_join_requests" USING "btree" ("user_id") WHERE ("status" = 'pending'::"text");



CREATE INDEX "workspace_join_requests_org_pending_idx" ON "public"."workspace_join_requests" USING "btree" ("organization_id") WHERE ("status" = 'pending'::"text");



CREATE INDEX "workspace_join_requests_user_created_idx" ON "public"."workspace_join_requests" USING "btree" ("user_id", "created_at" DESC);



CREATE INDEX "workspace_member_invites_org_id_idx" ON "public"."workspace_member_invites" USING "btree" ("organization_id");



CREATE UNIQUE INDEX "workspace_member_invites_pending_org_email_unique" ON "public"."workspace_member_invites" USING "btree" ("organization_id", "email") WHERE ("status" = 'pending'::"text");



CREATE UNIQUE INDEX "workspace_member_invites_token_unique" ON "public"."workspace_member_invites" USING "btree" ("token");



CREATE OR REPLACE TRIGGER "trg_updated_at" BEFORE UPDATE ON "public"."custom_records" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



ALTER TABLE ONLY "public"."custom_object_schemas"
    ADD CONSTRAINT "custom_object_schemas_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."custom_object_schemas"
    ADD CONSTRAINT "custom_object_schemas_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id");



ALTER TABLE ONLY "public"."custom_object_schemas"
    ADD CONSTRAINT "custom_object_schemas_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."custom_records"
    ADD CONSTRAINT "custom_records_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."custom_records"
    ADD CONSTRAINT "custom_records_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id");



ALTER TABLE ONLY "public"."custom_records"
    ADD CONSTRAINT "custom_records_schema_id_fkey" FOREIGN KEY ("schema_id") REFERENCES "public"."custom_object_schemas"("id");



ALTER TABLE ONLY "public"."custom_records"
    ADD CONSTRAINT "custom_records_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."live_view_shares"
    ADD CONSTRAINT "live_view_shares_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_view_shares"
    ADD CONSTRAINT "live_view_shares_view_id_fkey" FOREIGN KEY ("view_id") REFERENCES "public"."live_views"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_view_threads"
    ADD CONSTRAINT "live_view_threads_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_view_threads"
    ADD CONSTRAINT "live_view_threads_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_view_threads"
    ADD CONSTRAINT "live_view_threads_view_id_fkey" FOREIGN KEY ("view_id") REFERENCES "public"."live_views"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_views"
    ADD CONSTRAINT "live_views_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_views"
    ADD CONSTRAINT "live_views_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_views"
    ADD CONSTRAINT "live_views_source_thread_id_fkey" FOREIGN KEY ("source_thread_id") REFERENCES "public"."pilot_threads"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."object_links"
    ADD CONSTRAINT "object_links_from_record_id_fkey" FOREIGN KEY ("from_record_id") REFERENCES "public"."custom_records"("id");



ALTER TABLE ONLY "public"."object_links"
    ADD CONSTRAINT "object_links_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id");



ALTER TABLE ONLY "public"."object_links"
    ADD CONSTRAINT "object_links_to_record_id_fkey" FOREIGN KEY ("to_record_id") REFERENCES "public"."custom_records"("id");



ALTER TABLE ONLY "public"."organization_ai_usage_daily"
    ADD CONSTRAINT "organization_ai_usage_daily_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."organization_members"
    ADD CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id");



ALTER TABLE ONLY "public"."organization_members"
    ADD CONSTRAINT "organization_members_permission_profile_id_fkey" FOREIGN KEY ("permission_profile_id") REFERENCES "public"."permission_profiles"("id");



ALTER TABLE ONLY "public"."organization_members"
    ADD CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."organizations"
    ADD CONSTRAINT "organizations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."permission_profiles"
    ADD CONSTRAINT "permission_profiles_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilot_schema_context_cache"
    ADD CONSTRAINT "pilot_schema_context_cache_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilot_thread_shares"
    ADD CONSTRAINT "pilot_thread_shares_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "public"."pilot_threads"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilot_thread_shares"
    ADD CONSTRAINT "pilot_thread_shares_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilot_threads"
    ADD CONSTRAINT "pilot_threads_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pilot_threads"
    ADD CONSTRAINT "pilot_threads_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."platform_admins"
    ADD CONSTRAINT "platform_admins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."record_attachments"
    ADD CONSTRAINT "record_attachments_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."record_attachments"
    ADD CONSTRAINT "record_attachments_record_id_fkey" FOREIGN KEY ("record_id") REFERENCES "public"."custom_records"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."record_attachments"
    ADD CONSTRAINT "record_attachments_schema_id_fkey" FOREIGN KEY ("schema_id") REFERENCES "public"."custom_object_schemas"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."record_attachments"
    ADD CONSTRAINT "record_attachments_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_activity"
    ADD CONSTRAINT "user_activity_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."user_activity"
    ADD CONSTRAINT "user_activity_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_google_calendar_connections"
    ADD CONSTRAINT "user_google_calendar_connections_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_google_calendar_connections"
    ADD CONSTRAINT "user_google_calendar_connections_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_api_keys"
    ADD CONSTRAINT "workspace_api_keys_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."workspace_api_keys"
    ADD CONSTRAINT "workspace_api_keys_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_api_keys"
    ADD CONSTRAINT "workspace_api_keys_permission_profile_id_fkey" FOREIGN KEY ("permission_profile_id") REFERENCES "public"."permission_profiles"("id");



ALTER TABLE ONLY "public"."workspace_google_connections"
    ADD CONSTRAINT "workspace_google_connections_connected_by_fkey" FOREIGN KEY ("connected_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."workspace_google_connections"
    ADD CONSTRAINT "workspace_google_connections_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_join_requests"
    ADD CONSTRAINT "workspace_join_requests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_join_requests"
    ADD CONSTRAINT "workspace_join_requests_permission_profile_id_fkey" FOREIGN KEY ("permission_profile_id") REFERENCES "public"."permission_profiles"("id");



ALTER TABLE ONLY "public"."workspace_join_requests"
    ADD CONSTRAINT "workspace_join_requests_reviewed_by_fkey" FOREIGN KEY ("reviewed_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."workspace_join_requests"
    ADD CONSTRAINT "workspace_join_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_member_invites"
    ADD CONSTRAINT "workspace_member_invites_auth_user_id_fkey" FOREIGN KEY ("auth_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."workspace_member_invites"
    ADD CONSTRAINT "workspace_member_invites_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."workspace_member_invites"
    ADD CONSTRAINT "workspace_member_invites_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."workspace_member_invites"
    ADD CONSTRAINT "workspace_member_invites_permission_profile_id_fkey" FOREIGN KEY ("permission_profile_id") REFERENCES "public"."permission_profiles"("id");



ALTER TABLE "public"."custom_object_schemas" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."custom_records" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "custom_records_delete" ON "public"."custom_records" FOR DELETE TO "authenticated" USING ((("org_id" = "public"."current_user_org_id"()) AND "public"."member_has_object_permission"("org_id", "schema_id", 'delete'::"text")));



CREATE POLICY "custom_records_insert" ON "public"."custom_records" FOR INSERT TO "authenticated" WITH CHECK ((("org_id" = "public"."current_user_org_id"()) AND "public"."member_has_object_permission"("org_id", "schema_id", 'create'::"text")));



CREATE POLICY "custom_records_select" ON "public"."custom_records" FOR SELECT TO "authenticated" USING ((("org_id" = "public"."current_user_org_id"()) AND "public"."member_has_object_permission"("org_id", "schema_id", 'view'::"text")));



CREATE POLICY "custom_records_update" ON "public"."custom_records" FOR UPDATE TO "authenticated" USING ((("org_id" = "public"."current_user_org_id"()) AND "public"."member_has_object_permission"("org_id", "schema_id", 'update'::"text"))) WITH CHECK ((("org_id" = "public"."current_user_org_id"()) AND "public"."member_has_object_permission"("org_id", "schema_id", 'update'::"text")));



ALTER TABLE "public"."live_view_shares" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "live_view_shares_delete" ON "public"."live_view_shares" FOR DELETE TO "authenticated" USING ("public"."is_live_view_owner"("view_id"));



CREATE POLICY "live_view_shares_insert" ON "public"."live_view_shares" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_live_view_owner"("view_id"));



CREATE POLICY "live_view_shares_select" ON "public"."live_view_shares" FOR SELECT TO "authenticated" USING ("public"."can_access_live_view"("view_id"));



ALTER TABLE "public"."live_view_threads" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "live_view_threads_insert" ON "public"."live_view_threads" FOR INSERT TO "authenticated" WITH CHECK ((("organization_id" = "public"."current_user_org_id"()) AND ("owner_user_id" = "auth"."uid"()) AND "public"."is_live_view_owner"("view_id")));



CREATE POLICY "live_view_threads_select" ON "public"."live_view_threads" FOR SELECT TO "authenticated" USING ("public"."can_access_live_view"("view_id"));



CREATE POLICY "live_view_threads_update" ON "public"."live_view_threads" FOR UPDATE TO "authenticated" USING ("public"."is_live_view_owner"("view_id")) WITH CHECK ("public"."is_live_view_owner"("view_id"));



ALTER TABLE "public"."live_views" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "live_views_delete" ON "public"."live_views" FOR DELETE TO "authenticated" USING ("public"."is_live_view_owner"("id"));



CREATE POLICY "live_views_insert" ON "public"."live_views" FOR INSERT TO "authenticated" WITH CHECK ((("organization_id" = "public"."current_user_org_id"()) AND ("owner_user_id" = "auth"."uid"())));



CREATE POLICY "live_views_select" ON "public"."live_views" FOR SELECT TO "authenticated" USING ("public"."can_access_live_view"("id"));



CREATE POLICY "live_views_update" ON "public"."live_views" FOR UPDATE TO "authenticated" USING ("public"."is_live_view_owner"("id")) WITH CHECK ("public"."is_live_view_owner"("id"));



CREATE POLICY "members_read_own_org" ON "public"."organizations" FOR SELECT USING (("id" = "public"."current_user_org_id"()));



ALTER TABLE "public"."object_links" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "org_isolation" ON "public"."custom_object_schemas" USING (("org_id" = "public"."current_user_org_id"()));



CREATE POLICY "org_isolation" ON "public"."object_links" USING (("org_id" = "public"."current_user_org_id"()));



ALTER TABLE "public"."organization_ai_usage_daily" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."organization_members" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "organization_members_admin_insert" ON "public"."organization_members" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_workspace_admin"("organization_id"));



CREATE POLICY "organization_members_admin_select" ON "public"."organization_members" FOR SELECT TO "authenticated" USING ((("user_id" = "auth"."uid"()) OR "public"."is_workspace_admin"("organization_id")));



CREATE POLICY "organization_members_admin_update" ON "public"."organization_members" USING ("public"."is_workspace_admin"("organization_id")) WITH CHECK ("public"."is_workspace_admin"("organization_id"));



CREATE POLICY "organization_members_insert_self" ON "public"."organization_members" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."organizations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "organizations_insert_own" ON "public"."organizations" FOR INSERT TO "authenticated" WITH CHECK (("created_by" = "auth"."uid"()));



CREATE POLICY "organizations_select_created_or_member" ON "public"."organizations" FOR SELECT TO "authenticated" USING ((("created_by" = "auth"."uid"()) OR (EXISTS ( SELECT 1
   FROM "public"."organization_members" "om"
  WHERE (("om"."organization_id" = "organizations"."id") AND ("om"."user_id" = "auth"."uid"()))))));



CREATE POLICY "organizations_update_workspace_admin" ON "public"."organizations" FOR UPDATE TO "authenticated" USING ("public"."is_workspace_admin"("id")) WITH CHECK ("public"."is_workspace_admin"("id"));



ALTER TABLE "public"."permission_profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "permission_profiles_delete" ON "public"."permission_profiles" FOR DELETE TO "authenticated" USING ((("organization_id" IS NOT NULL) AND ("is_system" = false) AND "public"."is_workspace_admin"("organization_id")));



CREATE POLICY "permission_profiles_insert" ON "public"."permission_profiles" FOR INSERT TO "authenticated" WITH CHECK ((("organization_id" IS NOT NULL) AND ("is_system" = false) AND "public"."is_workspace_admin"("organization_id")));



CREATE POLICY "permission_profiles_select" ON "public"."permission_profiles" FOR SELECT TO "authenticated" USING ((("organization_id" IS NULL) OR "public"."is_workspace_admin"("organization_id") OR (EXISTS ( SELECT 1
   FROM "public"."organization_members" "om"
  WHERE (("om"."user_id" = "auth"."uid"()) AND ("om"."organization_id" = "permission_profiles"."organization_id"))))));



CREATE POLICY "permission_profiles_update" ON "public"."permission_profiles" FOR UPDATE TO "authenticated" USING ((("organization_id" IS NOT NULL) AND ("is_system" = false) AND "public"."is_workspace_admin"("organization_id"))) WITH CHECK ((("organization_id" IS NOT NULL) AND ("is_system" = false) AND "public"."is_workspace_admin"("organization_id")));



ALTER TABLE "public"."pilot_schema_context_cache" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pilot_thread_shares" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "pilot_thread_shares_delete" ON "public"."pilot_thread_shares" FOR DELETE TO "authenticated" USING ("public"."is_pilot_thread_owner"("thread_id"));



CREATE POLICY "pilot_thread_shares_insert" ON "public"."pilot_thread_shares" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_pilot_thread_owner"("thread_id"));



CREATE POLICY "pilot_thread_shares_select" ON "public"."pilot_thread_shares" FOR SELECT TO "authenticated" USING ("public"."can_access_pilot_thread"("thread_id"));



CREATE POLICY "pilot_thread_shares_update" ON "public"."pilot_thread_shares" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."pilot_threads" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "pilot_threads_delete" ON "public"."pilot_threads" FOR DELETE TO "authenticated" USING ("public"."is_pilot_thread_owner"("id"));



CREATE POLICY "pilot_threads_insert" ON "public"."pilot_threads" FOR INSERT TO "authenticated" WITH CHECK ((("organization_id" = "public"."current_user_org_id"()) AND ("owner_user_id" = "auth"."uid"())));



CREATE POLICY "pilot_threads_select" ON "public"."pilot_threads" FOR SELECT TO "authenticated" USING ("public"."can_access_pilot_thread"("id"));



CREATE POLICY "pilot_threads_update" ON "public"."pilot_threads" FOR UPDATE TO "authenticated" USING ("public"."can_access_pilot_thread"("id")) WITH CHECK ("public"."can_access_pilot_thread"("id"));



ALTER TABLE "public"."platform_admins" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "platform_admins_select_own" ON "public"."platform_admins" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles_insert_own" ON "public"."profiles" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "profiles_select_own" ON "public"."profiles" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "profiles_update_own" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "read_own_membership" ON "public"."organization_members" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."record_attachments" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "record_attachments_delete" ON "public"."record_attachments" FOR DELETE TO "authenticated" USING ("public"."can_access_record_attachment"("id"));



CREATE POLICY "record_attachments_insert" ON "public"."record_attachments" FOR INSERT TO "authenticated" WITH CHECK ("public"."can_insert_record_attachment"("organization_id", "schema_id", "record_id", "uploaded_by"));



CREATE POLICY "record_attachments_select" ON "public"."record_attachments" FOR SELECT TO "authenticated" USING ("public"."can_access_record_attachment"("id"));



ALTER TABLE "public"."user_activity" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_activity_insert_own" ON "public"."user_activity" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "user_activity_select_own" ON "public"."user_activity" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."user_google_calendar_connections" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."workspace_api_keys" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "workspace_api_keys_admin_insert" ON "public"."workspace_api_keys" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_workspace_admin"("organization_id"));



CREATE POLICY "workspace_api_keys_admin_select" ON "public"."workspace_api_keys" FOR SELECT TO "authenticated" USING ("public"."is_workspace_admin"("organization_id"));



CREATE POLICY "workspace_api_keys_admin_update" ON "public"."workspace_api_keys" FOR UPDATE TO "authenticated" USING ("public"."is_workspace_admin"("organization_id")) WITH CHECK ("public"."is_workspace_admin"("organization_id"));



ALTER TABLE "public"."workspace_google_connections" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."workspace_join_requests" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "workspace_join_requests_admin_select" ON "public"."workspace_join_requests" FOR SELECT TO "authenticated" USING ("public"."is_workspace_admin"("organization_id"));



CREATE POLICY "workspace_join_requests_admin_update" ON "public"."workspace_join_requests" FOR UPDATE TO "authenticated" USING ("public"."is_workspace_admin"("organization_id")) WITH CHECK ("public"."is_workspace_admin"("organization_id"));



CREATE POLICY "workspace_join_requests_requester_select" ON "public"."workspace_join_requests" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."workspace_member_invites" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "workspace_member_invites_admin_insert" ON "public"."workspace_member_invites" FOR INSERT TO "authenticated" WITH CHECK ("public"."is_workspace_admin"("organization_id"));



CREATE POLICY "workspace_member_invites_admin_select" ON "public"."workspace_member_invites" FOR SELECT TO "authenticated" USING ("public"."is_workspace_admin"("organization_id"));



CREATE POLICY "workspace_member_invites_admin_update" ON "public"."workspace_member_invites" FOR UPDATE TO "authenticated" USING ("public"."is_workspace_admin"("organization_id")) WITH CHECK ("public"."is_workspace_admin"("organization_id"));



CREATE POLICY "workspace_member_invites_service_role_delete" ON "public"."workspace_member_invites" FOR DELETE TO "service_role" USING (true);





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";






















































































































































GRANT ALL ON FUNCTION "public"."can_access_live_view"("p_view_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."can_access_live_view"("p_view_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."can_access_live_view"("p_view_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."can_access_pilot_thread"("p_thread_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."can_access_pilot_thread"("p_thread_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."can_access_pilot_thread"("p_thread_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."can_access_record_attachment"("p_attachment_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."can_access_record_attachment"("p_attachment_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."can_access_record_attachment"("p_attachment_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."can_insert_record_attachment"("p_org_id" "uuid", "p_schema_id" "uuid", "p_record_id" "uuid", "p_uploaded_by" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."can_insert_record_attachment"("p_org_id" "uuid", "p_schema_id" "uuid", "p_record_id" "uuid", "p_uploaded_by" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."can_insert_record_attachment"("p_org_id" "uuid", "p_schema_id" "uuid", "p_record_id" "uuid", "p_uploaded_by" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_organization_with_owner"("org_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_organization_with_owner"("org_name" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."create_organization_with_owner"("org_name" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_organization_with_owner"("org_name" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."current_user_org_id"() TO "anon";
GRANT ALL ON FUNCTION "public"."current_user_org_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."current_user_org_id"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."is_live_view_owner"("p_view_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_live_view_owner"("p_view_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_live_view_owner"("p_view_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_pilot_thread_owner"("p_thread_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_pilot_thread_owner"("p_thread_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_pilot_thread_owner"("p_thread_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_workspace_admin"("p_org_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_workspace_admin"("p_org_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_workspace_admin"("p_org_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."is_workspace_member"("p_org_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."is_workspace_member"("p_org_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."is_workspace_member"("p_org_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."member_has_object_permission"("p_org_id" "uuid", "p_schema_id" "uuid", "p_action" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."member_has_object_permission"("p_org_id" "uuid", "p_schema_id" "uuid", "p_action" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."member_has_object_permission"("p_org_id" "uuid", "p_schema_id" "uuid", "p_action" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."platform_delete_user_auth_blockers"("p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."platform_delete_user_auth_blockers"("p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."platform_delete_user_auth_blockers"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."platform_delete_user_auth_blockers"("p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "anon";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."rls_auto_enable"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."workspace_avatar_org_id"("object_name" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."workspace_avatar_org_id"("object_name" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."workspace_avatar_org_id"("object_name" "text") TO "service_role";


















GRANT ALL ON TABLE "public"."custom_object_schemas" TO "anon";
GRANT ALL ON TABLE "public"."custom_object_schemas" TO "authenticated";
GRANT ALL ON TABLE "public"."custom_object_schemas" TO "service_role";



GRANT ALL ON TABLE "public"."custom_records" TO "anon";
GRANT ALL ON TABLE "public"."custom_records" TO "authenticated";
GRANT ALL ON TABLE "public"."custom_records" TO "service_role";



GRANT ALL ON TABLE "public"."live_view_shares" TO "anon";
GRANT ALL ON TABLE "public"."live_view_shares" TO "authenticated";
GRANT ALL ON TABLE "public"."live_view_shares" TO "service_role";



GRANT ALL ON TABLE "public"."live_view_threads" TO "anon";
GRANT ALL ON TABLE "public"."live_view_threads" TO "authenticated";
GRANT ALL ON TABLE "public"."live_view_threads" TO "service_role";



GRANT ALL ON TABLE "public"."live_views" TO "anon";
GRANT ALL ON TABLE "public"."live_views" TO "authenticated";
GRANT ALL ON TABLE "public"."live_views" TO "service_role";



GRANT ALL ON TABLE "public"."object_links" TO "anon";
GRANT ALL ON TABLE "public"."object_links" TO "authenticated";
GRANT ALL ON TABLE "public"."object_links" TO "service_role";



GRANT ALL ON TABLE "public"."organization_ai_usage_daily" TO "anon";
GRANT ALL ON TABLE "public"."organization_ai_usage_daily" TO "authenticated";
GRANT ALL ON TABLE "public"."organization_ai_usage_daily" TO "service_role";



GRANT ALL ON TABLE "public"."organization_members" TO "anon";
GRANT ALL ON TABLE "public"."organization_members" TO "authenticated";
GRANT ALL ON TABLE "public"."organization_members" TO "service_role";



GRANT ALL ON TABLE "public"."organizations" TO "anon";
GRANT ALL ON TABLE "public"."organizations" TO "authenticated";
GRANT ALL ON TABLE "public"."organizations" TO "service_role";



GRANT ALL ON TABLE "public"."permission_profiles" TO "anon";
GRANT ALL ON TABLE "public"."permission_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."permission_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."pilot_schema_context_cache" TO "anon";
GRANT ALL ON TABLE "public"."pilot_schema_context_cache" TO "authenticated";
GRANT ALL ON TABLE "public"."pilot_schema_context_cache" TO "service_role";



GRANT ALL ON TABLE "public"."pilot_thread_shares" TO "anon";
GRANT ALL ON TABLE "public"."pilot_thread_shares" TO "authenticated";
GRANT ALL ON TABLE "public"."pilot_thread_shares" TO "service_role";



GRANT ALL ON TABLE "public"."pilot_threads" TO "anon";
GRANT ALL ON TABLE "public"."pilot_threads" TO "authenticated";
GRANT ALL ON TABLE "public"."pilot_threads" TO "service_role";



GRANT ALL ON TABLE "public"."platform_admins" TO "anon";
GRANT ALL ON TABLE "public"."platform_admins" TO "authenticated";
GRANT ALL ON TABLE "public"."platform_admins" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."record_attachments" TO "anon";
GRANT ALL ON TABLE "public"."record_attachments" TO "authenticated";
GRANT ALL ON TABLE "public"."record_attachments" TO "service_role";



GRANT ALL ON TABLE "public"."user_activity" TO "anon";
GRANT ALL ON TABLE "public"."user_activity" TO "authenticated";
GRANT ALL ON TABLE "public"."user_activity" TO "service_role";



GRANT ALL ON TABLE "public"."user_google_calendar_connections" TO "anon";
GRANT ALL ON TABLE "public"."user_google_calendar_connections" TO "authenticated";
GRANT ALL ON TABLE "public"."user_google_calendar_connections" TO "service_role";



GRANT ALL ON TABLE "public"."workspace_api_keys" TO "anon";
GRANT ALL ON TABLE "public"."workspace_api_keys" TO "authenticated";
GRANT ALL ON TABLE "public"."workspace_api_keys" TO "service_role";



GRANT ALL ON TABLE "public"."workspace_google_connections" TO "anon";
GRANT ALL ON TABLE "public"."workspace_google_connections" TO "authenticated";
GRANT ALL ON TABLE "public"."workspace_google_connections" TO "service_role";



GRANT ALL ON TABLE "public"."workspace_join_requests" TO "anon";
GRANT ALL ON TABLE "public"."workspace_join_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."workspace_join_requests" TO "service_role";



GRANT ALL ON TABLE "public"."workspace_member_invites" TO "anon";
GRANT ALL ON TABLE "public"."workspace_member_invites" TO "authenticated";
GRANT ALL ON TABLE "public"."workspace_member_invites" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";



































