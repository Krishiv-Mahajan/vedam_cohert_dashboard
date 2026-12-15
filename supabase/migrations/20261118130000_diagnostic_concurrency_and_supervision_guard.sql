-- Migration: 20261118130000_diagnostic_concurrency_and_supervision_guard.sql
-- 1. Create private.lock_cohort_membership() SECURITY DEFINER helper to acquire FOR SHARE row lock
--    on cohort_memberships bypassing RLS table lock restrictions, eliminating race conditions
--    with concurrent status transitions (set_membership_status / complete_graduation).
-- 2. Harden private.guard_diagnostic_attempt() to use lock_cohort_membership(), enforce active/paused
--    status on learner writes, and strictly block learner self-assessment even for dual-role supervisors.
-- 3. Harden private.can_supervise_membership() to explicitly forbid self-supervision (m.user_id <> auth.uid()).

create or replace function private.lock_cohort_membership(p_membership_id uuid)
returns public.cohort_memberships
language sql
security definer
set search_path = ''
as $$
  select *
  from public.cohort_memberships
  where id = p_membership_id
  for share;
$$;

grant execute on function private.lock_cohort_membership(uuid) to authenticated, service_role;

comment on function private.lock_cohort_membership(uuid) is
  'Acquires row-level shared lock on cohort_memberships for trigger-based serialization without RLS lock-filtering.';

create or replace function private.can_supervise_membership(p_membership_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.cohort_memberships m
    left join public.track_placements tp
      on tp.membership_id = m.id and tp.status = 'active'
    left join public.cohort_tracks ct on ct.id = tp.cohort_track_id
    left join public.pod_memberships pm
      on pm.membership_id = m.id and pm.status = 'active'
    where m.id = p_membership_id
      and (auth.uid() is null or m.user_id <> (select auth.uid()))
      and (
        private.has_role(array['governance', 'curriculum_lead']::public.app_role[], m.cohort_id)
        or (ct.id is not null
            and private.has_role(array['track_lead']::public.app_role[], ct.cohort_id, ct.track_id, ct.id))
        or (pm.pod_id is not null
            and private.has_role(array['mentor']::public.app_role[], null, null, null, pm.pod_id))
      )
  );
$$;

grant execute on function private.can_supervise_membership(uuid) to authenticated, service_role;

comment on function private.can_supervise_membership(uuid) is
  'Supervisory access predicate: mentors see only assigned pod members; track leads see track; curriculum leads/governance see cohort. Explicitly forbids self-supervision (m.user_id <> auth.uid()).';

create or replace function private.guard_diagnostic_attempt()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_membership public.cohort_memberships;
begin
  -- 1. Acquire row-level shared lock on cohort_memberships via definer helper
  -- to serialize against concurrent status transitions (set_membership_status / complete_graduation).
  v_membership := private.lock_cohort_membership(new.membership_id);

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
