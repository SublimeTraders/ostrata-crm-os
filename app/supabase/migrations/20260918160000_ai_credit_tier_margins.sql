-- Replace the two-band blended margin with one margin per quality tier,
-- plus optional per-model overrides inside a tier.
--
-- Existing `margin_percent` is copied onto all three tiers so current
-- workspaces keep a single markup until an admin sets them apart.

alter table public.platform_ai_billing_settings
  add column if not exists margin_cheapest_percent numeric not null default 30,
  add column if not exists margin_balanced_percent numeric not null default 30,
  add column if not exists margin_best_percent numeric not null default 30,
  add column if not exists model_margin_overrides jsonb not null default '{}'::jsonb;

update public.platform_ai_billing_settings
set
  margin_cheapest_percent = margin_percent,
  margin_balanced_percent = margin_percent,
  margin_best_percent = margin_percent;

alter table public.platform_ai_billing_settings
  drop column if exists margin_percent,
  drop column if exists high_cost_margin_percent,
  drop column if exists high_cost_output_usd_per_million;
