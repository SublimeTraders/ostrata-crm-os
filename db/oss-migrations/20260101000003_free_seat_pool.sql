-- Self-host: large Free seat pool (no Stripe seat purchases).
-- Upstream check capped free_seat_pool_size at 50; widen for OSS.

ALTER TABLE public.platform_settings
  DROP CONSTRAINT IF EXISTS platform_settings_free_seat_pool_size_check;

ALTER TABLE public.platform_settings
  ADD CONSTRAINT platform_settings_free_seat_pool_size_check
  CHECK (free_seat_pool_size >= 1 AND free_seat_pool_size <= 1000000);

UPDATE public.platform_settings
SET
  free_seat_pool_size = 100000,
  updated_at = now()
WHERE id = 1;
