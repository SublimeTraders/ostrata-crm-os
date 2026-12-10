-- Add features.dashboard CRED to seeded system permission profiles.
-- Guest: no dashboards. Workspace admin + standard user: full CRED.
-- Org/custom profiles without features.dashboard keep legacy all-on behavior in app code.

UPDATE public.permission_profiles
SET
  permissions = jsonb_set(
    permissions,
    '{features}',
    '{"dashboard":{"create":true,"read":true,"edit":true,"delete":true}}'::jsonb,
    true
  ),
  updated_at = now()
WHERE id IN (
  '00000000-0000-4000-a000-000000000001'::uuid,
  '00000000-0000-4000-a000-000000000002'::uuid
);

UPDATE public.permission_profiles
SET
  permissions = jsonb_set(
    permissions,
    '{features}',
    '{"dashboard":{"create":false,"read":false,"edit":false,"delete":false}}'::jsonb,
    true
  ),
  description = 'Unlicensed member: read-only standard objects (app enforces 25-record cap). No setup, create, update, delete, or dashboards.',
  updated_at = now()
WHERE id = '00000000-0000-4000-a000-000000000003'::uuid;
