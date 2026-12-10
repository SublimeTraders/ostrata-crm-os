-- Workspace billing profile on organizations
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS billing_legal_name text,
  ADD COLUMN IF NOT EXISTS billing_email text,
  ADD COLUMN IF NOT EXISTS billing_address_line1 text,
  ADD COLUMN IF NOT EXISTS billing_address_line2 text,
  ADD COLUMN IF NOT EXISTS billing_city text,
  ADD COLUMN IF NOT EXISTS billing_region text,
  ADD COLUMN IF NOT EXISTS billing_postal_code text,
  ADD COLUMN IF NOT EXISTS billing_country_code text,
  ADD COLUMN IF NOT EXISTS billing_tax_id text;

COMMENT ON COLUMN public.organizations.billing_legal_name IS 'Legal entity name for invoicing.';
COMMENT ON COLUMN public.organizations.billing_email IS 'Billing contact email for invoices.';
COMMENT ON COLUMN public.organizations.billing_country_code IS 'ISO 3166-1 alpha-2 country code.';

-- Per-member IANA timezone for event scheduling
ALTER TABLE public.organization_members
  ADD COLUMN IF NOT EXISTS timezone text;

COMMENT ON COLUMN public.organization_members.timezone IS 'IANA timezone (e.g. Europe/Paris) for event scheduling and calendar sync.';
