-- Pricing is its own platform-admin page permission (was previously gated by Accounts).
-- Backfill: anyone who had Accounts keeps Pricing until explicitly changed.

UPDATE public.platform_admins
SET permissions =
  COALESCE(permissions, '{}'::jsonb)
  || jsonb_build_object(
    'pricing',
    CASE
      WHEN permissions ? 'pricing' THEN COALESCE((permissions->>'pricing')::boolean, false)
      ELSE COALESCE((permissions->>'accounts')::boolean, false)
    END
  );

UPDATE public.platform_admin_invites
SET permissions =
  COALESCE(permissions, '{}'::jsonb)
  || jsonb_build_object(
    'pricing',
    CASE
      WHEN permissions ? 'pricing' THEN COALESCE((permissions->>'pricing')::boolean, false)
      ELSE COALESCE((permissions->>'accounts')::boolean, false)
    END
  )
WHERE status IN ('pending', 'accepted');
