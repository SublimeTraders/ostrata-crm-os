-- Seed system permission profiles for self-hosted installs.
-- Shape matches private guest seed (20260722162758) + dashboard features
-- (20260805123510) and lib/workspace/permission-profiles.ts defaults.

INSERT INTO public.permission_profiles (
  id,
  organization_id,
  api_name,
  name,
  description,
  is_system,
  permissions
)
VALUES (
  '00000000-0000-4000-a000-000000000001',
  NULL,
  'workspace_admin',
  'Workspace Admin',
  'Full workspace setup and record access (system template).',
  true,
  '{
    "setup": {"access": true},
    "object": {"create": true, "update": true, "delete": true},
    "field": {"create": true, "update": true, "delete": true},
    "record": {"view": true, "create": true, "update": true, "delete": true},
    "features": {"dashboard": {"create": true, "read": true, "edit": true, "delete": true}}
  }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.permission_profiles (
  id,
  organization_id,
  api_name,
  name,
  description,
  is_system,
  permissions
)
VALUES (
  '00000000-0000-4000-a000-000000000002',
  NULL,
  'standard_user',
  'Standard User',
  'Standard member: record CRED without setup or schema edits (system template).',
  true,
  '{
    "setup": {"access": false},
    "object": {"create": false, "update": false, "delete": false},
    "field": {"create": false, "update": false, "delete": false},
    "record": {"view": true, "create": true, "update": true, "delete": true},
    "features": {"dashboard": {"create": true, "read": true, "edit": true, "delete": true}}
  }'::jsonb
)
ON CONFLICT (id) DO NOTHING;

-- Guest may already exist from upstream 20260722162758; ensure dashboard flags.
INSERT INTO public.permission_profiles (
  id,
  organization_id,
  api_name,
  name,
  description,
  is_system,
  permissions
)
VALUES (
  '00000000-0000-4000-a000-000000000003',
  NULL,
  'guest',
  'Guest',
  'Unlicensed member: read-only standard objects (app enforces 25-record cap). No setup, create, update, delete, or dashboards.',
  true,
  '{
    "setup": {"access": false},
    "object": {"create": false, "update": false, "delete": false},
    "field": {"create": false, "update": false, "delete": false},
    "record": {"view": true, "create": false, "update": false, "delete": false},
    "features": {"dashboard": {"create": false, "read": false, "edit": false, "delete": false}}
  }'::jsonb
)
ON CONFLICT (id) DO UPDATE
SET
  permissions = EXCLUDED.permissions,
  description = EXCLUDED.description,
  updated_at = now()
WHERE public.permission_profiles.is_system = true;
