-- Cohorts, calendar versions, phases, programme days and tracks.
-- Member-facing read policies are added with memberships.

create type public.cohort_status as enum (
  'draft', 'scheduled', 'active', 'paused', 'completed', 'archived'
);

create table public.cohorts (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9][A-Z0-9_-]{1,31}$'),
  name text not null check (char_length(name) between 1 and 200),
  intake_number integer not null unique check (intake_number > 0),
  status public.cohort_status not null default 'draft',
  eligible_academic_years smallint[] not null,
  planned_days integer not null default 180 check (planned_days > 0),
  planned_sessions integer not null default 26 check (planned_sessions > 0),
  summary text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cohorts_eligible_years_check
    check (cardinality(eligible_academic_years) > 0 and eligible_academic_years <@ array[1, 2, 3, 4, 5]::smallint[]),
  -- Cohort 01 is a mixed Year 1 / Year 2 intake; later intakes admit first-years only.
  constraint cohorts_later_intakes_first_year_check
    check (intake_number = 1 or eligible_academic_years = array[1]::smallint[])
);

create trigger cohorts_set_updated_at
before update on public.cohorts
for each row execute function private.set_updated_at();

create trigger cohorts_forbid_delete
before delete on public.cohorts
for each row execute function private.forbid_delete();

create trigger cohorts_audit
after insert or update on public.cohorts
for each row execute function private.audit_row_change();

alter table public.audit_events
  add constraint audit_events_cohort_id_fkey foreign key (cohort_id) references public.cohorts (id);

-- ---------------------------------------------------------------------------
-- Calendar versions
-- ---------------------------------------------------------------------------

create type public.calendar_version_status as enum ('draft', 'approved', 'superseded');

create table public.cohort_calendar_versions (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id),
  version_number integer not null check (version_number > 0),
  status public.calendar_version_status not null default 'draft',
  start_date date not null,
  timezone text not null,
  change_reason text not null check (char_length(change_reason) between 1 and 2000),
  drafted_by uuid not null references public.profiles (id),
  approved_by uuid references public.profiles (id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cohort_calendar_versions_number_key unique (cohort_id, version_number),
  constraint cohort_calendar_versions_approval_check
    check ((status = 'draft') = (approved_by is null and approved_at is null)),
  constraint cohort_calendar_versions_independent_check
    check (approved_by is null or approved_by <> drafted_by)
);

create unique index cohort_calendar_versions_one_approved_idx
  on public.cohort_calendar_versions (cohort_id)
  where status = 'approved';

create trigger cohort_calendar_versions_set_updated_at
before update on public.cohort_calendar_versions
for each row execute function private.set_updated_at();

create trigger cohort_calendar_versions_forbid_delete
before delete on public.cohort_calendar_versions
for each row execute function private.forbid_delete();

create function private.validate_calendar_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from pg_catalog.pg_timezone_names where name = new.timezone) then
    raise exception 'Unknown timezone %', new.timezone;
  end if;

  if tg_op = 'UPDATE' and old.status <> 'draft' then
    if (new.start_date, new.timezone, new.cohort_id, new.version_number, new.change_reason)
       is distinct from
       (old.start_date, old.timezone, old.cohort_id, old.version_number, old.change_reason)
       or not (old.status = 'approved' and new.status = 'superseded') then
      raise exception 'Approved calendar versions are immutable; draft a new version';
    end if;
  end if;

  return new;
end;
$$;

create trigger cohort_calendar_versions_validate
before insert or update on public.cohort_calendar_versions
for each row execute function private.validate_calendar_version();

create table public.cohort_calendar_pauses (
  id uuid primary key default gen_random_uuid(),
  calendar_version_id uuid not null references public.cohort_calendar_versions (id),
  paused_dates daterange not null check (not isempty(paused_dates)),
  reason text not null check (char_length(reason) between 1 and 2000),
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint cohort_calendar_pauses_no_overlap
    exclude using gist (calendar_version_id with =, paused_dates with &&)
);

create function private.guard_calendar_pause()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.cohort_calendar_versions v
    where v.id = coalesce(new.calendar_version_id, old.calendar_version_id)
      and v.status <> 'draft'
  ) then
    raise exception 'Pauses can only change on a draft calendar version';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger cohort_calendar_pauses_guard
before insert or update or delete on public.cohort_calendar_pauses
for each row execute function private.guard_calendar_pause();

-- ---------------------------------------------------------------------------
-- Phases and programme days
-- ---------------------------------------------------------------------------

create table public.cohort_phases (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id),
  sequence integer not null check (sequence > 0),
  name text not null check (char_length(name) between 1 and 200),
  summary text,
  start_day integer not null check (start_day > 0),
  end_day integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cohort_phases_sequence_key unique (cohort_id, sequence),
  constraint cohort_phases_day_order_check check (end_day >= start_day),
  constraint cohort_phases_no_overlap
    exclude using gist (cohort_id with =, int4range(start_day, end_day, '[]') with &&)
);

create trigger cohort_phases_set_updated_at
before update on public.cohort_phases
for each row execute function private.set_updated_at();

create table public.cohort_days (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id),
  day_number integer not null check (day_number > 0),
  phase_id uuid references public.cohort_phases (id),
  title text,
  planned_minutes integer not null check (planned_minutes between 0 and 1440),
  notes text,
  source_import_job_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cohort_days_day_key unique (cohort_id, day_number)
);

comment on column public.cohort_days.source_import_job_id is
  'Import job that created the row. Foreign key added by the operations migration.';

create trigger cohort_days_set_updated_at
before update on public.cohort_days
for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Tracks
-- ---------------------------------------------------------------------------

create table public.tracks (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9_]{1,40}$'),
  name text not null unique,
  summary text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger tracks_set_updated_at
before update on public.tracks
for each row execute function private.set_updated_at();

insert into public.tracks (code, name, sort_order) values
  ('web_apps', 'Web and Apps', 1),
  ('python_ai', 'Python and AI', 2),
  ('systems_devops', 'Systems and DevOps', 3),
  ('developer_tools', 'Developer Tools', 4);

create type public.cohort_track_status as enum ('planned', 'open', 'full', 'closed');

create table public.cohort_tracks (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id),
  track_id uuid not null references public.tracks (id),
  status public.cohort_track_status not null default 'planned',
  capacity integer check (capacity > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cohort_tracks_cohort_track_key unique (cohort_id, track_id),
  constraint cohort_tracks_id_cohort_key unique (id, cohort_id)
);

create index cohort_tracks_track_idx on public.cohort_tracks (track_id);

create trigger cohort_tracks_set_updated_at
before update on public.cohort_tracks
for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Programme day calculation
-- ---------------------------------------------------------------------------

create function private.programme_day(p_cohort_id uuid, p_at timestamptz default now())
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_calendar public.cohort_calendar_versions;
  v_local_date date;
  v_paused integer;
begin
  select * into v_calendar
  from public.cohort_calendar_versions
  where cohort_id = p_cohort_id and status = 'approved';

  if v_calendar.id is null then
    return null;
  end if;

  v_local_date := (p_at at time zone v_calendar.timezone)::date;

  if v_local_date < v_calendar.start_date then
    return v_local_date - v_calendar.start_date;
  end if;

  select coalesce(sum(upper(r) - lower(r)), 0) into v_paused
  from (
    select p.paused_dates * daterange(v_calendar.start_date, v_local_date, '[]') as r
    from public.cohort_calendar_pauses p
    where p.calendar_version_id = v_calendar.id
  ) paused_overlap
  where not isempty(r);

  return (v_local_date - v_calendar.start_date) - v_paused + 1;
end;
$$;

comment on function private.programme_day(uuid, timestamptz) is
  'Programme day from the approved calendar (start date, timezone, pauses). Negative before launch, null without an approved calendar.';

create function public.cohort_programme_day(p_cohort_id uuid, p_at timestamptz default now())
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  select private.programme_day(c.id, p_at)
  from public.cohorts c
  where c.id = p_cohort_id;
$$;

-- ---------------------------------------------------------------------------
-- Status rules
-- ---------------------------------------------------------------------------

create function private.guard_cohort_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     and new.status in ('scheduled', 'active', 'paused', 'completed') then
    perform private.assert_decision_resolved('D03');

    if not exists (
      select 1 from public.cohort_calendar_versions
      where cohort_id = new.id and status = 'approved'
    ) then
      raise exception 'Cohort % needs an approved calendar before it can be %', new.code, new.status;
    end if;
  end if;

  if old.status <> 'draft'
     and (new.intake_number, new.eligible_academic_years, new.planned_days, new.planned_sessions)
         is distinct from
         (old.intake_number, old.eligible_academic_years, old.planned_days, old.planned_sessions) then
    raise exception 'Intake, eligibility and plan size are fixed once a cohort leaves draft';
  end if;

  return new;
end;
$$;

create trigger cohorts_guard_status
before update on public.cohorts
for each row execute function private.guard_cohort_status();

create function public.approve_cohort_calendar(p_calendar_version_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_calendar public.cohort_calendar_versions;
  v_cohort public.cohorts;
  v_actor uuid;
  v_day_count integer;
  v_max_day integer;
begin
  select * into v_calendar from public.cohort_calendar_versions
  where id = p_calendar_version_id for update;

  if v_calendar.id is null or v_calendar.status <> 'draft' then
    raise exception 'Calendar version % is not a draft', p_calendar_version_id;
  end if;

  v_actor := private.require_role(array['governance']::public.app_role[], v_calendar.cohort_id);
  perform private.assert_decision_resolved('D03');

  if v_calendar.drafted_by = v_actor then
    raise exception 'Separation of duties: the drafter cannot approve this calendar'
      using errcode = '42501';
  end if;

  select * into v_cohort from public.cohorts where id = v_calendar.cohort_id;

  select count(*), max(day_number) into v_day_count, v_max_day
  from public.cohort_days where cohort_id = v_cohort.id;

  if v_day_count <> v_cohort.planned_days or v_max_day <> v_cohort.planned_days then
    raise exception 'Cohort % plan has % days (max day %); % expected',
      v_cohort.code, v_day_count, v_max_day, v_cohort.planned_days;
  end if;

  update public.cohort_calendar_versions
  set status = 'superseded'
  where cohort_id = v_calendar.cohort_id and status = 'approved';

  update public.cohort_calendar_versions
  set status = 'approved', approved_by = v_actor, approved_at = now()
  where id = p_calendar_version_id;

  perform private.record_audit(
    'cohort.calendar.approved', 'cohort_calendar_versions', p_calendar_version_id,
    v_calendar.cohort_id, v_calendar.change_reason
  );
end;
$$;

grant execute on function public.cohort_programme_day(uuid, timestamptz) to authenticated;
grant execute on function public.approve_cohort_calendar(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.cohorts enable row level security;
alter table public.cohort_calendar_versions enable row level security;
alter table public.cohort_calendar_pauses enable row level security;
alter table public.cohort_phases enable row level security;
alter table public.cohort_days enable row level security;
alter table public.tracks enable row level security;
alter table public.cohort_tracks enable row level security;

grant select on public.cohorts, public.cohort_phases, public.tracks, public.cohort_tracks to anon;
grant select (id, cohort_id, version_number, status, start_date, timezone)
  on public.cohort_calendar_versions to anon;

create policy "cohorts: public reads published cohorts"
on public.cohorts for select to anon, authenticated
using (status <> 'draft');

create policy "cohorts: programme staff read scoped cohorts"
on public.cohorts for select to authenticated
using (private.has_role(array['governance', 'curriculum_lead', 'platform_admin']::public.app_role[], id));

create policy "cohorts: programme staff create cohorts"
on public.cohorts for insert to authenticated
with check (
  private.has_role(array['governance', 'curriculum_lead']::public.app_role[])
  and status = 'draft'
);

create policy "cohorts: programme staff update scoped cohorts"
on public.cohorts for update to authenticated
using (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], id))
with check (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], id));

create policy "calendar versions: public reads approved calendars"
on public.cohort_calendar_versions for select to anon, authenticated
using (status = 'approved');

create policy "calendar versions: programme staff read all"
on public.cohort_calendar_versions for select to authenticated
using (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id));

create policy "calendar versions: curriculum leads draft"
on public.cohort_calendar_versions for insert to authenticated
with check (
  private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id)
  and drafted_by = (select auth.uid())
  and status = 'draft'
);

create policy "calendar versions: curriculum leads edit drafts"
on public.cohort_calendar_versions for update to authenticated
using (
  status = 'draft'
  and private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id)
)
with check (status = 'draft');

create policy "calendar pauses: programme staff manage pauses"
on public.cohort_calendar_pauses for all to authenticated
using (
  exists (
    select 1 from public.cohort_calendar_versions v
    where v.id = calendar_version_id
      and private.has_role(array['governance', 'curriculum_lead']::public.app_role[], v.cohort_id)
  )
)
with check (
  created_by = (select auth.uid())
  and exists (
    select 1 from public.cohort_calendar_versions v
    where v.id = calendar_version_id
      and private.has_role(array['governance', 'curriculum_lead']::public.app_role[], v.cohort_id)
  )
);

create policy "phases: public reads phases of published cohorts"
on public.cohort_phases for select to anon, authenticated
using (exists (select 1 from public.cohorts c where c.id = cohort_id and c.status <> 'draft'));

create policy "phases: curriculum leads manage phases"
on public.cohort_phases for all to authenticated
using (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id))
with check (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id));

create policy "days: curriculum leads manage days"
on public.cohort_days for all to authenticated
using (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id))
with check (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id));

create policy "tracks: everyone reads tracks"
on public.tracks for select to anon, authenticated
using (true);

create policy "tracks: governance manages tracks"
on public.tracks for all to authenticated
using (private.has_role(array['governance']::public.app_role[]))
with check (private.has_role(array['governance']::public.app_role[]));

create policy "cohort tracks: public reads tracks of published cohorts"
on public.cohort_tracks for select to anon, authenticated
using (exists (select 1 from public.cohorts c where c.id = cohort_id and c.status <> 'draft'));

create policy "cohort tracks: programme staff read scoped"
on public.cohort_tracks for select to authenticated
using (
  private.has_role(
    array['governance', 'curriculum_lead', 'track_lead']::public.app_role[],
    cohort_id, track_id, id
  )
);

create policy "cohort tracks: curriculum leads manage offerings"
on public.cohort_tracks for all to authenticated
using (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id))
with check (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id));

grant execute on all functions in schema private to authenticated, service_role;
