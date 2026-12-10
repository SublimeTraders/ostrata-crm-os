-- Per-platform-admin MFA policy. When true, that admin must pass AAL2
-- (enroll or verify TOTP) before accessing /admin and platform admin actions.
-- Defaults to false so existing admins keep working until explicitly enabled.
alter table public.platform_admins
  add column if not exists mfa_required boolean not null default false;

comment on column public.platform_admins.mfa_required is
  'When true, this platform admin must complete MFA before accessing platform admin surfaces.';
