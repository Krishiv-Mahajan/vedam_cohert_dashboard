-- Existing Vedam students join from an approved roster, without fabricated applications.
alter table public.cohort_memberships alter column application_id drop not null;
alter table public.cohort_memberships
  add column roster_entry_id uuid unique references public.allowed_students(id),
  add constraint cohort_memberships_admission_source_check
    check (num_nonnulls(application_id, roster_entry_id) = 1);

create function private.guard_roster_membership_source()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.roster_entry_id is distinct from old.roster_entry_id then
    raise exception 'Membership roster source is immutable' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_roster_membership_source() from public, anon, authenticated, service_role;
create trigger cohort_memberships_roster_source_guard
before update on public.cohort_memberships
for each row execute function private.guard_roster_membership_source();

-- A claimed roster row cannot be repurposed to move an existing student's identity.
create function private.guard_claimed_roster_entry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.email, new.cohort_id, new.academic_year) is distinct from
     (old.email, old.cohort_id, old.academic_year)
     and exists (select 1 from public.cohort_memberships where roster_entry_id = old.id) then
    raise exception 'Claimed roster identity and assignment are immutable; use membership commands' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_claimed_roster_entry() from public, anon, authenticated, service_role;
create trigger allowed_students_claim_guard
before update on public.allowed_students
for each row execute function private.guard_claimed_roster_entry();

create function public.provision_roster_membership()
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_email extensions.citext;
  v_roster public.allowed_students;
  v_cohort public.cohorts;
  v_membership public.cohort_memberships;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  -- Auth-owned identity data, never user-editable profile metadata or a supplied email.
  select u.email::extensions.citext into v_email
  from auth.users u
  where u.id = v_actor and u.email_confirmed_at is not null
    and exists (
      select 1 from auth.identities i
      where i.user_id = u.id and i.provider = 'google'
        and i.identity_data ->> 'email_verified' = 'true'
        and lower(i.identity_data ->> 'email') = lower(u.email)
    );
  if v_email is null then
    return null; -- Ordinary staff/other existing accounts are authorized separately.
  end if;

  select * into v_roster from public.allowed_students
  where email operator(extensions.=) v_email and is_active for update;
  if v_roster.id is null or v_roster.cohort_id is null then
    return null;
  end if;

  select * into v_cohort from public.cohorts where id = v_roster.cohort_id for share;
  if v_cohort.status not in ('scheduled', 'active', 'paused')
     or not (v_roster.academic_year = any(v_cohort.eligible_academic_years)) then
    raise exception 'Roster cohort assignment is not eligible for provisioning' using errcode = '55000';
  end if;

  select * into v_membership from public.cohort_memberships
  where roster_entry_id = v_roster.id;
  if v_membership.id is not null then
    if v_membership.user_id <> v_actor then
      raise exception 'Roster account match requires review' using errcode = '42501';
    end if;
    return v_membership.id; -- Never reactivate withdrawn, exited or graduated memberships.
  end if;

  select * into v_membership from public.cohort_memberships
  where cohort_id = v_roster.cohort_id and user_id = v_actor;
  if v_membership.id is not null then
    return v_membership.id; -- Preserve existing application provenance and status.
  end if;

  perform set_config('app.status_reason', 'Approved Vedam roster provisioning', true);
  insert into public.cohort_memberships (cohort_id, user_id, roster_entry_id, academic_year)
  values (v_roster.cohort_id, v_actor, v_roster.id, v_roster.academic_year)
  returning * into v_membership;
  perform private.record_audit(
    'membership.roster_provisioned', 'cohort_memberships', v_membership.id,
    v_roster.cohort_id, 'Approved Vedam roster provisioning', null,
    jsonb_build_object('roster_entry_id', v_roster.id)
  );
  return v_membership.id;
end;
$$;
revoke all on function public.provision_roster_membership() from public, anon, authenticated, service_role;
grant execute on function public.provision_roster_membership() to authenticated;
