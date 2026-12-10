-- Track AI usage per model so platform admins can see spend by model per org.
-- Historical rows are backfilled with model_id = 'unknown'.

alter table public.organization_ai_usage_daily
  add column if not exists model_id text not null default 'unknown';

alter table public.organization_ai_usage_daily
  drop constraint organization_ai_usage_daily_pkey;

alter table public.organization_ai_usage_daily
  add constraint organization_ai_usage_daily_pkey
  primary key (organization_id, usage_date, model_id);

comment on column public.organization_ai_usage_daily.model_id is
  'Resolved model id for this usage bucket (unknown for pre-migration rows).';
