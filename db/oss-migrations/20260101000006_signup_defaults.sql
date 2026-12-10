-- Self-host default: public signup off until the operator enables it in setup/admin.

UPDATE public.platform_settings
SET
  signup_enabled = false,
  updated_at = now()
WHERE id = 1;
