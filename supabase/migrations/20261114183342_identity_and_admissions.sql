-- Institutional identity links and admission applications.
-- Application decisions (which create memberships) live in the memberships migration.

-- ---------------------------------------------------------------------------
-- Institutional identities
-- ---------------------------------------------------------------------------

create type public.identity_link_status as enum (
  'pending', 'verified', 'duplicate_review', 'revoked'
);

create table public.institutional_identities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id),
  provider text not null check (char_length(provider) between 1 and 100),
  subject text not null check (char_length(subject) between 1 and 255),
  email extensions.citext not null check (char_length(email) <= 320),
  institution_name text,
  status public.identity_link_status not null default 'pending',
  verified_at timestamptz,
  revoked_at timestamptz,
  revoke_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint institutional_identities_verified_check
    check ((status = 'verified') = (verified_at is not null and revoked_at is null)),
  constraint institutional_identities_revoked_check
    check ((status = 'revoked') = (revoked_at is not null and revoke_reason is not null))
);

comment on table public.institutional_identities is
  'Verified institutional affiliation. Written by the server-side auth integration only; the provider is decision D08.';

create unique index institutional_identities_subject_idx
  on public.institutional_identities (provider, subject)
  where status <> 'revoked';
create unique index institutional_identities_email_idx
  on public.institutional_identities (provider, email)
  where status <> 'revoked';
create unique index institutional_identities_one_verified_per_user_idx
  on public.institutional_identities (user_id)
  where status = 'verified';

create trigger institutional_identities_set_updated_at
before update on public.institutional_identities
for each row execute function private.set_updated_at();

create trigger institutional_identities_forbid_delete
before delete on public.institutional_identities
for each row execute function private.forbid_delete();

create function private.guard_institutional_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status = 'verified' then
    perform private.assert_decision_resolved('D08');
  end if;

  if tg_op = 'UPDATE'
     and (new.user_id, new.provider, new.subject) is distinct from (old.user_id, old.provider, old.subject) then
    raise exception 'Identity links are immutable; revoke and re-verify instead';
  end if;

  return new;
end;
$$;

create trigger institutional_identities_guard
before insert or update on public.institutional_identities
for each row execute function private.guard_institutional_identity();

alter table public.institutional_identities enable row level security;

create policy "institutional identities: users read own"
on public.institutional_identities for select to authenticated
using (user_id = (select auth.uid()));

create policy "institutional identities: governance and admins read"
on public.institutional_identities for select to authenticated
using (private.holds_any_role(array['governance', 'platform_admin']::public.app_role[]));

-- ---------------------------------------------------------------------------
-- Applications
-- ---------------------------------------------------------------------------

create type public.application_status as enum (
  'draft', 'submitted', 'under_review', 'needs_information',
  'accepted', 'declined', 'withdrawn'
);

create table public.applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles (id),
  cohort_id uuid not null references public.cohorts (id),
  academic_year smallint not null check (academic_year between 1 and 5),
  institution_name text check (char_length(institution_name) <= 300),
  institutional_identity_id uuid references public.institutional_identities (id),
  programme_of_study text check (char_length(programme_of_study) <= 300),
  statement text check (char_length(statement) <= 10000),
  consent_policy_version_id uuid references public.policy_versions (id),
  consent_given_at timestamptz,
  status public.application_status not null default 'draft',
  submitted_at timestamptz,
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint applications_applicant_cohort_key unique (applicant_id, cohort_id),
  constraint applications_consent_check
    check (status in ('draft', 'withdrawn') or (consent_policy_version_id is not null and consent_given_at is not null)),
  constraint applications_decision_check
    check (status not in ('accepted', 'declined') or (decided_by is not null and decided_at is not null)),
  constraint applications_decline_reason_check
    check (status <> 'declined' or char_length(decision_reason) > 0),
  constraint applications_not_self_decided_check
    check (decided_by is null or decided_by <> applicant_id)
);

comment on column public.applications.decision_reason is
  'Reason shown to the applicant. Required for a decline.';

create index applications_cohort_status_idx on public.applications (cohort_id, status);

create trigger applications_set_updated_at
before update on public.applications
for each row execute function private.set_updated_at();

create trigger applications_forbid_delete
before delete on public.applications
for each row execute function private.forbid_delete();

create table public.application_status_events (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.applications (id),
  from_status public.application_status,
  to_status public.application_status not null,
  actor_id uuid references public.profiles (id),
  reason text,
  created_at timestamptz not null default now()
);

create index application_status_events_application_idx
  on public.application_status_events (application_id, created_at);

create trigger application_status_events_forbid_change
before update or delete on public.application_status_events
for each row execute function private.forbid_change();

create function private.guard_application()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_cohort public.cohorts;
begin
  select * into v_cohort from public.cohorts where id = new.cohort_id;

  if private.is_api_write() then
    if tg_op = 'INSERT' and new.status <> 'draft' then
      raise exception 'Applications start as drafts';
    end if;

    if tg_op = 'UPDATE' then
      if old.status not in ('draft', 'needs_information')
         and not (old.status in ('submitted', 'under_review') and new.status = 'withdrawn') then
        raise exception 'Application % can no longer be edited by the applicant', old.id;
      end if;

      if new.status not in ('draft', 'submitted', 'withdrawn') then
        raise exception 'Applicants cannot set status %', new.status;
      end if;

      if (new.decided_by, new.decided_at, new.decision_reason, new.applicant_id, new.cohort_id)
         is distinct from
         (old.decided_by, old.decided_at, old.decision_reason, old.applicant_id, old.cohort_id) then
        raise exception 'Applicants cannot change decision fields, applicant or cohort';
      end if;
    end if;
  end if;

  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status is distinct from 'submitted') then
    perform private.assert_decision_resolved('D07');

    if not exists (
      select 1
      from public.policy_versions pv
      join public.policies p on p.id = pv.policy_id
      where pv.id = new.consent_policy_version_id
        and p.key = 'consent'
        and pv.status = 'approved'
    ) then
      raise exception 'Consent must reference the current approved consent policy';
    end if;

    if not (new.academic_year = any (v_cohort.eligible_academic_years)) then
      raise exception 'Cohort % does not admit academic year %', v_cohort.code, new.academic_year;
    end if;

    new.submitted_at := now();
  end if;

  if new.status = 'accepted' and not (new.academic_year = any (v_cohort.eligible_academic_years)) then
    raise exception 'Cohort % does not admit academic year %', v_cohort.code, new.academic_year;
  end if;

  return new;
end;
$$;

create trigger applications_guard
before insert or update on public.applications
for each row execute function private.guard_application();

create function private.log_application_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.application_status_events (application_id, from_status, to_status, actor_id, reason)
    values (
      new.id,
      case when tg_op = 'UPDATE' then old.status end,
      new.status,
      (select auth.uid()),
      case when new.status in ('accepted', 'declined', 'needs_information') then new.decision_reason end
    );
  end if;
  return new;
end;
$$;

create trigger applications_log_status
after insert or update of status on public.applications
for each row execute function private.log_application_status();

alter table public.applications enable row level security;
alter table public.application_status_events enable row level security;

create policy "applications: applicants read own"
on public.applications for select to authenticated
using (applicant_id = (select auth.uid()));

create policy "applications: applicants create own drafts"
on public.applications for insert to authenticated
with check (applicant_id = (select auth.uid()));

create policy "applications: applicants update own"
on public.applications for update to authenticated
using (applicant_id = (select auth.uid()))
with check (applicant_id = (select auth.uid()));

create policy "applications: admissions staff read scoped"
on public.applications for select to authenticated
using (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id));

create policy "application events: applicants read own history"
on public.application_status_events for select to authenticated
using (
  exists (
    select 1 from public.applications a
    where a.id = application_id and a.applicant_id = (select auth.uid())
  )
);

create policy "application events: admissions staff read scoped"
on public.application_status_events for select to authenticated
using (
  exists (
    select 1 from public.applications a
    where a.id = application_id
      and private.has_role(array['governance', 'curriculum_lead']::public.app_role[], a.cohort_id)
  )
);

grant execute on all functions in schema private to authenticated, service_role;
