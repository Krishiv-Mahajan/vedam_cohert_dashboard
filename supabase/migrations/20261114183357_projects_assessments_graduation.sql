-- Student projects and independent verification, milestone and capstone
-- assessments, and graduation records. Graduation never touches wallets.

-- ---------------------------------------------------------------------------
-- Projects
-- ---------------------------------------------------------------------------

create type public.project_route as enum ('builder', 'upstream');
create type public.project_status as enum (
  'incubating', 'listed', 'verification_requested', 'verified', 'revoked', 'archived'
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id),
  name text not null check (char_length(name) between 1 and 200),
  route public.project_route not null,
  purpose text,
  license text check (char_length(license) <= 100),
  repository_id uuid references public.repositories (id),
  working_example_url text check (char_length(working_example_url) <= 2048),
  contributor_docs_url text check (char_length(contributor_docs_url) <= 2048),
  status public.project_status not null default 'incubating',
  listed_at timestamptz,
  verified_at timestamptz,
  revoked_at timestamptz,
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint projects_name_key unique (cohort_id, name),
  constraint projects_listing_check
    check (status in ('incubating', 'archived') or (listed_at is not null and purpose is not null
           and license is not null and working_example_url is not null and contributor_docs_url is not null)),
  constraint projects_verified_check
    check (status <> 'verified' or (verified_at is not null and repository_id is not null))
);

comment on table public.projects is
  'Listing alone grants no scoring eligibility. Verified status creates a forward-dated repository_classifications row.';

create unique index projects_repository_idx on public.projects (repository_id) where repository_id is not null;

create trigger projects_set_updated_at
before update on public.projects
for each row execute function private.set_updated_at();

create trigger projects_forbid_delete
before delete on public.projects
for each row execute function private.forbid_delete();

alter table public.conflict_declarations
  add constraint conflict_declarations_project_id_fkey
  foreign key (project_id) references public.projects (id);

create type public.project_member_role as enum ('owner', 'maintainer', 'contributor');

create table public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id),
  user_id uuid not null references public.profiles (id),
  role public.project_member_role not null,
  joined_at timestamptz not null default now(),
  left_at timestamptz
);

create unique index project_members_active_idx
  on public.project_members (project_id, user_id)
  where left_at is null;
create index project_members_user_idx on public.project_members (user_id);

create trigger project_members_forbid_delete
before delete on public.project_members
for each row execute function private.forbid_delete();

create function private.is_project_member(p_project_id uuid, p_user_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.project_members pm
    where pm.project_id = p_project_id
      and pm.user_id = coalesce(p_user_id, (select auth.uid()))
      and pm.left_at is null
  );
$$;

create function private.add_project_creator()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.project_members (project_id, user_id, role)
  values (new.id, new.created_by, 'owner');
  return new;
end;
$$;

create trigger projects_add_creator
after insert on public.projects
for each row execute function private.add_project_creator();

create function private.guard_project()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_day integer;
begin
  if tg_op = 'INSERT' then
    if new.status <> 'incubating' then
      raise exception 'Projects start in incubation';
    end if;
    if private.is_api_write() and not private.is_cohort_member(new.cohort_id) then
      raise exception 'Projects are created by cohort members';
    end if;
    return new;
  end if;

  if new.cohort_id <> old.cohort_id or new.created_by <> old.created_by then
    raise exception 'Project ownership fields cannot change';
  end if;

  if new.status = 'listed' and old.status = 'incubating' then
    v_day := private.programme_day(new.cohort_id);
    if v_day is null or v_day < 91 then
      raise exception 'Student projects can be listed from programme day 91 (current day %)', coalesce(v_day::text, 'unknown');
    end if;
    new.listed_at := now();
  end if;

  if private.is_api_write() then
    if new.status is distinct from old.status
       and not (old.status = 'incubating' and new.status = 'listed')
       and not (old.status = 'listed' and new.status = 'verification_requested')
       and not (new.status = 'archived' and old.status in ('incubating', 'listed')) then
      raise exception 'Project status % -> % requires the verification panel', old.status, new.status;
    end if;
    if (new.verified_at, new.revoked_at) is distinct from (old.verified_at, old.revoked_at)
       or (old.status in ('verification_requested', 'verified') and new.repository_id is distinct from old.repository_id) then
      raise exception 'Verification fields are set by the verification panel';
    end if;
  end if;

  return new;
end;
$$;

create trigger projects_guard
before insert or update on public.projects
for each row execute function private.guard_project();

create type public.project_review_decision as enum ('verify', 'request_changes', 'decline');

create table public.project_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id),
  reviewer_id uuid not null references public.profiles (id),
  decision public.project_review_decision not null,
  notes text not null check (char_length(notes) between 1 and 10000),
  created_at timestamptz not null default now()
);

create index project_reviews_project_idx on public.project_reviews (project_id, created_at);

create trigger project_reviews_forbid_change
before update or delete on public.project_reviews
for each row execute function private.forbid_change();

create function private.guard_project_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
begin
  select * into v_project from public.projects where id = new.project_id;

  if new.reviewer_id <> (select auth.uid()) then
    raise exception 'Reviews are recorded by the reviewer';
  end if;

  if private.is_project_member(new.project_id, new.reviewer_id)
     or private.is_conflicted(new.reviewer_id, null, v_project.repository_id, new.project_id) then
    raise exception 'Project members and conflicted reviewers cannot review this project' using errcode = '42501';
  end if;

  if not private.user_has_role(
    new.reviewer_id, array['technical_lead']::public.app_role[],
    v_project.cohort_id, null, null, null, v_project.repository_id, new.project_id
  ) then
    raise exception 'Project reviews require a technical lead grant' using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger project_reviews_guard
before insert on public.project_reviews
for each row execute function private.guard_project_review();

create function public.verify_project(p_project_id uuid, p_reason text, p_effective_from timestamptz default now())
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_actor uuid;
  v_classification_id uuid;
begin
  select * into v_project from public.projects where id = p_project_id for update;

  if v_project.id is null or v_project.status <> 'verification_requested' then
    raise exception 'Project % has not requested verification', p_project_id;
  end if;

  if v_project.repository_id is null then
    raise exception 'A verified project needs a linked repository';
  end if;

  v_actor := private.require_role(
    array['technical_lead', 'verification_lead']::public.app_role[],
    v_project.cohort_id, null, null, null, v_project.repository_id, p_project_id
  );

  if private.is_project_member(p_project_id, v_actor) then
    raise exception 'Project owners cannot verify their own project' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.project_reviews r
    where r.project_id = p_project_id and r.decision = 'verify' and r.reviewer_id <> v_actor
  ) then
    raise exception 'Verification needs an independent technical review recommending verification';
  end if;

  v_classification_id := private.apply_repository_classification(
    v_project.repository_id, 'verified', p_reason, p_effective_from, v_actor
  );

  update public.projects
  set status = 'verified', verified_at = p_effective_from
  where id = p_project_id;

  perform private.record_audit(
    'project.verified', 'projects', p_project_id, v_project.cohort_id, p_reason, null,
    jsonb_build_object('repository_classification_id', v_classification_id)
  );

  return v_classification_id;
end;
$$;

grant execute on function public.verify_project(uuid, text, timestamptz) to authenticated;

-- Project members cannot score contributions to their own repository.
create or replace function private.is_conflicted_for_claim(p_claim_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_claim_party(p_claim_id, p_user_id)
    or exists (
      select 1
      from public.contribution_claims c
      join public.pull_requests pr on pr.id = c.pull_request_id
      where c.id = p_claim_id
        and (
          private.is_conflicted(p_user_id, null, pr.repository_id, null)
          or exists (
            select 1 from public.contribution_claim_authors a
            where a.claim_id = c.id and private.is_conflicted(p_user_id, a.user_id, null, null)
          )
          or exists (
            select 1
            from public.projects p
            join public.project_members pm on pm.project_id = p.id and pm.left_at is null
            where p.repository_id = pr.repository_id and pm.user_id = p_user_id
          )
        )
    );
$$;

-- ---------------------------------------------------------------------------
-- Assessments
-- ---------------------------------------------------------------------------

create type public.assessment_kind as enum ('milestone', 'capstone', 'technical_defense', 'graduation_review');
create type public.assessment_definition_status as enum ('draft', 'published', 'retired');
create type public.assessment_submission_status as enum ('draft', 'submitted', 'evaluated', 'withdrawn');
create type public.assessment_outcome as enum ('competent', 'reattempt_required', 'not_yet_competent');

create table public.assessment_definitions (
  id uuid primary key default gen_random_uuid(),
  cohort_id uuid not null references public.cohorts (id),
  code text not null check (char_length(code) between 1 and 40),
  kind public.assessment_kind not null,
  day_number integer not null,
  title text not null check (char_length(title) between 1 and 300),
  rubric jsonb not null default '{}'::jsonb check (jsonb_typeof(rubric) = 'object'),
  evidence_expectations text,
  status public.assessment_definition_status not null default 'draft',
  published_by uuid references public.profiles (id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assessment_definitions_code_key unique (cohort_id, code),
  constraint assessment_definitions_day_fkey
    foreign key (cohort_id, day_number) references public.cohort_days (cohort_id, day_number),
  constraint assessment_definitions_published_check
    check (status = 'draft' or (published_by is not null and published_at is not null and evidence_expectations is not null))
);

comment on table public.assessment_definitions is
  'Key milestones include days 7, 35, 84, 126, 175, 179 (technical defense) and 180 (graduation).';

create trigger assessment_definitions_set_updated_at
before update on public.assessment_definitions
for each row execute function private.set_updated_at();

create table public.assessment_submissions (
  id uuid primary key default gen_random_uuid(),
  definition_id uuid not null references public.assessment_definitions (id),
  membership_id uuid not null references public.cohort_memberships (id),
  attempt_number integer not null check (attempt_number > 0),
  status public.assessment_submission_status not null default 'draft',
  evidence text check (char_length(evidence) <= 50000),
  links jsonb not null default '[]'::jsonb check (jsonb_typeof(links) = 'array'),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint assessment_submissions_attempt_key unique (definition_id, membership_id, attempt_number),
  constraint assessment_submissions_submitted_check
    check (status in ('draft', 'withdrawn') or submitted_at is not null)
);

create index assessment_submissions_membership_idx on public.assessment_submissions (membership_id);

create trigger assessment_submissions_set_updated_at
before update on public.assessment_submissions
for each row execute function private.set_updated_at();

create trigger assessment_submissions_forbid_delete
before delete on public.assessment_submissions
for each row execute function private.forbid_delete();

create function private.guard_assessment_submission()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (new.definition_id, new.membership_id, new.attempt_number)
     is distinct from (old.definition_id, old.membership_id, old.attempt_number) then
    raise exception 'Submission identity cannot change';
  end if;

  if private.is_api_write() then
    if tg_op = 'UPDATE' and old.status <> 'draft' and not (old.status = 'submitted' and new.status = 'withdrawn') then
      raise exception 'Submitted assessments are immutable';
    end if;
    if new.status not in ('draft', 'submitted', 'withdrawn') then
      raise exception 'Learners cannot set status %', new.status;
    end if;
  end if;

  if new.status = 'submitted' and new.submitted_at is null then
    new.submitted_at := now();
  end if;

  return new;
end;
$$;

create trigger assessment_submissions_guard
before insert or update on public.assessment_submissions
for each row execute function private.guard_assessment_submission();

create table public.assessment_evaluator_assignments (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.assessment_submissions (id),
  evaluator_id uuid not null references public.profiles (id),
  assigned_by uuid not null references public.profiles (id),
  assigned_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text,
  constraint assessment_evaluator_assignments_end_check check ((ended_at is null) = (end_reason is null))
);

create unique index assessment_evaluator_assignments_active_idx
  on public.assessment_evaluator_assignments (submission_id, evaluator_id)
  where ended_at is null;

create trigger assessment_evaluator_assignments_forbid_delete
before delete on public.assessment_evaluator_assignments
for each row execute function private.forbid_delete();

create function private.evaluator_is_eligible(p_submission_id uuid, p_evaluator_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.assessment_submissions s
    join public.cohort_memberships m on m.id = s.membership_id
    where s.id = p_submission_id
      and m.user_id <> p_evaluator_id
      and not private.is_conflicted(p_evaluator_id, m.user_id, null, null)
      and private.user_has_role(
        p_evaluator_id,
        array['curriculum_lead', 'track_lead', 'technical_lead', 'mentor', 'governance']::public.app_role[],
        m.cohort_id
      )
  );
$$;

create function private.guard_evaluator_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.ended_at is not null
       or (new.submission_id, new.evaluator_id, new.assigned_by) is distinct from (old.submission_id, old.evaluator_id, old.assigned_by) then
      raise exception 'Evaluator assignments can only be ended';
    end if;
    return new;
  end if;

  if new.assigned_by = new.evaluator_id then
    raise exception 'Evaluators cannot assign themselves';
  end if;

  if not private.evaluator_is_eligible(new.submission_id, new.evaluator_id) then
    raise exception 'Evaluator is not an eligible, unconflicted assessor for this learner' using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger assessment_evaluator_assignments_guard
before insert or update on public.assessment_evaluator_assignments
for each row execute function private.guard_evaluator_assignment();

create table public.assessment_evaluations (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.assessment_submissions (id),
  evaluator_id uuid not null references public.profiles (id),
  outcome public.assessment_outcome not null,
  rubric_scores jsonb not null default '{}'::jsonb check (jsonb_typeof(rubric_scores) = 'object'),
  feedback text not null check (char_length(feedback) between 1 and 20000),
  individual_explanation text,
  failure_evidence text,
  remediation_plan text,
  signed_at timestamptz not null default now(),
  constraint assessment_evaluations_remediation_check
    check (outcome = 'competent' or remediation_plan is not null)
);

create index assessment_evaluations_submission_idx on public.assessment_evaluations (submission_id);

create trigger assessment_evaluations_forbid_change
before update or delete on public.assessment_evaluations
for each row execute function private.forbid_change();

create function private.apply_assessment_evaluation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind public.assessment_kind;
begin
  if new.evaluator_id <> (select auth.uid()) then
    raise exception 'Evaluations are signed by the evaluator';
  end if;

  if not exists (
    select 1 from public.assessment_evaluator_assignments a
    where a.submission_id = new.submission_id and a.evaluator_id = new.evaluator_id and a.ended_at is null
  ) or not private.evaluator_is_eligible(new.submission_id, new.evaluator_id) then
    raise exception 'Only an assigned, unconflicted evaluator can sign this assessment' using errcode = '42501';
  end if;

  select d.kind into v_kind
  from public.assessment_submissions s
  join public.assessment_definitions d on d.id = s.definition_id
  where s.id = new.submission_id;

  if v_kind in ('capstone', 'technical_defense')
     and (new.individual_explanation is null or new.failure_evidence is null) then
    raise exception 'Capstone and defense evaluations need individual explanation and failure evidence';
  end if;

  update public.assessment_submissions set status = 'evaluated' where id = new.submission_id;

  return new;
end;
$$;

create trigger assessment_evaluations_apply
before insert on public.assessment_evaluations
for each row execute function private.apply_assessment_evaluation();

-- ---------------------------------------------------------------------------
-- Graduation
-- ---------------------------------------------------------------------------

create table public.graduation_records (
  id uuid primary key default gen_random_uuid(),
  membership_id uuid not null unique references public.cohort_memberships (id),
  learning_outcome text not null check (char_length(learning_outcome) between 1 and 20000),
  handover_completed_at timestamptz not null,
  transcript_summary text,
  signed_by uuid not null references public.profiles (id),
  signed_at timestamptz not null default now(),
  policy_version_id uuid references public.policy_versions (id)
);

comment on table public.graduation_records is
  'Signed learning outcome and handover. External merge timing never blocks the transcript, and graduation never changes balances.';

create trigger graduation_records_forbid_change
before update or delete on public.graduation_records
for each row execute function private.forbid_change();

create function public.complete_graduation(
  p_membership_id uuid,
  p_learning_outcome text,
  p_handover_completed_at timestamptz,
  p_transcript_summary text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.cohort_memberships;
  v_actor uuid;
  v_policy public.policy_versions;
  v_id uuid;
begin
  select * into v_membership from public.cohort_memberships where id = p_membership_id for update;

  if v_membership.id is null or v_membership.status <> 'active' then
    raise exception 'Only active members can graduate';
  end if;

  v_actor := private.require_role(array['governance', 'curriculum_lead']::public.app_role[], v_membership.cohort_id);

  if v_actor = v_membership.user_id then
    raise exception 'Members cannot sign their own graduation' using errcode = '42501';
  end if;

  perform private.assert_decision_resolved('D12');
  v_policy := private.active_policy_version('graduate_terms');

  insert into public.graduation_records (
    membership_id, learning_outcome, handover_completed_at, transcript_summary, signed_by, policy_version_id
  )
  values (p_membership_id, p_learning_outcome, p_handover_completed_at, p_transcript_summary, v_actor, v_policy.id)
  returning id into v_id;

  perform set_config('app.status_reason', 'Graduated', true);
  update public.cohort_memberships
  set status = 'graduated', graduated_at = now()
  where id = p_membership_id;

  perform private.record_audit(
    'membership.graduated', 'graduation_records', v_id, v_membership.cohort_id, null, v_policy.id
  );

  return v_id;
end;
$$;

grant execute on function public.complete_graduation(uuid, text, timestamptz, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.project_reviews enable row level security;
alter table public.assessment_definitions enable row level security;
alter table public.assessment_submissions enable row level security;
alter table public.assessment_evaluator_assignments enable row level security;
alter table public.assessment_evaluations enable row level security;
alter table public.graduation_records enable row level security;

create policy "projects: members see listed and verified projects"
on public.projects for select to authenticated
using (status in ('listed', 'verification_requested', 'verified'));

create policy "projects: project members read own"
on public.projects for select to authenticated
using (private.is_project_member(id));

create policy "projects: technical staff read scoped"
on public.projects for select to authenticated
using (
  private.has_role(
    array['technical_lead', 'verification_lead', 'governance']::public.app_role[],
    cohort_id, null, null, null, repository_id, id
  )
);

create policy "projects: cohort members create"
on public.projects for insert to authenticated
with check (created_by = (select auth.uid()));

create policy "projects: owners update"
on public.projects for update to authenticated
using (private.is_project_member(id))
with check (private.is_project_member(id));

create policy "project members: readers of the project"
on public.project_members for select to authenticated
using (exists (select 1 from public.projects p where p.id = project_id));

create policy "project reviews: project members and technical staff read"
on public.project_reviews for select to authenticated
using (
  private.is_project_member(project_id)
  or exists (
    select 1 from public.projects p
    where p.id = project_id
      and private.has_role(
        array['technical_lead', 'verification_lead', 'governance']::public.app_role[],
        p.cohort_id, null, null, null, p.repository_id, p.id
      )
  )
);

create policy "project reviews: technical leads review"
on public.project_reviews for insert to authenticated
with check (reviewer_id = (select auth.uid()));

create policy "assessment definitions: members read published"
on public.assessment_definitions for select to authenticated
using (status = 'published' and private.is_cohort_member(cohort_id));

create policy "assessment definitions: curriculum leads manage"
on public.assessment_definitions for all to authenticated
using (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id))
with check (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id));

create policy "assessment submissions: members manage own"
on public.assessment_submissions for all to authenticated
using (private.owns_membership(membership_id))
with check (private.owns_membership(membership_id));

create function private.is_assigned_evaluator(p_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assessment_evaluator_assignments a
    where a.submission_id = p_submission_id and a.evaluator_id = (select auth.uid()) and a.ended_at is null
  );
$$;

create policy "assessment submissions: supervisors and evaluators read"
on public.assessment_submissions for select to authenticated
using (private.can_supervise_membership(membership_id) or private.is_assigned_evaluator(id));

create policy "evaluator assignments: learners, supervisors and evaluators read"
on public.assessment_evaluator_assignments for select to authenticated
using (
  evaluator_id = (select auth.uid())
  or exists (
    select 1 from public.assessment_submissions s
    where s.id = submission_id
      and (private.owns_membership(s.membership_id) or private.can_supervise_membership(s.membership_id))
  )
);

create policy "evaluator assignments: curriculum leads assign"
on public.assessment_evaluator_assignments for insert to authenticated
with check (
  assigned_by = (select auth.uid())
  and exists (
    select 1 from public.assessment_submissions s
    join public.cohort_memberships m on m.id = s.membership_id
    where s.id = submission_id
      and private.has_role(array['governance', 'curriculum_lead']::public.app_role[], m.cohort_id)
  )
);

create policy "evaluations: learners, supervisors and evaluators read"
on public.assessment_evaluations for select to authenticated
using (
  evaluator_id = (select auth.uid())
  or exists (
    select 1 from public.assessment_submissions s
    where s.id = submission_id
      and (private.owns_membership(s.membership_id) or private.can_supervise_membership(s.membership_id))
  )
);

create policy "evaluations: assigned evaluators sign"
on public.assessment_evaluations for insert to authenticated
with check (evaluator_id = (select auth.uid()));

create policy "graduation records: graduates read own"
on public.graduation_records for select to authenticated
using (private.owns_membership(membership_id));

create policy "graduation records: programme staff read scoped"
on public.graduation_records for select to authenticated
using (
  exists (
    select 1 from public.cohort_memberships m
    where m.id = membership_id
      and private.has_role(array['governance', 'curriculum_lead']::public.app_role[], m.cohort_id)
  )
);

grant execute on all functions in schema private to authenticated, service_role;
