-- Pods, pod membership history, mentor visibility, office hours, blockers and
-- support cases. Mentors are assigned through role_grants (role mentor, scope pod).

create type public.pod_status as enum ('forming', 'active', 'closed');

create table public.pods (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null,
  cohort_track_id uuid not null,
  name text not null check (char_length(name) between 1 and 120),
  charter text check (char_length(charter) <= 10000),
  capacity integer check (capacity > 0),
  status public.pod_status not null default 'forming',
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint pods_cohort_track_fkey
    foreign key (cohort_track_id, cohort_id) references public.cohort_tracks (id, cohort_id),
  constraint pods_name_key unique (cohort_id, name),
  constraint pods_id_cohort_key unique (id, cohort_id)
);

create index pods_cohort_track_idx on public.pods (cohort_track_id);

create trigger pods_set_updated_at
before update on public.pods
for each row execute function private.set_updated_at();

create trigger pods_forbid_delete
before delete on public.pods
for each row execute function private.forbid_delete();

create table public.pod_memberships (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null,
  membership_id uuid not null,
  cohort_id uuid not null,
  responsibility text check (char_length(responsibility) <= 500),
  status public.placement_status not null default 'active',
  assignment_reason text not null check (char_length(assignment_reason) between 1 and 2000),
  assigned_by uuid not null references public.profiles (id),
  previous_pod_membership_id uuid references public.pod_memberships (id),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text,
  created_at timestamptz not null default now(),
  constraint pod_memberships_pod_fkey
    foreign key (pod_id, cohort_id) references public.pods (id, cohort_id),
  constraint pod_memberships_membership_fkey
    foreign key (membership_id, cohort_id) references public.cohort_memberships (id, cohort_id),
  constraint pod_memberships_end_check
    check ((status = 'ended') = (ended_at is not null and end_reason is not null))
);

create unique index pod_memberships_one_active_idx
  on public.pod_memberships (membership_id)
  where status = 'active';
create index pod_memberships_pod_active_idx
  on public.pod_memberships (pod_id)
  where status = 'active';

create function private.guard_pod_membership()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Pod history cannot be deleted';
  end if;

  if old.status = 'ended'
     or (new.pod_id, new.membership_id, new.cohort_id, new.assigned_by, new.assignment_reason, new.started_at)
        is distinct from
        (old.pod_id, old.membership_id, old.cohort_id, old.assigned_by, old.assignment_reason, old.started_at) then
    raise exception 'Pod memberships are history; only ending an active row is allowed';
  end if;

  return new;
end;
$$;

create trigger pod_memberships_guard
before update or delete on public.pod_memberships
for each row execute function private.guard_pod_membership();

-- ---------------------------------------------------------------------------
-- Supervision helpers
-- ---------------------------------------------------------------------------

create function private.can_supervise_membership(p_membership_id uuid)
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
      and (
        private.has_role(array['governance', 'curriculum_lead']::public.app_role[], m.cohort_id)
        or (ct.id is not null
            and private.has_role(array['track_lead']::public.app_role[], ct.cohort_id, ct.track_id, ct.id))
        or (pm.pod_id is not null
            and private.has_role(array['mentor']::public.app_role[], null, null, null, pm.pod_id))
      )
  );
$$;

comment on function private.can_supervise_membership(uuid) is
  'Mentors see only learners in their assigned pods; track leads see their track; curriculum leads and governance see their cohort.';

create function private.is_pod_member(p_pod_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.pod_memberships pm
    join public.cohort_memberships m on m.id = pm.membership_id
    where pm.pod_id = p_pod_id
      and pm.status = 'active'
      and m.user_id = (select auth.uid())
  );
$$;

create function private.can_staff_pod(p_pod_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.pods p
    join public.cohort_tracks ct on ct.id = p.cohort_track_id
    where p.id = p_pod_id
      and (
        private.has_role(array['mentor']::public.app_role[], null, null, null, p.id)
        or private.has_role(array['track_lead']::public.app_role[], ct.cohort_id, ct.track_id, ct.id)
        or private.has_role(array['governance', 'curriculum_lead']::public.app_role[], ct.cohort_id)
      )
  );
$$;

-- ---------------------------------------------------------------------------
-- Pod assignment command
-- ---------------------------------------------------------------------------

create function public.assign_pod(
  p_membership_id uuid,
  p_pod_id uuid,
  p_reason text,
  p_responsibility text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_pod public.pods;
  v_cohort_track public.cohort_tracks;
  v_placement public.track_placements;
  v_current public.pod_memberships;
  v_actor uuid;
  v_count integer;
  v_id uuid;
begin
  select * into v_pod from public.pods where id = p_pod_id for update;

  if v_pod.id is null then
    raise exception 'Pod % not found', p_pod_id;
  end if;

  select * into v_cohort_track from public.cohort_tracks where id = v_pod.cohort_track_id;

  v_actor := private.require_role(
    array['governance', 'curriculum_lead', 'track_lead']::public.app_role[],
    v_cohort_track.cohort_id, v_cohort_track.track_id, v_cohort_track.id
  );

  v_placement := private.active_placement(p_membership_id);

  if v_placement.id is null or v_placement.cohort_track_id <> v_pod.cohort_track_id then
    raise exception 'Members join pods within their active primary track';
  end if;

  if v_pod.status = 'closed' then
    raise exception 'Pod % is closed', v_pod.name;
  end if;

  select count(*) into v_count from public.pod_memberships where pod_id = p_pod_id and status = 'active';

  if v_pod.capacity is not null and v_count >= v_pod.capacity then
    raise exception 'Pod % is full', v_pod.name;
  end if;

  select * into v_current from public.pod_memberships
  where membership_id = p_membership_id and status = 'active'
  for update;

  if v_current.id is not null then
    if v_current.pod_id = p_pod_id then
      raise exception 'Member is already in this pod';
    end if;

    update public.pod_memberships
    set status = 'ended', ended_at = now(), end_reason = p_reason
    where id = v_current.id;
  end if;

  insert into public.pod_memberships (
    pod_id, membership_id, cohort_id, responsibility, assignment_reason, assigned_by,
    previous_pod_membership_id
  )
  values (
    p_pod_id, p_membership_id, v_pod.cohort_id, p_responsibility, p_reason, v_actor, v_current.id
  )
  returning id into v_id;

  perform private.record_audit(
    case when v_current.id is null then 'pod.member.assigned' else 'pod.member.transferred' end,
    'pod_memberships', v_id, v_pod.cohort_id, p_reason
  );

  return v_id;
end;
$$;

grant execute on function public.assign_pod(uuid, uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Office hours and blockers
-- ---------------------------------------------------------------------------

create type public.office_hour_status as enum ('scheduled', 'cancelled', 'completed');
create type public.booking_status as enum ('booked', 'cancelled', 'attended', 'missed');

create table public.office_hours (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references public.pods (id),
  host_id uuid not null references public.profiles (id),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  location text check (char_length(location) <= 500),
  capacity integer check (capacity > 0),
  status public.office_hour_status not null default 'scheduled',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint office_hours_time_check check (ends_at > starts_at)
);

create index office_hours_pod_time_idx on public.office_hours (pod_id, starts_at);

create trigger office_hours_set_updated_at
before update on public.office_hours
for each row execute function private.set_updated_at();

create table public.office_hour_bookings (
  id uuid primary key default gen_random_uuid(),
  office_hour_id uuid not null references public.office_hours (id),
  membership_id uuid not null references public.cohort_memberships (id),
  status public.booking_status not null default 'booked',
  topic text check (char_length(topic) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint office_hour_bookings_key unique (office_hour_id, membership_id)
);

create index office_hour_bookings_membership_idx on public.office_hour_bookings (membership_id);

create trigger office_hour_bookings_set_updated_at
before update on public.office_hour_bookings
for each row execute function private.set_updated_at();

create type public.blocker_status as enum (
  'open', 'in_progress', 'escalated', 'resolved', 'closed'
);

create table public.blockers (
  id uuid primary key default gen_random_uuid(),
  pod_id uuid not null references public.pods (id),
  membership_id uuid not null references public.cohort_memberships (id),
  title text not null check (char_length(title) between 1 and 200),
  description text check (char_length(description) <= 10000),
  status public.blocker_status not null default 'open',
  owner_id uuid references public.profiles (id),
  next_action text,
  escalation_owner_id uuid references public.profiles (id),
  escalated_at timestamptz,
  learner_confirmed_at timestamptz,
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint blockers_closed_check
    check (status <> 'closed' or (learner_confirmed_at is not null and closed_at is not null)),
  constraint blockers_escalation_check
    check (status <> 'escalated' or (escalation_owner_id is not null and escalated_at is not null))
);

create index blockers_pod_status_idx on public.blockers (pod_id, status, created_at);
create index blockers_membership_idx on public.blockers (membership_id);

create trigger blockers_set_updated_at
before update on public.blockers
for each row execute function private.set_updated_at();

create trigger blockers_forbid_delete
before delete on public.blockers
for each row execute function private.forbid_delete();

create function private.guard_blocker()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (new.pod_id, new.membership_id, new.created_at) is distinct from (old.pod_id, old.membership_id, old.created_at) then
    raise exception 'Blocker origin cannot change';
  end if;

  if private.is_api_write() and private.owns_membership(old.membership_id)
     and not private.can_staff_pod(old.pod_id) then
    if (new.owner_id, new.next_action, new.escalation_owner_id, new.escalated_at)
       is distinct from
       (old.owner_id, old.next_action, old.escalation_owner_id, old.escalated_at)
       or new.status not in (old.status, 'closed') then
      raise exception 'Learners can edit their blocker text and confirm closure only';
    end if;
  end if;

  return new;
end;
$$;

create trigger blockers_guard
before update on public.blockers
for each row execute function private.guard_blocker();

create table public.blocker_updates (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.blockers (id),
  author_id uuid not null references public.profiles (id),
  body text not null check (char_length(body) between 1 and 5000),
  created_at timestamptz not null default now()
);

create index blocker_updates_blocker_idx on public.blocker_updates (blocker_id, created_at);

create trigger blocker_updates_forbid_change
before update or delete on public.blocker_updates
for each row execute function private.forbid_change();

-- ---------------------------------------------------------------------------
-- Support cases
-- ---------------------------------------------------------------------------

create type public.support_case_kind as enum ('technical_help', 'accommodation', 'confidential_support');
create type public.support_case_status as enum (
  'open', 'assigned', 'in_progress', 'awaiting_requester', 'resolved', 'closed'
);

-- Metadata only: routing staff can see that a case exists without its content.
create table public.support_cases (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id),
  cohort_id uuid references public.cohorts (id),
  membership_id uuid references public.cohort_memberships (id),
  kind public.support_case_kind not null,
  status public.support_case_status not null default 'open',
  outcome text check (char_length(outcome) <= 5000),
  closed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint support_cases_closed_check check ((status = 'closed') = (closed_at is not null))
);

create index support_cases_requester_idx on public.support_cases (requester_id);
create index support_cases_membership_idx on public.support_cases (membership_id);
create index support_cases_cohort_status_idx on public.support_cases (cohort_id, kind, status);

create trigger support_cases_set_updated_at
before update on public.support_cases
for each row execute function private.set_updated_at();

create trigger support_cases_forbid_delete
before delete on public.support_cases
for each row execute function private.forbid_delete();

create table public.support_case_details (
  case_id uuid primary key references public.support_cases (id),
  summary text not null check (char_length(summary) between 1 and 300),
  description text check (char_length(description) <= 20000),
  contact_preference text check (char_length(contact_preference) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.support_case_details is
  'Case content. Readable only by the requester and explicitly assigned case owners (plus pod staff for technical help). Never included in cohort reports.';

create trigger support_case_details_set_updated_at
before update on public.support_case_details
for each row execute function private.set_updated_at();

create table public.support_case_assignments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.support_cases (id),
  assignee_id uuid not null references public.profiles (id),
  assigned_by uuid not null references public.profiles (id),
  reason text not null check (char_length(reason) between 1 and 1000),
  assigned_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text,
  constraint support_case_assignments_end_check
    check ((ended_at is null) = (end_reason is null))
);

create unique index support_case_assignments_active_idx
  on public.support_case_assignments (case_id, assignee_id)
  where ended_at is null;
create index support_case_assignments_assignee_idx
  on public.support_case_assignments (assignee_id)
  where ended_at is null;

create trigger support_case_assignments_forbid_delete
before delete on public.support_case_assignments
for each row execute function private.forbid_delete();

create type public.case_note_visibility as enum ('internal', 'requester_visible');

create table public.support_case_notes (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.support_cases (id),
  author_id uuid not null references public.profiles (id),
  visibility public.case_note_visibility not null default 'internal',
  body text not null check (char_length(body) between 1 and 10000),
  created_at timestamptz not null default now()
);

create index support_case_notes_case_idx on public.support_case_notes (case_id, created_at);

create trigger support_case_notes_forbid_change
before update or delete on public.support_case_notes
for each row execute function private.forbid_change();

create function private.is_case_assignee(p_case_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.support_case_assignments a
    where a.case_id = p_case_id
      and a.assignee_id = (select auth.uid())
      and a.ended_at is null
  );
$$;

create function private.is_case_requester(p_case_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.support_cases c
    where c.id = p_case_id and c.requester_id = (select auth.uid())
  );
$$;

-- Technical help is visible to the learner's pod staff. Accommodation and
-- confidential cases require explicit case responsibility.
create function private.can_read_case_content(p_case_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_case_requester(p_case_id)
    or private.is_case_assignee(p_case_id)
    or exists (
      select 1 from public.support_cases c
      where c.id = p_case_id
        and c.kind = 'technical_help'
        and c.membership_id is not null
        and private.can_supervise_membership(c.membership_id)
    );
$$;

create function private.can_route_case(p_case_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.support_cases c
    where c.id = p_case_id
      and case c.kind
        when 'confidential_support' then
          private.has_role(array['governance']::public.app_role[], c.cohort_id)
        when 'accommodation' then
          private.has_role(array['governance', 'curriculum_lead']::public.app_role[], c.cohort_id)
        else
          private.has_role(array['governance', 'curriculum_lead']::public.app_role[], c.cohort_id)
          or (c.membership_id is not null and private.can_supervise_membership(c.membership_id))
      end
  );
$$;

create function public.assign_support_case(p_case_id uuid, p_assignee_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_case public.support_cases;
  v_id uuid;
begin
  select * into v_case from public.support_cases where id = p_case_id for update;

  if v_case.id is null then
    raise exception 'Support case % not found', p_case_id;
  end if;

  if not private.can_route_case(p_case_id) then
    raise exception 'Not authorized to route this case' using errcode = '42501';
  end if;

  if p_assignee_id = v_case.requester_id then
    raise exception 'The requester cannot own their own case';
  end if;

  if not exists (
    select 1 from public.role_grants g
    where g.user_id = p_assignee_id
      and g.status = 'active'
      and g.valid_from <= now()
      and (g.valid_until is null or g.valid_until > now())
  ) then
    raise exception 'Case owners must hold an active staff grant';
  end if;

  insert into public.support_case_assignments (case_id, assignee_id, assigned_by, reason)
  values (p_case_id, p_assignee_id, (select auth.uid()), p_reason)
  returning id into v_id;

  update public.support_cases
  set status = 'assigned'
  where id = p_case_id and status = 'open';

  perform private.record_audit(
    'support.case.assigned', 'support_cases', p_case_id, v_case.cohort_id, null, null,
    jsonb_build_object('kind', v_case.kind)
  );

  return v_id;
end;
$$;

grant execute on function public.assign_support_case(uuid, uuid, text) to authenticated;

create function private.guard_support_case()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.membership_id is not null and not exists (
      select 1 from public.cohort_memberships m
      where m.id = new.membership_id
        and m.user_id = new.requester_id
        and m.cohort_id is not distinct from new.cohort_id
    ) then
      raise exception 'Support case membership must belong to the requester and cohort';
    end if;
    return new;
  end if;

  if (new.requester_id, new.kind, new.cohort_id, new.membership_id)
     is distinct from (old.requester_id, old.kind, old.cohort_id, old.membership_id) then
    raise exception 'Support case origin cannot change';
  end if;

  if private.is_api_write() and old.requester_id = (select auth.uid())
     and not private.is_case_assignee(old.id) then
    if new.outcome is distinct from old.outcome or new.status not in (old.status, 'closed') then
      raise exception 'Requesters can only close their own case';
    end if;
  end if;

  return new;
end;
$$;

create trigger support_cases_guard
before insert or update on public.support_cases
for each row execute function private.guard_support_case();

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.pods enable row level security;
alter table public.pod_memberships enable row level security;
alter table public.office_hours enable row level security;
alter table public.office_hour_bookings enable row level security;
alter table public.blockers enable row level security;
alter table public.blocker_updates enable row level security;
alter table public.support_cases enable row level security;
alter table public.support_case_details enable row level security;
alter table public.support_case_assignments enable row level security;
alter table public.support_case_notes enable row level security;

create policy "pods: members and staff read accessible pods"
on public.pods for select to authenticated
using (private.is_pod_member(id) or private.can_staff_pod(id));

create policy "pods: track leads manage pods"
on public.pods for insert to authenticated
with check (
  exists (
    select 1 from public.cohort_tracks ct
    where ct.id = cohort_track_id
      and private.has_role(
        array['governance', 'curriculum_lead', 'track_lead']::public.app_role[],
        ct.cohort_id, ct.track_id, ct.id
      )
  )
);

create policy "pods: track leads update pods"
on public.pods for update to authenticated
using (
  exists (
    select 1 from public.cohort_tracks ct
    where ct.id = cohort_track_id
      and private.has_role(
        array['governance', 'curriculum_lead', 'track_lead']::public.app_role[],
        ct.cohort_id, ct.track_id, ct.id
      )
  )
)
with check (
  exists (
    select 1 from public.cohort_tracks ct
    where ct.id = cohort_track_id
      and private.has_role(
        array['governance', 'curriculum_lead', 'track_lead']::public.app_role[],
        ct.cohort_id, ct.track_id, ct.id
      )
  )
);

create policy "pod memberships: pod members and staff read roster"
on public.pod_memberships for select to authenticated
using (private.is_pod_member(pod_id) or private.can_staff_pod(pod_id) or private.owns_membership(membership_id));

create policy "memberships: supervisors read assigned learners"
on public.cohort_memberships for select to authenticated
using (private.can_supervise_membership(id));

create policy "memberships: pod members read pod peers"
on public.cohort_memberships for select to authenticated
using (
  exists (
    select 1 from public.pod_memberships pm
    where pm.membership_id = cohort_memberships.id
      and pm.status = 'active'
      and private.is_pod_member(pm.pod_id)
  )
);

create policy "placements: supervisors read assigned learners"
on public.track_placements for select to authenticated
using (private.can_supervise_membership(membership_id));

create policy "profile contact details: shared with pod peers and supervisors"
on public.profile_contact_details for select to authenticated
using (
  exists (
    select 1
    from public.cohort_memberships m
    join public.pod_memberships pm on pm.membership_id = m.id and pm.status = 'active'
    where m.user_id = profile_contact_details.user_id
      and (
        (profile_contact_details.share_with_pod and private.is_pod_member(pm.pod_id))
        or private.can_supervise_membership(m.id)
      )
  )
);

create policy "office hours: pod members and staff read"
on public.office_hours for select to authenticated
using (private.is_pod_member(pod_id) or private.can_staff_pod(pod_id));

create policy "office hours: pod staff manage"
on public.office_hours for all to authenticated
using (private.can_staff_pod(pod_id))
with check (private.can_staff_pod(pod_id) and host_id = (select auth.uid()));

create policy "office hour bookings: members manage own"
on public.office_hour_bookings for all to authenticated
using (private.owns_membership(membership_id))
with check (
  private.owns_membership(membership_id)
  and exists (
    select 1 from public.office_hours oh
    where oh.id = office_hour_id and private.is_pod_member(oh.pod_id)
  )
);

create policy "office hour bookings: pod staff read"
on public.office_hour_bookings for select to authenticated
using (
  exists (
    select 1 from public.office_hours oh
    where oh.id = office_hour_id and private.can_staff_pod(oh.pod_id)
  )
);

create policy "blockers: pod members and staff read"
on public.blockers for select to authenticated
using (private.is_pod_member(pod_id) or private.can_staff_pod(pod_id));

create policy "blockers: members raise own blockers in their pod"
on public.blockers for insert to authenticated
with check (private.owns_membership(membership_id) and private.is_pod_member(pod_id));

create policy "blockers: owners and pod staff update"
on public.blockers for update to authenticated
using (private.owns_membership(membership_id) or private.can_staff_pod(pod_id))
with check (private.owns_membership(membership_id) or private.can_staff_pod(pod_id));

create policy "blocker updates: pod members and staff read"
on public.blocker_updates for select to authenticated
using (
  exists (
    select 1 from public.blockers b
    where b.id = blocker_id
      and (private.is_pod_member(b.pod_id) or private.can_staff_pod(b.pod_id))
  )
);

create policy "blocker updates: pod members and staff post"
on public.blocker_updates for insert to authenticated
with check (
  author_id = (select auth.uid())
  and exists (
    select 1 from public.blockers b
    where b.id = blocker_id
      and (private.is_pod_member(b.pod_id) or private.can_staff_pod(b.pod_id))
  )
);

create policy "support cases: requesters read own"
on public.support_cases for select to authenticated
using (requester_id = (select auth.uid()));

create policy "support cases: assignees and routers read metadata"
on public.support_cases for select to authenticated
using (private.is_case_assignee(id) or private.can_route_case(id));

create policy "support cases: members open own cases"
on public.support_cases for insert to authenticated
with check (requester_id = (select auth.uid()) and status = 'open');

create policy "support cases: requesters and assignees update"
on public.support_cases for update to authenticated
using (requester_id = (select auth.uid()) or private.is_case_assignee(id))
with check (requester_id = (select auth.uid()) or private.is_case_assignee(id));

create policy "support case details: content readers"
on public.support_case_details for select to authenticated
using (private.can_read_case_content(case_id));

create policy "support case details: requesters write own"
on public.support_case_details for insert to authenticated
with check (private.is_case_requester(case_id));

create policy "support case details: requesters edit own"
on public.support_case_details for update to authenticated
using (private.is_case_requester(case_id))
with check (private.is_case_requester(case_id));

create policy "support case assignments: requester, assignees and routers read"
on public.support_case_assignments for select to authenticated
using (
  private.is_case_requester(case_id)
  or private.is_case_assignee(case_id)
  or private.can_route_case(case_id)
);

create policy "support case notes: assignees read all notes"
on public.support_case_notes for select to authenticated
using (private.is_case_assignee(case_id));

create policy "support case notes: requesters read visible notes"
on public.support_case_notes for select to authenticated
using (visibility = 'requester_visible' and private.is_case_requester(case_id));

create policy "support case notes: assignees and requesters write"
on public.support_case_notes for insert to authenticated
with check (
  author_id = (select auth.uid())
  and (
    private.is_case_assignee(case_id)
    or (private.is_case_requester(case_id) and visibility = 'requester_visible')
  )
);

grant execute on all functions in schema private to authenticated, service_role;
