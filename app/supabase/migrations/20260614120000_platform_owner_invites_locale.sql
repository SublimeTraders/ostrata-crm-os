ALTER TABLE public.platform_owner_invites
  ADD COLUMN IF NOT EXISTS locale text NOT NULL DEFAULT 'en';

ALTER TABLE public.platform_owner_invites
  DROP CONSTRAINT IF EXISTS platform_owner_invites_locale_check;

ALTER TABLE public.platform_owner_invites
  ADD CONSTRAINT platform_owner_invites_locale_check
  CHECK (locale = ANY (ARRAY['en'::text, 'fr'::text]));

COMMENT ON COLUMN public.platform_owner_invites.locale IS 'Invite email language: en or fr.';
