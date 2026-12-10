-- Admin plugin grants / trials: trialing status, trial_ends_at, platform admin SELECT.

ALTER TABLE public.workspace_plugins
  DROP CONSTRAINT IF EXISTS workspace_plugins_status_check;

ALTER TABLE public.workspace_plugins
  ADD CONSTRAINT workspace_plugins_status_check
  CHECK (status IN ('active', 'trialing', 'canceling', 'grace', 'purged'));

ALTER TABLE public.workspace_plugins
  ADD COLUMN IF NOT EXISTS trial_ends_at timestamptz;

COMMENT ON COLUMN public.workspace_plugins.status IS
  'active = entitled (paid or permanent platform grant), trialing = admin trial until trial_ends_at, canceling = reserved, grace = post-cancel/trial 7d window, purged = removed.';
COMMENT ON COLUMN public.workspace_plugins.trial_ends_at IS
  'When an admin trial ends; then status moves to grace (same as cancel). Null for permanent grants and Stripe subscriptions.';

CREATE INDEX IF NOT EXISTS workspace_plugins_trial_ends_at_idx
  ON public.workspace_plugins (trial_ends_at)
  WHERE status = 'trialing';

DROP POLICY IF EXISTS workspace_plugins_member_read ON public.workspace_plugins;

CREATE POLICY workspace_plugins_member_read ON public.workspace_plugins
  FOR SELECT
  USING (
    public.is_workspace_member(workspace_id)
    OR public.is_platform_admin()
  );
