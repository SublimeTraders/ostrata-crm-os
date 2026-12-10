-- Lot1: Plugin Stripe subscriptions (subscribe, cancel, webhooks, status sync).

-- Add stripe_price_id to workspace_plugins if missing
ALTER TABLE public.workspace_plugins
  ADD COLUMN IF NOT EXISTS stripe_price_id text;

COMMENT ON COLUMN public.workspace_plugins.stripe_price_id IS 'Stripe Price ID for this plugin subscription (Lot1+).';

-- Update comments for clarity on Lot1 implementation
COMMENT ON COLUMN public.workspace_plugins.status IS 'active = entitled, canceling = pending Stripe cancel (reserved), grace = post-cancel grace period, purged = removed.';
COMMENT ON COLUMN public.workspace_plugins.cancel_requested_at IS 'When user requested cancellation (Lot1+).';
COMMENT ON COLUMN public.workspace_plugins.grace_ends_at IS 'End of grace period after cancellation (7 days from cancel, Lot1+).';
