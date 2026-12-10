-- AI pay-as-you-go credits: wallets, ledger, platform pricing settings, RPCs.
--
-- Security model (adversarial-review finding): organizations has an
-- unrestricted UPDATE policy for workspace admins, so money can NEVER live on
-- that table. Wallets and the ledger are service-role-only for writes
-- (SECURITY DEFINER RPCs); members get read-only SELECT for the Setup
-- tracker. Pricing knobs live in their own table because
-- platform_settings has a public-read policy.

-- ---------------------------------------------------------------------------
-- Wallet: one row per org. Balances in MICRO-CENTS (1e-4 cent = 1e-6 EUR)
-- so cheap triage/batch calls are billed at real cost, not a 1-cent floor.
-- ---------------------------------------------------------------------------
create table if not exists public.organization_ai_wallets (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  -- Monthly grant leftover. Expires at period rollover. Floors at 0.
  allowance_balance_microcents bigint not null default 0,
  -- Top-ups + platform admin grants. Rolls over. MAY GO NEGATIVE (debt from
  -- an in-flight turn that overshot; netted against the next credit).
  purchased_balance_microcents bigint not null default 0,
  -- UTC calendar month, 'YYYY-MM'.
  credit_period text not null default to_char(timezone('utc', now()), 'YYYY-MM'),
  -- Platform lock on the org's AI quality preset (kept here, NOT on
  -- organizations, so workspace admins cannot unset it via PostgREST).
  ai_quality_preset_locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.organization_ai_wallets enable row level security;

drop policy if exists organization_ai_wallets_member_read on public.organization_ai_wallets;
create policy organization_ai_wallets_member_read
  on public.organization_ai_wallets
  for select
  to authenticated
  using (public.is_workspace_member(organization_id));

-- No INSERT/UPDATE/DELETE policies for authenticated — and belt-and-braces
-- revoke the underlying grants too.
revoke insert, update, delete on public.organization_ai_wallets from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Ledger: audit + idempotency. Consumption is aggregated per
-- (org, utc day, call_site) to bound growth.
-- ---------------------------------------------------------------------------
create table if not exists public.organization_ai_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  kind text not null check (
    kind in ('monthly_grant', 'allowance_expiry', 'consumption', 'topup', 'refund', 'admin_grant')
  ),
  -- Signed total (credits positive, debits negative), in micro-cents.
  amount_microcents bigint not null,
  allowance_delta_microcents bigint not null default 0,
  purchased_delta_microcents bigint not null default 0,
  -- 'YYYY-MM' for monthly_grant / allowance_expiry.
  period text,
  -- UTC day + call site for aggregated consumption rows.
  usage_date date,
  call_site text,
  stripe_session_id text,
  stripe_payment_intent_id text,
  stripe_charge_id text,
  note text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Idempotency lives in the database, not app code.
create unique index if not exists organization_ai_credit_ledger_monthly_grant_uidx
  on public.organization_ai_credit_ledger (organization_id, period)
  where kind = 'monthly_grant';

create unique index if not exists organization_ai_credit_ledger_topup_session_uidx
  on public.organization_ai_credit_ledger (stripe_session_id)
  where kind = 'topup';

create unique index if not exists organization_ai_credit_ledger_refund_charge_uidx
  on public.organization_ai_credit_ledger (stripe_charge_id)
  where kind = 'refund';

create unique index if not exists organization_ai_credit_ledger_consumption_uidx
  on public.organization_ai_credit_ledger (organization_id, usage_date, call_site)
  where kind = 'consumption';

create index if not exists organization_ai_credit_ledger_org_created_idx
  on public.organization_ai_credit_ledger (organization_id, created_at desc);

alter table public.organization_ai_credit_ledger enable row level security;

drop policy if exists organization_ai_credit_ledger_member_read on public.organization_ai_credit_ledger;
create policy organization_ai_credit_ledger_member_read
  on public.organization_ai_credit_ledger
  for select
  to authenticated
  using (public.is_workspace_member(organization_id));

revoke insert, update, delete on public.organization_ai_credit_ledger from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Platform AI billing settings (singleton). NOT on platform_settings: that
-- table has a public-read policy and these knobs are the markup structure.
-- Service-role only (no policies at all).
-- ---------------------------------------------------------------------------
create table if not exists public.platform_ai_billing_settings (
  id smallint primary key check (id = 1),
  -- "Workspaces get €X each month" (cents).
  monthly_allowance_cents integer not null default 1000 check (monthly_allowance_cents >= 0),
  -- Markup on cheap/mid models (%).
  margin_percent numeric not null default 30 check (margin_percent >= 0),
  -- Lower markup applied to the price band above the threshold (%).
  high_cost_margin_percent numeric not null default 10 check (high_cost_margin_percent >= 0),
  -- Output list price (USD / 1M tokens) where the lower margin band starts.
  high_cost_output_usd_per_million numeric not null default 20 check (high_cost_output_usd_per_million > 0),
  usd_to_eur_rate numeric not null default 0.92 check (usd_to_eur_rate > 0),
  usd_to_eur_rate_updated_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid
);

insert into public.platform_ai_billing_settings (id)
values (1)
on conflict (id) do nothing;

alter table public.platform_ai_billing_settings enable row level security;
revoke all on public.platform_ai_billing_settings from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Tamper protection: block PostgREST (anon/authenticated) changes to
-- organizations.ai_quality_preset while the platform lock is set. Server
-- actions use the service role and are unaffected.
-- ---------------------------------------------------------------------------
create or replace function public.protect_org_ai_quality_preset()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_locked boolean;
begin
  if new.ai_quality_preset is distinct from old.ai_quality_preset
     and coalesce(auth.role(), '') in ('anon', 'authenticated') then
    select ai_quality_preset_locked into v_locked
    from public.organization_ai_wallets
    where organization_id = old.id;
    if coalesce(v_locked, false) then
      raise exception 'ai_quality_preset is locked by the platform';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists organizations_protect_ai_preset on public.organizations;
create trigger organizations_protect_ai_preset
  before update on public.organizations
  for each row
  execute function public.protect_org_ai_quality_preset();

-- ---------------------------------------------------------------------------
-- RPC: ensure the wallet exists and is on the current UTC month.
-- Expires leftover allowance on rollover; inserts the monthly grant
-- (idempotent via the partial unique index) only for active/trialing orgs.
-- Row-locked so cron + N concurrent lazy checks cannot double-grant.
-- ---------------------------------------------------------------------------
create or replace function public.ensure_ai_credit_period(p_org_id uuid)
returns table (
  allowance_microcents bigint,
  purchased_microcents bigint,
  credit_period text,
  preset_locked boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_period text := to_char(timezone('utc', now()), 'YYYY-MM');
  v_wallet public.organization_ai_wallets%rowtype;
  v_billing_status text;
  v_grant_microcents bigint := 0;
begin
  insert into public.organization_ai_wallets (organization_id, credit_period)
  values (p_org_id, v_period)
  on conflict (organization_id) do nothing;

  select * into v_wallet
  from public.organization_ai_wallets
  where organization_id = p_org_id
  for update;

  if not found then
    return;
  end if;

  -- Period rollover: expire leftover allowance, keep purchased (incl. debt).
  if v_wallet.credit_period is distinct from v_period then
    if v_wallet.allowance_balance_microcents > 0 then
      insert into public.organization_ai_credit_ledger
        (organization_id, kind, amount_microcents, allowance_delta_microcents, period)
      values
        (p_org_id, 'allowance_expiry', -v_wallet.allowance_balance_microcents,
         -v_wallet.allowance_balance_microcents, v_wallet.credit_period);
    end if;

    update public.organization_ai_wallets
    set allowance_balance_microcents = 0,
        credit_period = v_period,
        updated_at = now()
    where organization_id = p_org_id;
  end if;

  -- Monthly grant: only for orgs that are actually paying (or trialing).
  select o.billing_status into v_billing_status
  from public.organizations o
  where o.id = p_org_id;

  if v_billing_status in ('active', 'trialing') then
    select coalesce(s.monthly_allowance_cents, 0)::bigint * 10000
      into v_grant_microcents
    from public.platform_ai_billing_settings s
    where s.id = 1;

    if coalesce(v_grant_microcents, 0) > 0 then
      begin
        insert into public.organization_ai_credit_ledger
          (organization_id, kind, amount_microcents, allowance_delta_microcents, period)
        values
          (p_org_id, 'monthly_grant', v_grant_microcents, v_grant_microcents, v_period);

        update public.organization_ai_wallets
        set allowance_balance_microcents = allowance_balance_microcents + v_grant_microcents,
            updated_at = now()
        where organization_id = p_org_id;
      exception
        when unique_violation then
          null; -- already granted this period
      end;
    end if;
  end if;

  return query
  select w.allowance_balance_microcents,
         w.purchased_balance_microcents,
         w.credit_period,
         w.ai_quality_preset_locked
  from public.organization_ai_wallets w
  where w.organization_id = p_org_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: debit credits. Allowance first (floors at 0), overshoot goes to
-- purchased, which MAY go negative (defined overdraft: debt, netted against
-- the next credit). Aggregates consumption per (org, utc day, call_site).
-- ---------------------------------------------------------------------------
create or replace function public.consume_ai_credits(
  p_org_id uuid,
  p_amount_microcents bigint,
  p_call_site text default 'unknown'
)
returns table (
  allowance_microcents bigint,
  purchased_microcents bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wallet public.organization_ai_wallets%rowtype;
  v_from_allowance bigint;
  v_from_purchased bigint;
  v_today date := (timezone('utc', now()))::date;
  v_site text := coalesce(nullif(trim(p_call_site), ''), 'unknown');
begin
  perform public.ensure_ai_credit_period(p_org_id);

  select * into v_wallet
  from public.organization_ai_wallets
  where organization_id = p_org_id
  for update;

  if not found then
    return;
  end if;

  if coalesce(p_amount_microcents, 0) <= 0 then
    return query
    select v_wallet.allowance_balance_microcents, v_wallet.purchased_balance_microcents;
    return;
  end if;

  v_from_allowance := least(greatest(v_wallet.allowance_balance_microcents, 0), p_amount_microcents);
  v_from_purchased := p_amount_microcents - v_from_allowance;

  update public.organization_ai_wallets
  set allowance_balance_microcents = allowance_balance_microcents - v_from_allowance,
      purchased_balance_microcents = purchased_balance_microcents - v_from_purchased,
      updated_at = now()
  where organization_id = p_org_id;

  insert into public.organization_ai_credit_ledger
    (organization_id, kind, amount_microcents, allowance_delta_microcents,
     purchased_delta_microcents, usage_date, call_site)
  values
    (p_org_id, 'consumption', -p_amount_microcents, -v_from_allowance,
     -v_from_purchased, v_today, v_site)
  on conflict (organization_id, usage_date, call_site) where kind = 'consumption'
  do update set
    amount_microcents = public.organization_ai_credit_ledger.amount_microcents + excluded.amount_microcents,
    allowance_delta_microcents = public.organization_ai_credit_ledger.allowance_delta_microcents + excluded.allowance_delta_microcents,
    purchased_delta_microcents = public.organization_ai_credit_ledger.purchased_delta_microcents + excluded.purchased_delta_microcents,
    updated_at = now();

  return query
  select w.allowance_balance_microcents, w.purchased_balance_microcents
  from public.organization_ai_wallets w
  where w.organization_id = p_org_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: platform admin manual grant → purchased bucket (rolls over, nets debt).
-- ---------------------------------------------------------------------------
create or replace function public.grant_ai_credits(
  p_org_id uuid,
  p_amount_microcents bigint,
  p_note text default null,
  p_actor uuid default null
)
returns table (
  allowance_microcents bigint,
  purchased_microcents bigint
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(p_amount_microcents, 0) <= 0 then
    raise exception 'grant amount must be positive';
  end if;

  perform public.ensure_ai_credit_period(p_org_id);

  perform 1 from public.organization_ai_wallets
  where organization_id = p_org_id
  for update;

  update public.organization_ai_wallets
  set purchased_balance_microcents = purchased_balance_microcents + p_amount_microcents,
      updated_at = now()
  where organization_id = p_org_id;

  insert into public.organization_ai_credit_ledger
    (organization_id, kind, amount_microcents, purchased_delta_microcents, note, created_by)
  values
    (p_org_id, 'admin_grant', p_amount_microcents, p_amount_microcents, p_note, p_actor);

  return query
  select w.allowance_balance_microcents, w.purchased_balance_microcents
  from public.organization_ai_wallets w
  where w.organization_id = p_org_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: Stripe top-up. Idempotent on session id via the partial unique index —
-- returns false when this session was already credited.
-- ---------------------------------------------------------------------------
create or replace function public.apply_ai_credit_topup(
  p_org_id uuid,
  p_amount_microcents bigint,
  p_stripe_session_id text,
  p_stripe_payment_intent_id text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(p_amount_microcents, 0) <= 0 then
    raise exception 'topup amount must be positive';
  end if;
  if coalesce(trim(p_stripe_session_id), '') = '' then
    raise exception 'stripe session id required';
  end if;

  perform public.ensure_ai_credit_period(p_org_id);

  perform 1 from public.organization_ai_wallets
  where organization_id = p_org_id
  for update;

  begin
    insert into public.organization_ai_credit_ledger
      (organization_id, kind, amount_microcents, purchased_delta_microcents,
       stripe_session_id, stripe_payment_intent_id)
    values
      (p_org_id, 'topup', p_amount_microcents, p_amount_microcents,
       p_stripe_session_id, p_stripe_payment_intent_id);
  exception
    when unique_violation then
      return false;
  end;

  update public.organization_ai_wallets
  set purchased_balance_microcents = purchased_balance_microcents + p_amount_microcents,
      updated_at = now()
  where organization_id = p_org_id;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- RPC: refund clawback. Idempotent on charge id. Purchased may go negative.
-- ---------------------------------------------------------------------------
create or replace function public.apply_ai_credit_refund(
  p_org_id uuid,
  p_amount_microcents bigint,
  p_stripe_charge_id text
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(p_amount_microcents, 0) <= 0 then
    raise exception 'refund amount must be positive';
  end if;
  if coalesce(trim(p_stripe_charge_id), '') = '' then
    raise exception 'stripe charge id required';
  end if;

  perform 1 from public.organization_ai_wallets
  where organization_id = p_org_id
  for update;

  if not found then
    return false;
  end if;

  begin
    insert into public.organization_ai_credit_ledger
      (organization_id, kind, amount_microcents, purchased_delta_microcents, stripe_charge_id)
    values
      (p_org_id, 'refund', -p_amount_microcents, -p_amount_microcents, p_stripe_charge_id);
  exception
    when unique_violation then
      return false;
  end;

  update public.organization_ai_wallets
  set purchased_balance_microcents = purchased_balance_microcents - p_amount_microcents,
      updated_at = now()
  where organization_id = p_org_id;

  return true;
end;
$$;

-- ---------------------------------------------------------------------------
-- Lock the RPCs down to the service role: they are SECURITY DEFINER and must
-- never be callable from PostgREST clients.
-- ---------------------------------------------------------------------------
revoke all on function public.ensure_ai_credit_period(uuid) from public, anon, authenticated;
revoke all on function public.consume_ai_credits(uuid, bigint, text) from public, anon, authenticated;
revoke all on function public.grant_ai_credits(uuid, bigint, text, uuid) from public, anon, authenticated;
revoke all on function public.apply_ai_credit_topup(uuid, bigint, text, text) from public, anon, authenticated;
revoke all on function public.apply_ai_credit_refund(uuid, bigint, text) from public, anon, authenticated;

grant execute on function public.ensure_ai_credit_period(uuid) to service_role;
grant execute on function public.consume_ai_credits(uuid, bigint, text) to service_role;
grant execute on function public.grant_ai_credits(uuid, bigint, text, uuid) to service_role;
grant execute on function public.apply_ai_credit_topup(uuid, bigint, text, text) to service_role;
grant execute on function public.apply_ai_credit_refund(uuid, bigint, text) to service_role;
