-- Vercel AI Gateway quality presets (Cheapest / Balanced / Best)

-- Platform-wide default preset (singleton row id = 1).
alter table public.platform_settings
  add column if not exists ai_quality_preset text not null default 'balanced'
  constraint platform_settings_ai_quality_preset_check
    check (ai_quality_preset in ('cheapest', 'balanced', 'best'));

-- Per-organization override; NULL = inherit platform default.
alter table public.organizations
  add column if not exists ai_quality_preset text
  constraint organizations_ai_quality_preset_check
    check (ai_quality_preset in ('cheapest', 'balanced', 'best'));

-- Neutralize the legacy pinned-model DB default so new orgs are preset-only.
-- Column stays NOT NULL for legacy rollback reads; '' means "no pinned model"
-- (code treats empty as its own default).
alter table public.organizations
  alter column ai_model set default '';

-- Usage transparency: additive JSON counter of preset:tier combos per
-- (org, day, model) bucket, mirroring the existing call_sites pattern, plus a
-- write-time list-cost estimate in USD for the future credit system.
alter table public.organization_ai_usage_daily
  add column if not exists preset_tier_breakdown jsonb not null default '{}'::jsonb,
  add column if not exists estimated_list_cost_usd numeric(14, 6) not null default 0;

comment on column public.organizations.ai_quality_preset is 'AI quality preset override (cheapest|balanced|best); NULL inherits platform_settings.ai_quality_preset';
comment on column public.organizations.ai_model is 'LEGACY (frozen during Gateway soak): pinned Pilot model id; unused when AI_GATEWAY_ENABLED=1';
comment on column public.organization_ai_usage_daily.preset_tier_breakdown is 'Additive counters keyed "preset:tier" (e.g. balanced:complex), like call_sites';
comment on column public.organization_ai_usage_daily.estimated_list_cost_usd is 'Accumulated list-price USD estimate captured at write time (future credits)';
