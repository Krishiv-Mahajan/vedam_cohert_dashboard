-- Migration: 20261118120000_diagnostic_membership_status_guard.sql
-- Enforce cohort membership status ('active' or 'paused') at the PostgreSQL trigger level
-- for learner writes to public.diagnostic_attempts.

create or replace function private.guard_diagnostic_attempt()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_api_write() and private.owns_membership(new.membership_id)
     and not private.can_supervise_membership(new.membership_id) then
    if not exists (
      select 1 from public.cohort_memberships m
      where m.id = new.membership_id and m.status in ('active', 'paused')
    ) then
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

  if new.assessed_by is not null and new.assessed_by = (
    select user_id from public.cohort_memberships where id = new.membership_id
  ) then
    raise exception 'Learners cannot assess their own diagnostic';
  end if;

  return new;
end;
$$;

grant execute on function private.guard_diagnostic_attempt() to authenticated;

comment on function private.guard_diagnostic_attempt() is
  'Protects diagnostic attempt mutations: enforces active/paused membership status for learner writes, immutability of submitted attempts, auto-stamps submitted_at, and forbids learner self-assessment.';
