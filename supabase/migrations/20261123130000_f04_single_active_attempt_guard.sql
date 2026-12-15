-- Migration: 20261123130000_f04_single_active_attempt_guard.sql
-- F04 Defense in Depth: Guarantee that a cohort membership can have at most ONE
-- unassessed (draft or submitted) diagnostic attempt at any point in time.
-- 1. Partial unique index ensures index-backed constraint enforcement.
-- 2. Trigger private.guard_diagnostic_attempt() validates this explicitly for API writes.

create unique index if not exists diagnostic_attempts_one_active_unassessed_idx
  on public.diagnostic_attempts (membership_id)
  where (status in ('draft', 'submitted'));

comment on index public.diagnostic_attempts_one_active_unassessed_idx is
  'Guarantees at the database constraint level that a member cannot have multiple concurrent drafts or create a new attempt while one is under review.';

-- Harden private.guard_diagnostic_attempt() with explicit unassessed check on INSERT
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

    if tg_op = 'INSERT' then
      if exists (
        select 1 from public.diagnostic_attempts da
        where da.membership_id = new.membership_id
          and da.status in ('draft', 'submitted')
      ) then
        raise exception 'Cannot create a new diagnostic attempt while an unassessed attempt exists';
      end if;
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
