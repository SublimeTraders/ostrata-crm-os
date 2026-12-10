-- Dedicated NL router model per organization (turn-intent classification tier).
-- Follows the live_view_model / live_view_model_mode precedent.
-- mode 'auto' = code-side default (best configured classification model);
-- mode 'fixed' = platform admin forces router_model for this organization.

alter table public.organizations
  add column if not exists router_model text,
  add column if not exists router_model_mode text not null default 'auto';

alter table public.organizations
  drop constraint if exists organizations_router_model_mode_check;

alter table public.organizations
  add constraint organizations_router_model_mode_check
  check (router_model_mode in ('auto', 'fixed'));

comment on column public.organizations.router_model is
  'Pilot NL router/classifier model id (used when router_model_mode = fixed).';
comment on column public.organizations.router_model_mode is
  'auto = platform default classification model; fixed = force router_model.';
