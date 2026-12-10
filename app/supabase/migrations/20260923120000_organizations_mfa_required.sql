ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS mfa_required boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.organizations.mfa_required IS 'When true, workspace owners and admins must have a verified MFA (TOTP) session to access Setup and admin APIs. Off by default; members can still enroll voluntarily.';
