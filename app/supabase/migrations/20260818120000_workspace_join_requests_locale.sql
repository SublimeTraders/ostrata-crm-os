ALTER TABLE public.workspace_join_requests
  ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en';

ALTER TABLE public.workspace_join_requests
  DROP CONSTRAINT IF EXISTS workspace_join_requests_locale_check;

ALTER TABLE public.workspace_join_requests
  ADD CONSTRAINT workspace_join_requests_locale_check
  CHECK (locale = ANY (ARRAY['en'::text, 'fr'::text]));

COMMENT ON COLUMN public.workspace_join_requests.locale IS
  'Requester UI language at submit time (en or fr). Used for join-request emails.';
