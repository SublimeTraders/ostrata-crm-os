ALTER TABLE public.platform_owner_invites
  ADD COLUMN IF NOT EXISTS seat_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS seat_expiry_mode text NOT NULL DEFAULT '30_days',
  ADD COLUMN IF NOT EXISTS seat_expires_at timestamptz NULL;

ALTER TABLE public.platform_owner_invites
  DROP CONSTRAINT IF EXISTS platform_owner_invites_seat_count_check;
ALTER TABLE public.platform_owner_invites
  ADD CONSTRAINT platform_owner_invites_seat_count_check
  CHECK (seat_count >= 1 AND seat_count <= 500);

ALTER TABLE public.platform_owner_invites
  DROP CONSTRAINT IF EXISTS platform_owner_invites_seat_expiry_mode_check;
ALTER TABLE public.platform_owner_invites
  ADD CONSTRAINT platform_owner_invites_seat_expiry_mode_check
  CHECK (seat_expiry_mode = ANY (ARRAY['never'::text, '30_days'::text, 'date'::text]));

ALTER TABLE public.platform_owner_invites
  DROP CONSTRAINT IF EXISTS platform_owner_invites_seat_expires_at_check;
ALTER TABLE public.platform_owner_invites
  ADD CONSTRAINT platform_owner_invites_seat_expires_at_check
  CHECK (
    (seat_expiry_mode = 'date' AND seat_expires_at IS NOT NULL)
    OR (seat_expiry_mode <> 'date' AND seat_expires_at IS NULL)
  );

COMMENT ON COLUMN public.platform_owner_invites.seat_count IS 'Seats to allocate when invitee accepts; countdown/expiry applied at accept.';
COMMENT ON COLUMN public.platform_owner_invites.seat_expiry_mode IS 'never | 30_days | date. 30_days resolves at accept time.';
COMMENT ON COLUMN public.platform_owner_invites.seat_expires_at IS 'Absolute seat expiry when mode is date; null otherwise.';
