-- Short-lived connect codes for Telegram /start deep links (Telegram limits start param to 64 chars).

CREATE TABLE IF NOT EXISTS public.telegram_link_tokens (
  token text PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS telegram_link_tokens_expires_idx
  ON public.telegram_link_tokens (expires_at)
  WHERE consumed_at IS NULL;

COMMENT ON TABLE public.telegram_link_tokens IS
  'Single-use short codes for Telegram account linking via /start deep link.';

ALTER TABLE public.telegram_link_tokens ENABLE ROW LEVEL SECURITY;

GRANT ALL ON TABLE public.telegram_link_tokens TO service_role;
