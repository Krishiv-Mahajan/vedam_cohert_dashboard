-- Learning: sessions and logistics, versioned missions, learning evidence and
-- reviews, diagnostics, readiness pathways and deadline extensions.
-- Nothing in this domain can create XP or VC; learning acceptance changes
-- learning progress only.

create type public.content_audience as enum ('public', 'cohort', 'internal');

-- ---------------------------------------------------------------------------
-- Sessions
-- ---------------------------------------------------------------------------

create type public.session_status as enum (
  'draft', 'proposed', 'scheduled', 'delivered', 'cancelled'
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id),
  code text not null check (code ~ '^S[0-9]{2,3}$'),
  sequence integer not null check (sequence > 0),
  day_number integer not null,
  track_id uuid references public.tracks (id),
  title text not null check (char_length(title) between 1 and 300),
  objectives text,
  audience public.content_audience not null default 'cohort',
  status public.session_status not null default 'draft',
  scheduled_start timestamptz,
  scheduled_end timestamptz,
  location_label text check (char_length(location_label) <= 300),
  async_alternative_url text check (char_length(async_alternative_url) <= 2048),
  change_reason text,
  published_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sessions_code_key unique (cohort_id, code),
  constraint sessions_sequence_key unique (cohort_id, sequence),
  constraint sessions_day_fkey
    foreign key (cohort_id, day_number) references public.cohort_days (cohort_id, day_number),
  constraint sessions_track_fkey
    foreign key (cohort_id, track_id) references public.cohort_tracks (cohort_id, track_id),
  constraint sessions_time_check
    check (scheduled_end is null or scheduled_start is null or scheduled_end > scheduled_start),
  constraint sessions_scheduled_check
    check (status not in ('scheduled', 'delivered') or (scheduled_start is not null and scheduled_end is not null)),
  constraint sessions_published_check
    check (status = 'draft' or published_at is not null)
);

create index sessions_cohort_day_idx on public.sessions (cohort_id, day_number);

create trigger sessions_set_updated_at
before update on public.sessions
for each row execute function private.set_updated_at();

create trigger sessions_forbid_delete
before delete on public.sessions
for each row execute function private.forbid_delete();

create trigger sessions_audit
after update of status, scheduled_start, scheduled_end on public.sessions
for each row execute function private.audit_row_change();

create type public.speaker_kind as enum ('internal', 'external');
create type public.speaker_status as enum ('proposed', 'confirmed', 'cancelled');

create table public.session_speakers (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id),
  display_name text not null check (char_length(display_name) between 1 and 200),
  kind public.speaker_kind not null,
  status public.speaker_status not null default 'proposed',
  public_bio text check (char_length(public_bio) <= 2000),
  is_backup boolean not null default false,
  confirmed_by uuid references public.profiles (id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint session_speakers_confirmation_check
    check ((status = 'confirmed') = (confirmed_by is not null and confirmed_at is not null))
);

create index session_speakers_session_idx on public.session_speakers (session_id);

create trigger session_speakers_set_updated_at
before update on public.session_speakers
for each row execute function private.set_updated_at();

-- Private delivery records: never exposed on student or public pages.
create table public.session_logistics (
  session_id uuid primary key references public.sessions (id),
  venue_details text,
  av_requirements text,
  accessibility_notes text,
  travel_notes text,
  speaker_contact text,
  payment_notes text,
  backup_practical text,
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger session_logistics_set_updated_at
before update on public.session_logistics
for each row execute function private.set_updated_at();

create table public.session_resources (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id),
  title text not null check (char_length(title) between 1 and 300),
  url text check (char_length(url) <= 2048),
  storage_path text check (char_length(storage_path) <= 1024),
  audience public.content_audience not null default 'cohort',
  is_recording boolean not null default false,
  recording_consent_confirmed_by uuid references public.profiles (id),
  published_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint session_resources_location_check check (num_nonnulls(url, storage_path) = 1),
  constraint session_resources_recording_consent_check
    check (not is_recording or published_at is null or recording_consent_confirmed_by is not null)
);

create index session_resources_session_idx on public.session_resources (session_id);

create type public.attendance_status as enum ('present', 'absent', 'excused', 'async_completed');

create table public.session_attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id),
  membership_id uuid not null references public.cohort_memberships (id),
  status public.attendance_status not null,
  recorded_by uuid not null references public.profiles (id),
  recorded_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint session_attendance_key unique (session_id, membership_id)
);

create index session_attendance_membership_idx on public.session_attendance (membership_id);

comment on table public.session_attendance is
  'Attendance is learning evidence only. It never contributes to contribution XP, VC or rank.';

create trigger session_attendance_set_updated_at
before update on public.session_attendance
for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------------
-- Missions
-- ---------------------------------------------------------------------------

create type public.mission_kind as enum ('required', 'elective', 'catch_up');
create type public.mission_version_status as enum (
  'draft', 'in_review', 'published', 'superseded', 'withdrawn'
);
create type public.mission_difficulty as enum ('foundation', 'standard', 'stretch');

create table public.missions (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id),
  code text not null check (char_length(code) between 1 and 40),
  day_number integer not null,
  track_id uuid references public.tracks (id),
  session_id uuid references public.sessions (id),
  kind public.mission_kind not null default 'required',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint missions_code_key unique (cohort_id, code),
  constraint missions_day_fkey
    foreign key (cohort_id, day_number) references public.cohort_days (cohort_id, day_number),
  constraint missions_track_fkey
    foreign key (cohort_id, track_id) references public.cohort_tracks (cohort_id, track_id)
);

comment on column public.missions.track_id is
  'Null for missions common to every track; otherwise only members placed in this track see it.';

create index missions_cohort_day_idx on public.missions (cohort_id, day_number);

create trigger missions_set_updated_at
before update on public.missions
for each row execute function private.set_updated_at();

create trigger missions_forbid_delete
before delete on public.missions
for each row execute function private.forbid_delete();

create table public.mission_versions (
  id uuid primary key default gen_random_uuid(),
  mission_id uuid not null references public.missions (id),
  version_number integer not null check (version_number > 0),
  status public.mission_version_status not null default 'draft',
  title text not null check (char_length(title) between 1 and 300),
  objective text,
  build_target text,
  failure_case text,
  evidence_requirements text,
  starter_url text check (char_length(starter_url) <= 2048),
  difficulty public.mission_difficulty not null default 'standard',
  estimated_minutes integer check (estimated_minutes between 0 and 1440),
  due_day_number integer check (due_day_number > 0),
  change_reason text,
  drafted_by uuid not null references public.profiles (id),
  published_by uuid references public.profiles (id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint mission_versions_number_key unique (mission_id, version_number),
  constraint mission_versions_published_content_check
    check (
      status not in ('published', 'superseded')
      or (objective is not null and evidence_requirements is not null
          and published_by is not null and published_at is not null)
    )
);

create unique index mission_versions_one_published_idx
  on public.mission_versions (mission_id)
  where status = 'published';

create trigger mission_versions_set_updated_at
before update on public.mission_versions
for each row execute function private.set_updated_at();

create trigger mission_versions_forbid_delete
before delete on public.mission_versions
for each row execute function private.forbid_delete();

create function private.guard_mission_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('published', 'superseded', 'withdrawn') then
    if (to_jsonb(new) - array['status', 'updated_at'])
       is distinct from (to_jsonb(old) - array['status', 'updated_at'])
       or not (old.status = 'published' and new.status in ('superseded', 'withdrawn')) then
      raise exception 'Published mission versions are immutable; draft a new version';
    end if;
  end if;

  if private.is_api_write() and new.status = 'published' and old.status <> 'published' then
    raise exception 'Use publish_mission_version to publish';
  end if;

  return new;
end;
$$;

create trigger mission_versions_guard
before update on public.mission_versions
for each row execute function private.guard_mission_version();

create table public.mission_prerequisites (
  mission_id uuid not null references public.missions (id),
  prerequisite_mission_id uuid not null references public.missions (id),
  created_at timestamptz not null default now(),
  primary key (mission_id, prerequisite_mission_id),
  constraint mission_prerequisites_not_self_check check (mission_id <> prerequisite_mission_id)
);

create function private.guard_mission_prerequisite()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select cohort_id from public.missions where id = new.mission_id)
     <> (select cohort_id from public.missions where id = new.prerequisite_mission_id) then
    raise exception 'Prerequisites must belong to the same cohort';
  end if;
  return new;
end;
$$;

create trigger mission_prerequisites_guard
before insert or update on public.mission_prerequisites
for each row execute function private.guard_mission_prerequisite();

create function private.can_author_mission(p_mission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.missions m
    where m.id = p_mission_id
      and (
        private.has_role(array['governance', 'curriculum_lead']::public.app_role[], m.cohort_id)
        or (m.track_id is not null
            and private.has_role(array['track_lead']::public.app_role[], m.cohort_id, m.track_id))
      )
  );
$$;

create function public.publish_mission_version(p_version_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.mission_versions;
  v_mission public.missions;
  v_actor uuid := (select auth.uid());
begin
  select * into v_version from public.mission_versions where id = p_version_id for update;

  if v_version.id is null or v_version.status not in ('draft', 'in_review') then
    raise exception 'Mission version % is not awaiting publication', p_version_id;
  end if;

  select * into v_mission from public.missions where id = v_version.mission_id for update;

  if not private.can_author_mission(v_mission.id) then
    raise exception 'Not authorized to publish this mission' using errcode = '42501';
  end if;

  if v_version.objective is null or v_version.evidence_requirements is null then
    raise exception 'A published mission needs an objective and evidence requirement';
  end if;

  if exists (
    select 1
    from public.mission_prerequisites mp
    where mp.mission_id = v_mission.id
      and not exists (
        select 1 from public.mission_versions pv
        where pv.mission_id = mp.prerequisite_mission_id and pv.status = 'published'
      )
  ) then
    raise exception 'All prerequisite missions must be published first';
  end if;

  update public.mission_versions
  set status = 'superseded'
  where mission_id = v_mission.id and status = 'published';

  update public.mission_versions
  set status = 'published', published_by = v_actor, published_at = now()
  where id = p_version_id;

  perform private.record_audit(
    'learning.mission.published', 'mission_versions', p_version_id, v_mission.cohort_id,
    v_version.change_reason
  );
end;
$$;

grant execute on function public.publish_mission_version(uuid) to authenticated;

-- Tracks the current user is actively placed in, per cohort.
create function private.member_can_see_mission(p_mission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.missions mi
    join public.cohort_memberships m
      on m.cohort_id = mi.cohort_id
     and m.user_id = (select auth.uid())
     and m.status in ('active', 'paused', 'graduated')
    left join public.track_placements tp on tp.membership_id = m.id and tp.status = 'active'
    left join public.cohort_tracks ct on ct.id = tp.cohort_track_id
    where mi.id = p_mission_id
      and (mi.track_id is null or mi.track_id = ct.track_id)
  );
$$;

-- ---------------------------------------------------------------------------
-- Deadline extensions
-- ---------------------------------------------------------------------------

create table public.deadline_extensions (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.cohort_memberships (id),
  mission_id uuid not null references public.missions (id),
  extended_due_at timestamptz not null,
  visible_reason text not null default 'Approved extension' check (char_length(visible_reason) <= 300),
  support_case_id uuid references public.support_cases (id),
  granted_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references public.profiles (id),
  constraint deadline_extensions_revocation_check check ((revoked_at is null) = (revoked_by is null))
);

comment on table public.deadline_extensions is
  'Shows only the accommodation needed on learning pages. The linked support case content stays restricted.';

create unique index deadline_extensions_active_idx
  on public.deadline_extensions (membership_id, mission_id)
  where revoked_at is null;

create trigger deadline_extensions_forbid_delete
before delete on public.deadline_extensions
for each row execute function private.forbid_delete();

create function public.grant_deadline_extension(
  p_membership_id uuid,
  p_mission_id uuid,
  p_extended_due_at timestamptz,
  p_support_case_id uuid default null,
  p_visible_reason text default 'Approved extension'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.cohort_memberships;
  v_id uuid;
begin
  select * into v_membership from public.cohort_memberships where id = p_membership_id;

  if v_membership.id is null then
    raise exception 'Membership % not found', p_membership_id;
  end if;

  if not (
    private.has_role(array['governance', 'curriculum_lead']::public.app_role[], v_membership.cohort_id)
    or (p_support_case_id is not null and private.is_case_assignee(p_support_case_id))
  ) then
    raise exception 'Not authorized to grant this extension' using errcode = '42501';
  end if;

  if p_support_case_id is not null and not exists (
    select 1 from public.support_cases c
    where c.id = p_support_case_id and c.requester_id = v_membership.user_id
  ) then
    raise exception 'The support case belongs to a different member';
  end if;

  update public.deadline_extensions
  set revoked_at = now(), revoked_by = (select auth.uid())
  where membership_id = p_membership_id and mission_id = p_mission_id and revoked_at is null;

  insert into public.deadline_extensions (
    membership_id, mission_id, extended_due_at, visible_reason, support_case_id, granted_by
  )
  values (
    p_membership_id, p_mission_id, p_extended_due_at, p_visible_reason, p_support_case_id,
    (select auth.uid())
  )
  returning id into v_id;

  perform private.record_audit(
    'learning.deadline.extended', 'deadline_extensions', v_id, v_membership.cohort_id
  );

  return v_id;
end;
$$;

grant execute on function public.grant_deadline_extension(uuid, uuid, timestamptz, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Learning evidence
-- ---------------------------------------------------------------------------

create type public.learning_submission_status as enum (
  'draft', 'submitted', 'changes_requested', 'accepted', 'withdrawn'
);
create type public.submission_version_status as enum ('draft', 'submitted');
create type public.learning_review_decision as enum ('accepted', 'changes_requested');

create table public.learning_submissions (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.cohort_memberships (id),
  mission_id uuid not null references public.missions (id),
  status public.learning_submission_status not null default 'draft',
  current_version_number integer,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint learning_submissions_key unique (membership_id, mission_id),
  constraint learning_submissions_accepted_check
    check ((status = 'accepted') = (accepted_at is not null))
);

create index learning_submissions_mission_status_idx on public.learning_submissions (mission_id, status);

create trigger learning_submissions_set_updated_at
before update on public.learning_submissions
for each row execute function private.set_updated_at();

create trigger learning_submissions_forbid_delete
before delete on public.learning_submissions
for each row execute function private.forbid_delete();

create function private.guard_learning_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'Submissions start as drafts';
    end if;

    if not exists (
      select 1
      from public.missions mi
      join public.cohort_memberships m on m.id = new.membership_id and m.cohort_id = mi.cohort_id
      left join public.track_placements tp on tp.membership_id = m.id and tp.status = 'active'
      left join public.cohort_tracks ct on ct.id = tp.cohort_track_id
      where mi.id = new.mission_id
        and m.status = 'active'
        and (mi.track_id is null or mi.track_id = ct.track_id)
    ) then
      raise exception 'This mission is not assigned to the member';
    end if;
    return new;
  end if;

  if (new.membership_id, new.mission_id) is distinct from (old.membership_id, old.mission_id) then
    raise exception 'Submission ownership cannot change';
  end if;

  if private.is_api_write()
     and (new.status, new.current_version_number, new.accepted_at)
         is distinct from (old.status, old.current_version_number, old.accepted_at)
     and not (old.status in ('draft', 'submitted', 'changes_requested') and new.status = 'withdrawn'
              and (new.current_version_number, new.accepted_at) is not distinct from (old.current_version_number, old.accepted_at)) then
    raise exception 'Submission status changes through versions and reviews';
  end if;

  return new;
end;
$$;

create trigger learning_submissions_guard
before insert or update on public.learning_submissions
for each row execute function private.guard_learning_submission();

create table public.learning_submission_versions (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.learning_submissions (id),
  version_number integer not null check (version_number > 0),
  mission_version_id uuid references public.mission_versions (id),
  status public.submission_version_status not null default 'draft',
  explanation text check (char_length(explanation) <= 20000),
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  test_evidence text check (char_length(test_evidence) <= 20000),
  evidence_paths text[] not null default '{}',
  includes_private_repository boolean not null default false,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint learning_submission_versions_number_key unique (submission_id, version_number),
  constraint learning_submission_versions_submitted_check
    check ((status = 'submitted') = (submitted_at is not null and mission_version_id is not null))
);

comment on column public.learning_submission_versions.includes_private_repository is
  'Private repository evidence stays restricted and is never copied to public showcases.';

create unique index learning_submission_versions_one_draft_idx
  on public.learning_submission_versions (submission_id)
  where status = 'draft';

create trigger learning_submission_versions_set_updated_at
before update on public.learning_submission_versions
for each row execute function private.set_updated_at();

create trigger learning_submission_versions_forbid_delete
before delete on public.learning_submission_versions
for each row execute function private.forbid_delete();

create function private.guard_submission_version()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_submission public.learning_submissions;
  v_latest integer;
begin
  select * into v_submission from public.learning_submissions where id = new.submission_id for update;

  if tg_op = 'INSERT' then
    if v_submission.status not in ('draft', 'changes_requested') then
      raise exception 'A new version can only follow a draft or a change request';
    end if;

    select coalesce(max(version_number), 0) into v_latest
    from public.learning_submission_versions where submission_id = new.submission_id;

    if new.version_number <> v_latest + 1 then
      raise exception 'Version numbers must be sequential (expected %)', v_latest + 1;
    end if;

    if new.status <> 'draft' then
      raise exception 'Versions start as drafts';
    end if;

    return new;
  end if;

  if old.status = 'submitted' then
    raise exception 'Submitted evidence is immutable; submit a revision';
  end if;

  if new.submission_id <> old.submission_id or new.version_number <> old.version_number then
    raise exception 'Version identity cannot change';
  end if;

  if new.status = 'submitted' then
    select pv.id into new.mission_version_id
    from public.mission_versions pv
    where pv.mission_id = v_submission.mission_id and pv.status = 'published';

    if new.mission_version_id is null then
      raise exception 'The mission has no published version to submit against';
    end if;

    new.submitted_at := now();

    update public.learning_submissions
    set status = 'submitted', current_version_number = new.version_number
    where id = new.submission_id;
  end if;

  return new;
end;
$$;

create trigger learning_submission_versions_guard
before insert or update on public.learning_submission_versions
for each row execute function private.guard_submission_version();

create table public.learning_reviews (
  id uuid primary key default gen_random_uuid(),
  submission_version_id uuid not null references public.learning_submission_versions (id),
  reviewer_id uuid not null references public.profiles (id),
  decision public.learning_review_decision not null,
  feedback text not null check (char_length(feedback) between 1 and 20000),
  created_at timestamptz not null default now()
);

create index learning_reviews_version_idx on public.learning_reviews (submission_version_id, created_at);

create trigger learning_reviews_forbid_change
before update or delete on public.learning_reviews
for each row execute function private.forbid_change();

-- Rejects stale reviews and moves the submission to its next state.
create function private.apply_learning_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.learning_submission_versions;
  v_submission public.learning_submissions;
  v_member_user uuid;
begin
  select * into v_version from public.learning_submission_versions where id = new.submission_version_id;
  select * into v_submission from public.learning_submissions where id = v_version.submission_id for update;
  select user_id into v_member_user from public.cohort_memberships where id = v_submission.membership_id;

  if v_member_user = new.reviewer_id then
    raise exception 'Learners cannot review their own evidence';
  end if;

  if new.reviewer_id <> (select auth.uid()) or not private.can_supervise_membership(v_submission.membership_id) then
    raise exception 'Only an assigned mentor or lead can review this submission' using errcode = '42501';
  end if;

  if v_version.status <> 'submitted'
     or v_submission.status <> 'submitted'
     or v_submission.current_version_number <> v_version.version_number then
    raise exception 'Stale review: version % is not the current submitted version', v_version.version_number;
  end if;

  update public.learning_submissions
  set status = new.decision::text::public.learning_submission_status,
      accepted_at = case when new.decision = 'accepted' then now() end
  where id = v_submission.id;

  return new;
end;
$$;

create trigger learning_reviews_apply
before insert on public.learning_reviews
for each row execute function private.apply_learning_review();

-- ---------------------------------------------------------------------------
-- Diagnostics and readiness pathways
-- ---------------------------------------------------------------------------

create type public.diagnostic_status as enum ('draft', 'submitted', 'assessed');
create type public.readiness_pathway as enum ('foundation', 'accelerated');

create table public.diagnostic_attempts (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.cohort_memberships (id),
  attempt_number integer not null check (attempt_number > 0),
  status public.diagnostic_status not null default 'draft',
  git_evidence text,
  code_evidence text,
  debugging_evidence text,
  submitted_at timestamptz,
  recommended_pathway public.readiness_pathway,
  feedback text,
  reattempt_plan text,
  assessed_by uuid references public.profiles (id),
  assessed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint diagnostic_attempts_number_key unique (membership_id, attempt_number),
  constraint diagnostic_attempts_assessed_check
    check ((status = 'assessed') = (assessed_by is not null and assessed_at is not null and recommended_pathway is not null))
);

create trigger diagnostic_attempts_set_updated_at
before update on public.diagnostic_attempts
for each row execute function private.set_updated_at();

create trigger diagnostic_attempts_forbid_delete
before delete on public.diagnostic_attempts
for each row execute function private.forbid_delete();

create function private.guard_diagnostic_attempt()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if private.is_api_write() and private.owns_membership(new.membership_id)
     and not private.can_supervise_membership(new.membership_id) then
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

create trigger diagnostic_attempts_guard
before insert or update on public.diagnostic_attempts
for each row execute function private.guard_diagnostic_attempt();

create table public.pathway_assignments (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null references public.cohort_memberships (id),
  pathway public.readiness_pathway not null,
  reason text not null check (char_length(reason) between 1 and 2000),
  diagnostic_attempt_id uuid references public.diagnostic_attempts (id),
  assigned_by uuid not null references public.profiles (id),
  started_at timestamptz not null default now(),
  ended_at timestamptz
);

comment on table public.pathway_assignments is
  'Readiness route history. Readiness can override academic year; low readiness triggers support, never automatic exclusion.';

create unique index pathway_assignments_one_active_idx
  on public.pathway_assignments (membership_id)
  where ended_at is null;

create trigger pathway_assignments_forbid_delete
before delete on public.pathway_assignments
for each row execute function private.forbid_delete();

create function public.assign_pathway(
  p_membership_id uuid,
  p_pathway public.readiness_pathway,
  p_reason text,
  p_diagnostic_attempt_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.cohort_memberships;
  v_actor uuid;
  v_id uuid;
begin
  select * into v_membership from public.cohort_memberships where id = p_membership_id;

  if v_membership.id is null then
    raise exception 'Membership % not found', p_membership_id;
  end if;

  v_actor := private.require_role(array['governance', 'curriculum_lead']::public.app_role[], v_membership.cohort_id);

  if v_actor = v_membership.user_id then
    raise exception 'Learners cannot assign their own pathway';
  end if;

  update public.pathway_assignments
  set ended_at = now()
  where membership_id = p_membership_id and ended_at is null;

  insert into public.pathway_assignments (membership_id, pathway, reason, diagnostic_attempt_id, assigned_by)
  values (p_membership_id, p_pathway, p_reason, p_diagnostic_attempt_id, v_actor)
  returning id into v_id;

  perform private.record_audit(
    'learning.pathway.assigned', 'pathway_assignments', v_id, v_membership.cohort_id, p_reason
  );

  return v_id;
end;
$$;

grant execute on function public.assign_pathway(uuid, public.readiness_pathway, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Cohort launch validation
-- ---------------------------------------------------------------------------

create function private.validate_cohort_launch()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_sessions integer;
begin
  if new.status in ('scheduled', 'active') and old.status = 'draft' then
    select count(*) into v_sessions from public.sessions where cohort_id = new.id;

    if v_sessions <> new.planned_sessions then
      raise exception 'Cohort % has % sessions; % planned', new.code, v_sessions, new.planned_sessions;
    end if;
  end if;
  return new;
end;
$$;

create trigger cohorts_validate_launch
before update of status on public.cohorts
for each row execute function private.validate_cohort_launch();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.sessions enable row level security;
alter table public.session_speakers enable row level security;
alter table public.session_logistics enable row level security;
alter table public.session_resources enable row level security;
alter table public.session_attendance enable row level security;
alter table public.missions enable row level security;
alter table public.mission_versions enable row level security;
alter table public.mission_prerequisites enable row level security;
alter table public.deadline_extensions enable row level security;
alter table public.learning_submissions enable row level security;
alter table public.learning_submission_versions enable row level security;
alter table public.learning_reviews enable row level security;
alter table public.diagnostic_attempts enable row level security;
alter table public.pathway_assignments enable row level security;

grant select on public.sessions, public.session_speakers, public.session_resources to anon;

create policy "sessions: public reads published public sessions"
on public.sessions for select to anon, authenticated
using (audience = 'public' and status in ('proposed', 'scheduled', 'delivered', 'cancelled'));

create policy "sessions: members read cohort sessions"
on public.sessions for select to authenticated
using (status <> 'draft' and audience <> 'internal' and private.is_cohort_member(cohort_id));

create policy "sessions: session staff manage"
on public.sessions for all to authenticated
using (private.has_role(array['governance', 'curriculum_lead', 'event_operations']::public.app_role[], cohort_id))
with check (private.has_role(array['governance', 'curriculum_lead', 'event_operations']::public.app_role[], cohort_id));

create policy "speakers: readers of visible sessions"
on public.session_speakers for select to anon, authenticated
using (
  status <> 'cancelled'
  and exists (
    select 1 from public.sessions s
    where s.id = session_id and s.status <> 'draft' and s.audience = 'public'
  )
);

create policy "speakers: members read cohort session speakers"
on public.session_speakers for select to authenticated
using (
  exists (
    select 1 from public.sessions s
    where s.id = session_id and s.status <> 'draft' and private.is_cohort_member(s.cohort_id)
  )
);

create policy "speakers: session staff manage"
on public.session_speakers for all to authenticated
using (
  exists (
    select 1 from public.sessions s
    where s.id = session_id
      and private.has_role(array['governance', 'curriculum_lead', 'event_operations']::public.app_role[], s.cohort_id)
  )
)
with check (
  exists (
    select 1 from public.sessions s
    where s.id = session_id
      and private.has_role(array['governance', 'curriculum_lead', 'event_operations']::public.app_role[], s.cohort_id)
  )
);

create policy "logistics: event operations manage private logistics"
on public.session_logistics for all to authenticated
using (
  exists (
    select 1 from public.sessions s
    where s.id = session_id
      and private.has_role(array['governance', 'event_operations']::public.app_role[], s.cohort_id)
  )
)
with check (
  exists (
    select 1 from public.sessions s
    where s.id = session_id
      and private.has_role(array['governance', 'event_operations']::public.app_role[], s.cohort_id)
  )
);

create policy "resources: public reads published public resources"
on public.session_resources for select to anon, authenticated
using (audience = 'public' and published_at is not null);

create policy "resources: members read published cohort resources"
on public.session_resources for select to authenticated
using (
  published_at is not null
  and audience = 'cohort'
  and exists (select 1 from public.sessions s where s.id = session_id and private.is_cohort_member(s.cohort_id))
);

create policy "resources: session staff manage"
on public.session_resources for all to authenticated
using (
  exists (
    select 1 from public.sessions s
    where s.id = session_id
      and private.has_role(array['governance', 'curriculum_lead', 'event_operations']::public.app_role[], s.cohort_id)
  )
)
with check (
  exists (
    select 1 from public.sessions s
    where s.id = session_id
      and private.has_role(array['governance', 'curriculum_lead', 'event_operations']::public.app_role[], s.cohort_id)
  )
);

create policy "attendance: members read own"
on public.session_attendance for select to authenticated
using (private.owns_membership(membership_id));

create policy "attendance: supervisors read"
on public.session_attendance for select to authenticated
using (private.can_supervise_membership(membership_id));

create policy "attendance: event operations and mentors record"
on public.session_attendance for all to authenticated
using (
  exists (
    select 1 from public.sessions s
    where s.id = session_id
      and (private.has_role(array['event_operations']::public.app_role[], s.cohort_id)
           or private.can_supervise_membership(membership_id))
  )
)
with check (
  recorded_by = (select auth.uid())
  and exists (
    select 1 from public.sessions s
    where s.id = session_id
      and (private.has_role(array['event_operations']::public.app_role[], s.cohort_id)
           or private.can_supervise_membership(membership_id))
  )
);

create policy "missions: members read relevant missions"
on public.missions for select to authenticated
using (private.member_can_see_mission(id));

create policy "missions: authors read and manage"
on public.missions for all to authenticated
using (
  private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id)
  or (track_id is not null and private.has_role(array['track_lead', 'mentor']::public.app_role[], cohort_id, track_id))
)
with check (
  private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id)
  or (track_id is not null and private.has_role(array['track_lead']::public.app_role[], cohort_id, track_id))
);

create policy "mission versions: members read published versions"
on public.mission_versions for select to authenticated
using (status in ('published', 'superseded') and private.member_can_see_mission(mission_id));

create policy "mission versions: mentors read published versions"
on public.mission_versions for select to authenticated
using (
  status in ('published', 'superseded')
  and private.holds_any_role(array['mentor', 'track_lead', 'curriculum_lead', 'governance']::public.app_role[])
);

create policy "mission versions: authors manage drafts"
on public.mission_versions for all to authenticated
using (private.can_author_mission(mission_id))
with check (private.can_author_mission(mission_id) and drafted_by = (select auth.uid()));

create policy "mission prerequisites: readers of the mission"
on public.mission_prerequisites for select to authenticated
using (private.member_can_see_mission(mission_id) or private.can_author_mission(mission_id));

create policy "mission prerequisites: authors manage"
on public.mission_prerequisites for all to authenticated
using (private.can_author_mission(mission_id))
with check (private.can_author_mission(mission_id));

create policy "deadline extensions: members read own"
on public.deadline_extensions for select to authenticated
using (private.owns_membership(membership_id));

create policy "deadline extensions: supervisors read"
on public.deadline_extensions for select to authenticated
using (private.can_supervise_membership(membership_id));

create policy "submissions: members read own"
on public.learning_submissions for select to authenticated
using (private.owns_membership(membership_id));

create policy "submissions: members create own"
on public.learning_submissions for insert to authenticated
with check (private.owns_membership(membership_id));

create policy "submissions: members withdraw own"
on public.learning_submissions for update to authenticated
using (private.owns_membership(membership_id))
with check (private.owns_membership(membership_id));

create policy "submissions: supervisors read assigned learners"
on public.learning_submissions for select to authenticated
using (private.can_supervise_membership(membership_id));

create policy "submission versions: members read own"
on public.learning_submission_versions for select to authenticated
using (
  exists (
    select 1 from public.learning_submissions s
    where s.id = submission_id and private.owns_membership(s.membership_id)
  )
);

create policy "submission versions: members write own drafts"
on public.learning_submission_versions for insert to authenticated
with check (
  exists (
    select 1 from public.learning_submissions s
    where s.id = submission_id and private.owns_membership(s.membership_id)
  )
);

create policy "submission versions: members update own drafts"
on public.learning_submission_versions for update to authenticated
using (
  status = 'draft'
  and exists (
    select 1 from public.learning_submissions s
    where s.id = submission_id and private.owns_membership(s.membership_id)
  )
)
with check (
  exists (
    select 1 from public.learning_submissions s
    where s.id = submission_id and private.owns_membership(s.membership_id)
  )
);

create policy "submission versions: supervisors read submitted versions"
on public.learning_submission_versions for select to authenticated
using (
  status = 'submitted'
  and exists (
    select 1 from public.learning_submissions s
    where s.id = submission_id and private.can_supervise_membership(s.membership_id)
  )
);

create policy "learning reviews: members read own feedback"
on public.learning_reviews for select to authenticated
using (
  exists (
    select 1
    from public.learning_submission_versions v
    join public.learning_submissions s on s.id = v.submission_id
    where v.id = submission_version_id and private.owns_membership(s.membership_id)
  )
);

create policy "learning reviews: supervisors read and review"
on public.learning_reviews for select to authenticated
using (
  exists (
    select 1
    from public.learning_submission_versions v
    join public.learning_submissions s on s.id = v.submission_id
    where v.id = submission_version_id and private.can_supervise_membership(s.membership_id)
  )
);

create policy "learning reviews: supervisors submit reviews"
on public.learning_reviews for insert to authenticated
with check (reviewer_id = (select auth.uid()));

create policy "diagnostics: members manage own drafts"
on public.diagnostic_attempts for all to authenticated
using (private.owns_membership(membership_id))
with check (private.owns_membership(membership_id));

create policy "diagnostics: supervisors read and assess"
on public.diagnostic_attempts for select to authenticated
using (private.can_supervise_membership(membership_id));

create policy "diagnostics: supervisors assess"
on public.diagnostic_attempts for update to authenticated
using (private.can_supervise_membership(membership_id))
with check (private.can_supervise_membership(membership_id) and assessed_by = (select auth.uid()));

create policy "pathways: members read own"
on public.pathway_assignments for select to authenticated
using (private.owns_membership(membership_id));

create policy "pathways: supervisors read"
on public.pathway_assignments for select to authenticated
using (private.can_supervise_membership(membership_id));

grant execute on all functions in schema private to authenticated, service_role;
