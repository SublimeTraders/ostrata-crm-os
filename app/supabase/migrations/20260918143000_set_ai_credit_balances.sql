-- Absolute wallet set for platform admins with the aiCredits permission.
-- Used to test empty / debt / topped-up states. Writes an admin_grant ledger
-- row with the signed deltas. Allowance cannot go negative; purchased can
-- (debt). Service-role only, same as the other credit RPCs.

create or replace function public.set_ai_credit_balances(
  p_org_id uuid,
  p_allowance_microcents bigint,
  p_purchased_microcents bigint,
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
declare
  v_allowance bigint;
  v_purchased bigint;
  v_allowance_delta bigint;
  v_purchased_delta bigint;
begin
  if coalesce(p_allowance_microcents, -1) < 0
     or p_allowance_microcents > 100000000000 then
    raise exception 'allowance out of range';
  end if;
  if p_purchased_microcents < -100000000000
     or p_purchased_microcents > 100000000000 then
    raise exception 'purchased balance out of range';
  end if;

  perform public.ensure_ai_credit_period(p_org_id);

  select w.allowance_balance_microcents, w.purchased_balance_microcents
  into v_allowance, v_purchased
  from public.organization_ai_wallets w
  where w.organization_id = p_org_id
  for update;

  if not found then
    raise exception 'wallet missing';
  end if;

  v_allowance_delta := p_allowance_microcents - v_allowance;
  v_purchased_delta := p_purchased_microcents - v_purchased;

  if v_allowance_delta <> 0 or v_purchased_delta <> 0 then
    insert into public.organization_ai_credit_ledger
      (organization_id, kind, amount_microcents, allowance_delta_microcents,
       purchased_delta_microcents, note, created_by)
    values
      (p_org_id, 'admin_grant', v_allowance_delta + v_purchased_delta,
       v_allowance_delta, v_purchased_delta, nullif(trim(p_note), ''), p_actor);

    update public.organization_ai_wallets
    set allowance_balance_microcents = p_allowance_microcents,
        purchased_balance_microcents = p_purchased_microcents,
        updated_at = now()
    where organization_id = p_org_id;
  end if;

  return query
  select p_allowance_microcents, p_purchased_microcents;
end;
$$;

revoke all on function public.set_ai_credit_balances(uuid, bigint, bigint, text, uuid)
  from public, anon, authenticated;
grant execute on function public.set_ai_credit_balances(uuid, bigint, bigint, text, uuid)
  to service_role;
