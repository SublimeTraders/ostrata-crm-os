-- Trial funnel: type, suspend/deletion lifecycle, reminder idempotency
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS trial_type text
    CHECK (trial_type IS NULL OR trial_type IN ('basic', 'extended')),
  ADD COLUMN IF NOT EXISTS trial_suspended_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_scheduled_deletion_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_expiry_reminder_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS trial_deletion_reminder_sent_at timestamptz;

COMMENT ON COLUMN public.organizations.trial_type IS 'Self-serve trial: basic (7d no card) or extended (30d with card)';
COMMENT ON COLUMN public.organizations.trial_suspended_at IS 'When unpaid trial ended and seats were revoked';
COMMENT ON COLUMN public.organizations.trial_scheduled_deletion_at IS 'Hard-delete workspace if still unpaid by this time';

CREATE INDEX IF NOT EXISTS organizations_trial_lifecycle_idx
  ON public.organizations (billing_trial_end, trial_scheduled_deletion_at)
  WHERE trial_type IS NOT NULL OR trial_suspended_at IS NOT NULL;
