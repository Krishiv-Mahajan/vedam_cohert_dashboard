-- Migration: 20261118140000_lock_cohort_membership_minimal_return.sql
-- Harden private.lock_cohort_membership() to return a minimal record (id, status, user_id)
-- and enforce caller authorization, preventing unnecessary data exposure and direct SQL leakage.

drop function if exists private.lock_cohort_membership(uuid);

create or replace function private.lock_cohort_membership(
  p_membership_id uuid,
  out id uuid,
  out status public.membership_status,
  out user_id uuid
)
returns record
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Enforce caller authorization: authenticated callers must own membership or supervise membership.
  -- Anonymous callers are always denied. Internal/service contexts bypass.
  if coalesce(auth.role(), '') in ('authenticated', 'anon')
     and not private.owns_membership(p_membership_id)
     and not private.can_supervise_membership(p_membership_id) then
    return;
  end if;

  select m.id, m.status, m.user_id
  into id, status, user_id
  from public.cohort_memberships m
  where m.id = p_membership_id
  for share;
end;
$$;

grant execute on function private.lock_cohort_membership(uuid) to authenticated, service_role;

comment on function private.lock_cohort_membership(uuid) is
  'Acquires row-level shared lock on cohort_memberships for trigger serialization, returning minimal fields (id, status, user_id) with caller authorization checks.';

create or replace function private.guard_diagnostic_attempt()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_membership record;
begin
  -- 1. Acquire row-level shared lock on cohort_memberships via definer helper
  -- to serialize against concurrent status transitions (set_membership_status / complete_graduation).
  select * into v_membership from private.lock_cohort_membership(new.membership_id);

  -- 2. Learner write checks (applies to any caller mutating an attempt on their own membership)
  if private.is_api_write() and private.owns_membership(new.membership_id) then
    if v_membership.id is null or v_membership.status not in ('active', 'paused') then
      raise exception 'Diagnostics can only be created or modified by active or paused cohort members';
    end if;

    if tg_op = 'UPDATE' and old.status <> 'draft' then
      raise exception 'Submitted diagnostics cannot be edited';
    end if;

    if new.status not in ('draft', 'submitted')
       or new.assessed_by is not null or new.feedback is not null or new.recommended_pathway is not null then
      raise exception 'Learners cannot assess their own diagnostic';
    end if;

    if new.status = 'submitted' then
      new.submitted_at := now();
    end if;
  end if;

  -- 3. Self-assessment prevention (even if caller holds a supervisory role or attributes to another supervisor)
  if new.assessed_by is not null and (
    new.assessed_by = v_membership.user_id
    or (private.is_api_write() and (select auth.uid()) = v_membership.user_id)
  ) then
    raise exception 'Learners cannot assess their own diagnostic';
  end if;

  return new;
end;
$$;

grant execute on function private.guard_diagnostic_attempt() to authenticated, service_role;

comment on function private.guard_diagnostic_attempt() is
  'Protects diagnostic attempt mutations: takes FOR SHARE lock on cohort_memberships to eliminate concurrency races, enforces active/paused status for learner writes, immutability of submitted attempts, auto-stamps submitted_at, and strictly blocks self-assessment including dual-role supervisors.';
