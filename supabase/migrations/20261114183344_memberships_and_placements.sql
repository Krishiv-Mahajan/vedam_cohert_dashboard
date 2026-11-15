-- Cohort memberships, track preferences and trials, and track placements.

create type public.membership_status as enum (
  'active', 'paused', 'withdrawn', 'graduated', 'exited'
);

create table public.cohort_memberships (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id),
  user_id uuid not null references public.profiles (id),
  application_id uuid not null unique references public.applications (id),
  academic_year smallint not null check (academic_year between 1 and 5),
  status public.membership_status not null default 'active',
  joined_at timestamptz not null default now(),
  graduated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cohort_memberships_cohort_user_key unique (cohort_id, user_id),
  constraint cohort_memberships_id_cohort_key unique (id, cohort_id),
  constraint cohort_memberships_graduation_check
    check ((status = 'graduated') = (graduated_at is not null))
);

comment on table public.cohort_memberships is
  'A person''s enrolment in one cohort. Graduation changes status only; wallets and history belong to the person and are never reset.';

create index cohort_memberships_user_idx on public.cohort_memberships (user_id);
create index cohort_memberships_cohort_status_idx on public.cohort_memberships (cohort_id, status);

create trigger cohort_memberships_set_updated_at
before update on public.cohort_memberships
for each row execute function private.set_updated_at();

create trigger cohort_memberships_forbid_delete
before delete on public.cohort_memberships
for each row execute function private.forbid_delete();

create table public.membership_status_events (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.cohort_memberships (id),
  from_status public.membership_status,
  to_status public.membership_status not null,
  reason text,
  actor_id uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

create index membership_status_events_membership_idx
  on public.membership_status_events (membership_id, created_at);

create trigger membership_status_events_forbid_change
before update or delete on public.membership_status_events
for each row execute function private.forbid_change();

create function private.guard_membership()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if (new.cohort_id, new.user_id, new.application_id) is distinct from (old.cohort_id, old.user_id, old.application_id) then
      raise exception 'Membership identity fields are immutable';
    end if;

    if old.status = 'graduated' and new.status <> 'graduated' then
      raise exception 'Graduated memberships cannot change status';
    end if;

    if new.status = 'graduated' and old.status <> 'graduated' then
      perform private.assert_decision_resolved('D12');
    end if;
  end if;

  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.membership_status_events (membership_id, from_status, to_status, reason, actor_id)
    values (
      new.id,
      case when tg_op = 'UPDATE' then old.status end,
      new.status,
      nullif(current_setting('app.status_reason', true), ''),
      (select auth.uid())
    );
  end if;

  return new;
end;
$$;

create trigger cohort_memberships_guard
after insert or update on public.cohort_memberships
for each row execute function private.guard_membership();

-- ---------------------------------------------------------------------------
-- Membership helpers
-- ---------------------------------------------------------------------------

create function private.is_cohort_member(p_cohort_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cohort_memberships m
    where m.cohort_id = p_cohort_id
      and m.user_id = (select auth.uid())
      and m.status in ('active', 'paused', 'graduated')
  );
$$;

create function private.owns_membership(p_membership_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.cohort_memberships m
    where m.id = p_membership_id and m.user_id = (select auth.uid())
  );
$$;

-- ---------------------------------------------------------------------------
-- Track trials, preferences and placements
-- ---------------------------------------------------------------------------

create table public.track_trials (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.cohort_memberships (id),
  track_id uuid not null references public.tracks (id),
  evidence_url text check (char_length(evidence_url) <= 2048),
  notes text check (char_length(notes) <= 5000),
  submitted_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint track_trials_membership_track_key unique (membership_id, track_id)
);

create table public.track_preferences (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.cohort_memberships (id),
  track_id uuid not null references public.tracks (id),
  preference_rank smallint not null check (preference_rank between 1 and 4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint track_preferences_track_key unique (membership_id, track_id),
  constraint track_preferences_rank_key unique (membership_id, preference_rank)
);

create trigger track_preferences_set_updated_at
before update on public.track_preferences
for each row execute function private.set_updated_at();

create type public.placement_status as enum ('active', 'ended');

create table public.track_placements (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null,
  cohort_id uuid not null,
  cohort_track_id uuid not null,
  status public.placement_status not null default 'active',
  readiness_summary text,
  decision_reason text not null check (char_length(decision_reason) between 1 and 2000),
  decided_by uuid not null references public.profiles (id),
  previous_placement_id uuid references public.track_placements (id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text,
  created_at timestamptz not null default now(),
  constraint track_placements_membership_fkey
    foreign key (membership_id, cohort_id) references public.cohort_memberships (id, cohort_id),
  constraint track_placements_cohort_track_fkey
    foreign key (cohort_track_id, cohort_id) references public.cohort_tracks (id, cohort_id),
  constraint track_placements_end_check
    check ((status = 'ended') = (ended_at is not null and end_reason is not null))
);

comment on table public.track_placements is
  'Primary track history. Exactly one active placement per membership; a transfer ends the old row and inserts a new one.';

create unique index track_placements_one_active_idx
  on public.track_placements (membership_id)
  where status = 'active';
create index track_placements_cohort_track_idx
  on public.track_placements (cohort_track_id)
  where status = 'active';
create index track_placements_membership_history_idx
  on public.track_placements (membership_id, started_at);

create function private.guard_track_placement()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Placement history cannot be deleted';
  end if;

  if old.status = 'ended'
     or (new.membership_id, new.cohort_id, new.cohort_track_id, new.decided_by, new.decision_reason, new.started_at)
        is distinct from
        (old.membership_id, old.cohort_id, old.cohort_track_id, old.decided_by, old.decision_reason, old.started_at) then
    raise exception 'Placements are history; only ending an active placement is allowed';
  end if;

  return new;
end;
$$;

create trigger track_placements_guard
before update or delete on public.track_placements
for each row execute function private.guard_track_placement();

create function private.active_placement(p_membership_id uuid)
returns public.track_placements
language sql
stable
security definer
set search_path = ''
as $$
  select * from public.track_placements
  where membership_id = p_membership_id and status = 'active';
$$;

-- ---------------------------------------------------------------------------
-- Commands
-- ---------------------------------------------------------------------------

create function public.decide_application(
  p_application_id uuid,
  p_status public.application_status,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.applications;
  v_actor uuid;
  v_membership_id uuid;
begin
  select * into v_application from public.applications where id = p_application_id for update;

  if v_application.id is null then
    raise exception 'Application % not found', p_application_id;
  end if;

  v_actor := private.require_role(
    array['governance', 'curriculum_lead']::public.app_role[], v_application.cohort_id
  );

  if v_actor = v_application.applicant_id then
    raise exception 'Separation of duties: applicants cannot decide their own application'
      using errcode = '42501';
  end if;

  if p_status not in ('under_review', 'needs_information', 'accepted', 'declined') then
    raise exception 'Unsupported decision %', p_status;
  end if;

  if v_application.status not in ('submitted', 'under_review') then
    raise exception 'Application is % and cannot be decided', v_application.status;
  end if;

  update public.applications
  set status = p_status,
      decision_reason = p_reason,
      decided_by = case when p_status in ('accepted', 'declined') then v_actor end,
      decided_at = case when p_status in ('accepted', 'declined') then now() end
  where id = p_application_id;

  if p_status = 'accepted' then
    insert into public.cohort_memberships (cohort_id, user_id, application_id, academic_year)
    values (v_application.cohort_id, v_application.applicant_id, v_application.id, v_application.academic_year)
    returning id into v_membership_id;
  end if;

  perform private.record_audit(
    'admission.application.' || p_status::text, 'applications', p_application_id,
    v_application.cohort_id, p_reason
  );

  return v_membership_id;
end;
$$;

create function public.set_membership_status(
  p_membership_id uuid,
  p_status public.membership_status,
  p_reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.cohort_memberships;
begin
  select * into v_membership from public.cohort_memberships where id = p_membership_id for update;

  if v_membership.id is null then
    raise exception 'Membership % not found', p_membership_id;
  end if;

  perform private.require_role(array['governance', 'curriculum_lead']::public.app_role[], v_membership.cohort_id);

  if p_status = 'graduated' then
    raise exception 'Use complete_graduation to graduate a member';
  end if;

  if p_reason is null or char_length(p_reason) = 0 then
    raise exception 'A reason is required to change membership status';
  end if;

  perform set_config('app.status_reason', p_reason, true);

  update public.cohort_memberships set status = p_status where id = p_membership_id;

  perform private.record_audit(
    'membership.status.' || p_status::text, 'cohort_memberships', p_membership_id,
    v_membership.cohort_id, p_reason
  );
end;
$$;

-- Places a member in a primary track, or transfers them while preserving history.
create function public.place_in_track(
  p_membership_id uuid,
  p_cohort_track_id uuid,
  p_reason text,
  p_readiness_summary text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.cohort_memberships;
  v_cohort_track public.cohort_tracks;
  v_current public.track_placements;
  v_actor uuid;
  v_active_count integer;
  v_day integer;
  v_id uuid;
begin
  select * into v_membership from public.cohort_memberships where id = p_membership_id for update;
  select * into v_cohort_track from public.cohort_tracks where id = p_cohort_track_id for update;

  if v_membership.id is null or v_cohort_track.id is null then
    raise exception 'Membership or cohort track not found';
  end if;

  if v_membership.cohort_id <> v_cohort_track.cohort_id then
    raise exception 'The track offering belongs to a different cohort';
  end if;

  if v_membership.status <> 'active' then
    raise exception 'Only active members can be placed';
  end if;

  v_actor := private.require_role(
    array['governance', 'curriculum_lead', 'track_lead']::public.app_role[],
    v_cohort_track.cohort_id, v_cohort_track.track_id, v_cohort_track.id
  );

  if v_cohort_track.status <> 'open' then
    raise exception 'Track offering is %; choose an alternative or bridge plan', v_cohort_track.status;
  end if;

  select count(*) into v_active_count
  from public.track_placements
  where cohort_track_id = p_cohort_track_id and status = 'active';

  if v_cohort_track.capacity is not null and v_active_count >= v_cohort_track.capacity then
    raise exception 'Track offering is full; choose an alternative or bridge plan';
  end if;

  v_current := private.active_placement(p_membership_id);

  if v_current.id is not null then
    if v_current.cohort_track_id = p_cohort_track_id then
      raise exception 'Member is already placed in this track';
    end if;

    -- Supported transfers close on programme day 49; later moves need governance.
    v_day := private.programme_day(v_membership.cohort_id);
    if v_day is not null and v_day > 49
       and not private.has_role(array['governance']::public.app_role[], v_membership.cohort_id) then
      raise exception 'The supported transfer window closed on day 49; governance approval is required';
    end if;

    update public.track_placements
    set status = 'ended', ended_at = now(), end_reason = p_reason
    where id = v_current.id;
  end if;

  insert into public.track_placements (
    membership_id, cohort_id, cohort_track_id, readiness_summary, decision_reason,
    decided_by, previous_placement_id
  )
  values (
    p_membership_id, v_membership.cohort_id, p_cohort_track_id, p_readiness_summary, p_reason,
    v_actor, v_current.id
  )
  returning id into v_id;

  perform private.record_audit(
    case when v_current.id is null then 'placement.track.assigned' else 'placement.track.transferred' end,
    'track_placements', v_id, v_membership.cohort_id, p_reason
  );

  return v_id;
end;
$$;

grant execute on function public.decide_application(uuid, public.application_status, text) to authenticated;
grant execute on function public.set_membership_status(uuid, public.membership_status, text) to authenticated;
grant execute on function public.place_in_track(uuid, uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.cohort_memberships enable row level security;
alter table public.membership_status_events enable row level security;
alter table public.track_trials enable row level security;
alter table public.track_preferences enable row level security;
alter table public.track_placements enable row level security;

create policy "memberships: members read own"
on public.cohort_memberships for select to authenticated
using (user_id = (select auth.uid()));

create policy "memberships: programme staff read scoped"
on public.cohort_memberships for select to authenticated
using (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id));

create policy "memberships: track leads read placed members"
on public.cohort_memberships for select to authenticated
using (
  exists (
    select 1
    from public.track_placements p
    join public.cohort_tracks ct on ct.id = p.cohort_track_id
    where p.membership_id = cohort_memberships.id
      and p.status = 'active'
      and private.has_role(array['track_lead']::public.app_role[], ct.cohort_id, ct.track_id, ct.id)
  )
);

create policy "membership events: members read own"
on public.membership_status_events for select to authenticated
using (private.owns_membership(membership_id));

create policy "membership events: programme staff read scoped"
on public.membership_status_events for select to authenticated
using (
  exists (
    select 1 from public.cohort_memberships m
    where m.id = membership_id
      and private.has_role(array['governance', 'curriculum_lead']::public.app_role[], m.cohort_id)
  )
);

create policy "track trials: members manage own"
on public.track_trials for all to authenticated
using (private.owns_membership(membership_id))
with check (private.owns_membership(membership_id));

create policy "track preferences: members manage own"
on public.track_preferences for all to authenticated
using (private.owns_membership(membership_id))
with check (private.owns_membership(membership_id));

create policy "track trials: placement staff read"
on public.track_trials for select to authenticated
using (
  exists (
    select 1 from public.cohort_memberships m
    where m.id = membership_id
      and private.has_role(
        array['governance', 'curriculum_lead', 'track_lead']::public.app_role[], m.cohort_id, track_id
      )
  )
);

create policy "track preferences: placement staff read"
on public.track_preferences for select to authenticated
using (
  exists (
    select 1 from public.cohort_memberships m
    where m.id = membership_id
      and private.has_role(
        array['governance', 'curriculum_lead', 'track_lead']::public.app_role[], m.cohort_id, track_id
      )
  )
);

create policy "placements: members read own"
on public.track_placements for select to authenticated
using (private.owns_membership(membership_id));

create policy "placements: placement staff read scoped"
on public.track_placements for select to authenticated
using (
  exists (
    select 1 from public.cohort_tracks ct
    where ct.id = cohort_track_id
      and private.has_role(
        array['governance', 'curriculum_lead', 'track_lead']::public.app_role[],
        ct.cohort_id, ct.track_id, ct.id
      )
  )
);

-- Member-facing reads for cohort tables defined in the cohorts migration.
create policy "cohorts: members read own cohort"
on public.cohorts for select to authenticated
using (private.is_cohort_member(id));

create policy "calendar pauses: members read approved pauses"
on public.cohort_calendar_pauses for select to authenticated
using (
  exists (
    select 1 from public.cohort_calendar_versions v
    where v.id = calendar_version_id
      and v.status = 'approved'
      and private.is_cohort_member(v.cohort_id)
  )
);

create policy "phases: members read own cohort phases"
on public.cohort_phases for select to authenticated
using (private.is_cohort_member(cohort_id));

create policy "days: members read own cohort days"
on public.cohort_days for select to authenticated
using (private.is_cohort_member(cohort_id));

create policy "cohort tracks: members read own cohort tracks"
on public.cohort_tracks for select to authenticated
using (private.is_cohort_member(cohort_id));

-- Basic profiles are visible to cohort peers and between staff and members.
create function private.can_see_profile(p_profile_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_profile_id = (select auth.uid())
    or private.holds_any_role(enum_range(null::public.app_role))
    or exists (
      select 1 from public.role_grants g
      where g.user_id = p_profile_id
        and g.status = 'active'
        and g.valid_from <= now()
        and (g.valid_until is null or g.valid_until > now())
    )
    or exists (
      select 1
      from public.cohort_memberships mine
      join public.cohort_memberships theirs on theirs.cohort_id = mine.cohort_id
      where mine.user_id = (select auth.uid())
        and theirs.user_id = p_profile_id
        and mine.status in ('active', 'paused', 'graduated')
        and theirs.status in ('active', 'paused', 'graduated')
    );
$$;

create policy "profiles: cohort peers and staff read basic profiles"
on public.profiles for select to authenticated
using (private.can_see_profile(id));

grant execute on all functions in schema private to authenticated, service_role;
