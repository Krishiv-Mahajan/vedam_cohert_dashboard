-- Operational Approvals: Routing Vulnerability Containment & Fail-Closed Authorization
-- 1. Disable direct authenticated INSERT on public.approval_requests (fail-closed until routing policy is ratified)
-- 2. Preserve requester SELECT and UPDATE on own approval_requests
-- 3. Trigger guard against direct API write inserts
-- 4. Harden private.is_approved_request() with technical invariants and financial authority checks

-- 1. Split 'manage own' policy into read and update only; no authenticated insert policy
drop policy if exists "approval requests: requesters manage own" on public.approval_requests;

create policy "approval requests: requesters read own"
on public.approval_requests for select to authenticated
using (requested_by = (select auth.uid()));

create policy "approval requests: requesters update own"
on public.approval_requests for update to authenticated
using (requested_by = (select auth.uid()))
with check (requested_by = (select auth.uid()));

-- 2. Defense-in-depth trigger blocking direct API creation until policy ratification
create or replace function private.guard_approval_request_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_api_write() then
    raise exception 'Direct approval request creation is disabled until an operational routing policy is ratified'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger approval_requests_guard_insert
before insert on public.approval_requests
for each row execute function private.guard_approval_request_insert();

-- 3. Harden private.is_approved_request()
create or replace function private.is_approved_request(p_request_id uuid, p_kind public.approval_kind)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_request public.approval_requests;
  v_decision public.approval_decisions;
  v_allowed_roles public.app_role[];
begin
  if p_request_id is null or p_kind is null then
    return false;
  end if;

  -- Verify approved request exists with matching kind
  select * into v_request
  from public.approval_requests
  where id = p_request_id and kind = p_kind and status = 'approved';

  if v_request.id is null then
    return false;
  end if;

  -- Technical Invariant 1: An approved decision record must exist matching current request version
  select * into v_decision
  from public.approval_decisions
  where request_id = v_request.id
    and request_version = v_request.request_version
    and decision = 'approved'
  order by created_at desc
  limit 1;

  if v_decision.id is null then
    return false;
  end if;

  -- Technical Invariant 2: Separation of duties (decider cannot be requester)
  if v_decision.decided_by = v_request.requested_by then
    return false;
  end if;

  -- Technical Invariant 3: Downstream financial approval containment.
  -- Budgets, quotes, and commitments require financial authority (finance_lead or governance).
  -- Unratified routing to arbitrary roles (such as 'mentor') is rejected fail-closed.
  if p_kind in ('budget', 'quote', 'commitment') then
    if v_request.approver_role not in ('finance_lead', 'governance') then
      return false;
    end if;
    v_allowed_roles := array['finance_lead', 'governance']::public.app_role[];
  else
    v_allowed_roles := array[v_request.approver_role, 'governance'::public.app_role];
  end if;

  -- Technical Invariant 4: Deciding actor must have held the authorized role in the request scope
  -- at the time the decision was made.
  if not exists (
    select 1
    from public.role_grants g
    where g.user_id = v_decision.decided_by
      and g.role = any (v_allowed_roles)
      and g.valid_from <= v_decision.created_at
      and (g.valid_until is null or g.valid_until > v_decision.created_at)
      and (g.revoked_at is null or g.revoked_at > v_decision.created_at)
      and g.status in ('active', 'revoked')
      and (
        g.scope_type = 'global'
        or (v_request.cohort_id is not null and g.scope_type = 'cohort' and g.scope_id = v_request.cohort_id)
      )
  ) then
    return false;
  end if;

  return true;
end;
$$;
