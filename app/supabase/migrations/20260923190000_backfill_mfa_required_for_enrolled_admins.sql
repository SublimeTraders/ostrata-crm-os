-- Workspaces whose owners/admins already use a verified TOTP factor were
-- effectively MFA-protected before the mfa_required toggle existed (the gate
-- always challenges an enrolled factor). Reflect that in the policy so the
-- settings switch shows ON for them and turning it off actually stops prompts.
update public.organizations o
set mfa_required = true
where o.mfa_required = false
  and exists (
    select 1
    from public.organization_members m
    join auth.mfa_factors f on f.user_id = m.user_id
    where m.organization_id = o.id
      and m.role in ('owner', 'admin')
      and f.factor_type = 'totp'
      and f.status = 'verified'
  );
