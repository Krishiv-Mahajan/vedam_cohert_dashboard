-- Contribution verification: evidence checks, independent reviewer assignment,
-- rubric reviews, final decisions and appeals. Award issuance and wallet
-- entries live in the wallets migration.

create type public.contribution_tier as enum ('B1', 'B2', 'B3', 'B4');

-- ---------------------------------------------------------------------------
-- Independence helpers
-- ---------------------------------------------------------------------------

create function private.is_claim_party(p_claim_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.contribution_claim_authors a
    where a.claim_id = p_claim_id and a.user_id = p_user_id
  );
$$;

create function private.is_conflicted_for_claim(p_claim_id uuid, p_user_id uuid)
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
        )
    );
$$;

comment on function private.is_conflicted_for_claim(uuid, uuid) is
  'Authors, coauthors and anyone with a declared conflict against an author or the repository. The projects migration adds project-owner conflicts.';

-- ---------------------------------------------------------------------------
-- Evidence checks and internal notes
-- ---------------------------------------------------------------------------

create type public.evidence_check_type as enum (
  'membership', 'merge', 'repository_eligibility', 'authenticity', 'duplicate', 'attribution'
);
create type public.evidence_check_result as enum ('pass', 'fail', 'needs_evidence');

create table public.claim_evidence_checks (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.contribution_claims (id),
  check_type public.evidence_check_type not null,
  result public.evidence_check_result not null,
  notes text check (char_length(notes) <= 5000),
  checked_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);

comment on column public.claim_evidence_checks.checked_by is
  'Null when recorded by an integration worker; workers can record evidence but never authorize awards.';

create index claim_evidence_checks_claim_idx on public.claim_evidence_checks (claim_id, check_type, created_at desc);

create trigger claim_evidence_checks_forbid_change
before update or delete on public.claim_evidence_checks
for each row execute function private.forbid_change();

create table public.claim_internal_notes (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.contribution_claims (id),
  author_id uuid not null references public.profiles (id),
  body text not null check (char_length(body) between 1 and 10000),
  created_at timestamptz not null default now()
);

create index claim_internal_notes_claim_idx on public.claim_internal_notes (claim_id, created_at);

create trigger claim_internal_notes_forbid_change
before update or delete on public.claim_internal_notes
for each row execute function private.forbid_change();

-- ---------------------------------------------------------------------------
-- Reviewer assignments
-- ---------------------------------------------------------------------------

create type public.review_kind as enum ('primary', 'independent', 'senior');

create table public.claim_reviewer_assignments (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.contribution_claims (id),
  reviewer_id uuid not null references public.profiles (id),
  review_kind public.review_kind not null,
  assigned_by uuid not null references public.profiles (id),
  assigned_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text,
  constraint claim_reviewer_assignments_not_self_check check (assigned_by <> reviewer_id),
  constraint claim_reviewer_assignments_end_check check ((ended_at is null) = (end_reason is null))
);

create unique index claim_reviewer_assignments_active_idx
  on public.claim_reviewer_assignments (claim_id, reviewer_id)
  where ended_at is null;
create index claim_reviewer_assignments_reviewer_idx
  on public.claim_reviewer_assignments (reviewer_id)
  where ended_at is null;

create trigger claim_reviewer_assignments_forbid_delete
before delete on public.claim_reviewer_assignments
for each row execute function private.forbid_delete();

create function private.reviewer_is_eligible(p_claim_id uuid, p_reviewer_id uuid, p_kind public.review_kind)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
      select 1
      from public.contribution_claims c
      join public.pull_requests pr on pr.id = c.pull_request_id
      join public.role_grants g on g.user_id = p_reviewer_id
      where c.id = p_claim_id
        and g.role = 'scorer'
        and g.status = 'active'
        and g.valid_from <= now()
        and (g.valid_until is null or g.valid_until > now())
        and (p_kind <> 'senior' or g.is_senior)
        and (
          g.scope_type = 'global'
          or (g.scope_type = 'cohort' and g.scope_id = c.cohort_id)
          or (g.scope_type = 'repository' and g.scope_id = pr.repository_id)
        )
    )
    and not private.is_conflicted_for_claim(p_claim_id, p_reviewer_id);
$$;

create function private.guard_reviewer_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.ended_at is not null
       or (new.claim_id, new.reviewer_id, new.review_kind, new.assigned_by, new.assigned_at)
          is distinct from (old.claim_id, old.reviewer_id, old.review_kind, old.assigned_by, old.assigned_at) then
      raise exception 'Reviewer assignments can only be ended';
    end if;
    return new;
  end if;

  if not private.reviewer_is_eligible(new.claim_id, new.reviewer_id, new.review_kind) then
    raise exception 'Reviewer is not an eligible, unconflicted % scorer for this claim', new.review_kind
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger claim_reviewer_assignments_guard
before insert or update on public.claim_reviewer_assignments
for each row execute function private.guard_reviewer_assignment();

create function private.is_assigned_reviewer(p_claim_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.claim_reviewer_assignments a
    where a.claim_id = p_claim_id
      and a.reviewer_id = (select auth.uid())
      and a.ended_at is null
  );
$$;

-- ---------------------------------------------------------------------------
-- Rubric reviews
-- ---------------------------------------------------------------------------

create type public.review_recommendation as enum ('recommend_award', 'recommend_decline', 'needs_evidence');

create table public.claim_reviews (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.contribution_claims (id),
  assignment_id uuid not null unique references public.claim_reviewer_assignments (id),
  reviewer_id uuid not null references public.profiles (id),
  review_kind public.review_kind not null,
  policy_version_id uuid not null references public.policy_versions (id),
  total_score numeric(6, 2) not null check (total_score >= 0),
  pass_threshold numeric(6, 2) not null,
  critical_failure boolean not null default false,
  critical_failure_notes text,
  passed boolean not null,
  recommendation public.review_recommendation not null,
  recommended_tier public.contribution_tier,
  rationale text not null check (char_length(rationale) between 1 and 20000),
  created_at timestamptz not null default now(),
  constraint claim_reviews_pass_check
    check (passed = (total_score >= pass_threshold and not critical_failure)),
  constraint claim_reviews_critical_notes_check
    check (not critical_failure or critical_failure_notes is not null),
  constraint claim_reviews_tier_check
    check ((recommendation = 'recommend_award') = (recommended_tier is not null)),
  constraint claim_reviews_award_requires_pass_check
    check (recommendation <> 'recommend_award' or passed)
);

create index claim_reviews_claim_idx on public.claim_reviews (claim_id);

create trigger claim_reviews_forbid_change
before update or delete on public.claim_reviews
for each row execute function private.forbid_change();

create table public.claim_review_scores (
  review_id uuid not null references public.claim_reviews (id),
  criterion_key text not null,
  score numeric(6, 2) not null check (score >= 0),
  max_score numeric(6, 2) not null check (max_score > 0),
  reason text not null check (char_length(reason) between 1 and 5000),
  primary key (review_id, criterion_key),
  constraint claim_review_scores_max_check check (score <= max_score)
);

create trigger claim_review_scores_forbid_change
before update or delete on public.claim_review_scores
for each row execute function private.forbid_change();

-- ---------------------------------------------------------------------------
-- Final decisions
-- ---------------------------------------------------------------------------

create type public.claim_decision as enum ('approved', 'declined');

create table public.claim_decisions (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.contribution_claims (id),
  decision public.claim_decision not null,
  tier public.contribution_tier,
  policy_version_id uuid references public.policy_versions (id),
  decided_by uuid not null references public.profiles (id),
  rationale text not null check (char_length(rationale) between 1 and 20000),
  safe_explanation text not null check (char_length(safe_explanation) between 1 and 2000),
  supersedes_decision_id uuid unique references public.claim_decisions (id),
  created_at timestamptz not null default now(),
  constraint claim_decisions_approval_check
    check ((decision = 'approved') = (tier is not null and policy_version_id is not null))
);

comment on table public.claim_decisions is
  'Append-only. An appeal remedy appends a decision that supersedes the original instead of editing it.';

create index claim_decisions_claim_idx on public.claim_decisions (claim_id, created_at);

create trigger claim_decisions_forbid_change
before update or delete on public.claim_decisions
for each row execute function private.forbid_change();

create function private.is_original_decision_maker(p_claim_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.claim_decisions d where d.claim_id = p_claim_id and d.decided_by = p_user_id)
    or exists (select 1 from public.claim_reviews r where r.claim_id = p_claim_id and r.reviewer_id = p_user_id);
$$;

-- ---------------------------------------------------------------------------
-- Verification commands
-- ---------------------------------------------------------------------------

create function public.assign_claim_reviewer(
  p_claim_id uuid,
  p_reviewer_id uuid,
  p_kind public.review_kind
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claim public.contribution_claims;
  v_actor uuid;
  v_id uuid;
begin
  select * into v_claim from public.contribution_claims where id = p_claim_id for update;

  if v_claim.id is null then
    raise exception 'Claim % not found', p_claim_id;
  end if;

  v_actor := private.require_role(array['verification_lead']::public.app_role[], v_claim.cohort_id);

  if private.is_claim_party(p_claim_id, v_actor) then
    raise exception 'Separation of duties: authors cannot route their own claim' using errcode = '42501';
  end if;

  if v_claim.status not in ('submitted', 'evidence_checks', 'in_review', 'awaiting_signoff') then
    raise exception 'Claim is % and cannot receive reviewers', v_claim.status;
  end if;

  insert into public.claim_reviewer_assignments (claim_id, reviewer_id, review_kind, assigned_by)
  values (p_claim_id, p_reviewer_id, p_kind, v_actor)
  returning id into v_id;

  if v_claim.status in ('submitted', 'evidence_checks') then
    update public.contribution_claims set status = 'in_review' where id = p_claim_id;
  end if;

  perform private.record_audit(
    'contribution.reviewer.assigned', 'claim_reviewer_assignments', v_id, v_claim.cohort_id, null, null,
    jsonb_build_object('claim_id', p_claim_id, 'review_kind', p_kind)
  );

  return v_id;
end;
$$;

create function public.end_claim_reviewer_assignment(p_assignment_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_assignment public.claim_reviewer_assignments;
  v_claim public.contribution_claims;
begin
  select * into v_assignment from public.claim_reviewer_assignments where id = p_assignment_id for update;
  select * into v_claim from public.contribution_claims where id = v_assignment.claim_id;

  perform private.require_role(array['verification_lead']::public.app_role[], v_claim.cohort_id);

  update public.claim_reviewer_assignments
  set ended_at = now(), end_reason = p_reason
  where id = p_assignment_id and ended_at is null;
end;
$$;

-- p_scores: {"<criterion_key>": {"score": <number>, "reason": "<text>"}, ...}
create function public.submit_claim_review(
  p_assignment_id uuid,
  p_scores jsonb,
  p_recommendation public.review_recommendation,
  p_rationale text,
  p_recommended_tier public.contribution_tier default null,
  p_critical_failure boolean default false,
  p_critical_failure_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_assignment public.claim_reviewer_assignments;
  v_policy public.policy_versions;
  v_criteria jsonb;
  v_threshold numeric;
  v_criterion jsonb;
  v_entry jsonb;
  v_total numeric := 0;
  v_review_id uuid;
begin
  select * into v_assignment from public.claim_reviewer_assignments where id = p_assignment_id for update;

  if v_assignment.id is null or v_assignment.ended_at is not null or v_assignment.reviewer_id <> v_actor then
    raise exception 'You do not hold an active assignment for this review' using errcode = '42501';
  end if;

  -- Authorization is re-checked: grants or conflicts may have changed since assignment.
  if not private.reviewer_is_eligible(v_assignment.claim_id, v_actor, v_assignment.review_kind) then
    raise exception 'Stale authorization: you are no longer an eligible reviewer for this claim'
      using errcode = '42501';
  end if;

  v_policy := private.active_policy_version('quality_rubric');
  v_criteria := private.policy_value(v_policy.id, array['criteria']);
  v_threshold := (private.policy_value(v_policy.id, array['pass_threshold']))::numeric;

  if jsonb_typeof(v_criteria) <> 'array' then
    raise exception 'quality_rubric.criteria must be an array of {key, max}';
  end if;

  if (select count(*) from jsonb_object_keys(p_scores)) <> jsonb_array_length(v_criteria) then
    raise exception 'Scores must cover exactly the % rubric criteria', jsonb_array_length(v_criteria);
  end if;

  for v_criterion in select * from jsonb_array_elements(v_criteria) loop
    v_entry := p_scores -> (v_criterion ->> 'key');

    if v_entry is null then
      raise exception 'Missing score for criterion %', v_criterion ->> 'key';
    end if;

    if (v_entry ->> 'score')::numeric > (v_criterion ->> 'max')::numeric then
      raise exception 'Score for % exceeds its maximum of %', v_criterion ->> 'key', v_criterion ->> 'max';
    end if;

    v_total := v_total + (v_entry ->> 'score')::numeric;
  end loop;

  insert into public.claim_reviews (
    claim_id, assignment_id, reviewer_id, review_kind, policy_version_id, total_score, pass_threshold,
    critical_failure, critical_failure_notes, passed, recommendation, recommended_tier, rationale
  )
  values (
    v_assignment.claim_id, v_assignment.id, v_actor, v_assignment.review_kind, v_policy.id, v_total, v_threshold,
    p_critical_failure, p_critical_failure_notes, (v_total >= v_threshold and not p_critical_failure),
    p_recommendation, p_recommended_tier, p_rationale
  )
  returning id into v_review_id;

  insert into public.claim_review_scores (review_id, criterion_key, score, max_score, reason)
  select
    v_review_id,
    c ->> 'key',
    (p_scores -> (c ->> 'key') ->> 'score')::numeric,
    (c ->> 'max')::numeric,
    p_scores -> (c ->> 'key') ->> 'reason'
  from jsonb_array_elements(v_criteria) c;

  perform private.record_audit(
    'contribution.review.submitted', 'claim_reviews', v_review_id, null, null, v_policy.id,
    jsonb_build_object('claim_id', v_assignment.claim_id, 'review_kind', v_assignment.review_kind)
  );

  return v_review_id;
end;
$$;

create function public.set_claim_status(
  p_claim_id uuid,
  p_status public.contribution_claim_status,
  p_safe_explanation text,
  p_internal_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_claim public.contribution_claims;
  v_actor uuid;
begin
  select * into v_claim from public.contribution_claims where id = p_claim_id for update;

  if v_claim.id is null then
    raise exception 'Claim % not found', p_claim_id;
  end if;

  v_actor := private.require_role(array['verification_lead']::public.app_role[], v_claim.cohort_id);

  if private.is_claim_party(p_claim_id, v_actor) then
    raise exception 'Separation of duties: authors cannot process their own claim' using errcode = '42501';
  end if;

  if p_status not in ('evidence_checks', 'in_review', 'awaiting_signoff', 'needs_evidence', 'held') then
    raise exception 'Use finalize_contribution_claim for %', p_status;
  end if;

  if v_claim.status in ('approved', 'declined', 'withdrawn', 'tracking') then
    raise exception 'Claim is % and cannot move to %', v_claim.status, p_status;
  end if;

  if p_status = 'held' and p_internal_note is null then
    raise exception 'An integrity hold needs a private reason';
  end if;

  if p_internal_note is not null then
    insert into public.claim_internal_notes (claim_id, author_id, body)
    values (p_claim_id, v_actor, p_internal_note);
  end if;

  update public.contribution_claims
  set status = p_status, safe_explanation = p_safe_explanation
  where id = p_claim_id;

  perform private.record_audit(
    'contribution.claim.' || p_status::text, 'contribution_claims', p_claim_id, v_claim.cohort_id
  );
end;
$$;

grant execute on function public.assign_claim_reviewer(uuid, uuid, public.review_kind) to authenticated;
grant execute on function public.end_claim_reviewer_assignment(uuid, text) to authenticated;
grant execute on function public.submit_claim_review(uuid, jsonb, public.review_recommendation, text, public.contribution_tier, boolean, text) to authenticated;
grant execute on function public.set_claim_status(uuid, public.contribution_claim_status, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Appeals
-- ---------------------------------------------------------------------------

create type public.appeal_status as enum (
  'draft', 'submitted', 'acknowledged', 'under_review', 'upheld', 'changed', 'withdrawn'
);
create type public.appeal_outcome as enum ('upheld', 'changed');

create table public.appeals (
  id uuid primary key default gen_random_uuid(),
  claim_id uuid not null references public.contribution_claims (id),
  claim_decision_id uuid not null references public.claim_decisions (id),
  appellant_id uuid not null references public.profiles (id),
  grounds text not null check (char_length(grounds) between 1 and 20000),
  additional_evidence text check (char_length(additional_evidence) <= 20000),
  status public.appeal_status not null default 'draft',
  submitted_at timestamptz,
  acknowledged_at timestamptz,
  acknowledged_by uuid references public.profiles (id),
  delay_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appeals_decision_key unique (claim_decision_id, appellant_id),
  constraint appeals_submitted_check check (status = 'draft' or status = 'withdrawn' or submitted_at is not null),
  constraint appeals_acknowledged_check
    check ((acknowledged_at is null) = (acknowledged_by is null))
);

comment on table public.appeals is
  'Targets: acknowledgment within three working days, decision within ten days; delay_reason records any overrun.';

create index appeals_status_idx on public.appeals (status, submitted_at);
create index appeals_claim_idx on public.appeals (claim_id);

create trigger appeals_set_updated_at
before update on public.appeals
for each row execute function private.set_updated_at();

create trigger appeals_forbid_delete
before delete on public.appeals
for each row execute function private.forbid_delete();

create function private.latest_claim_decision(p_claim_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select d.id from public.claim_decisions d
  where d.claim_id = p_claim_id
    and not exists (select 1 from public.claim_decisions n where n.supersedes_decision_id = d.id)
  order by d.created_at desc
  limit 1;
$$;

create function private.decision_belongs_to_claim(p_decision_id uuid, p_claim_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.claim_decisions where id = p_decision_id and claim_id = p_claim_id);
$$;

-- Claimants cannot read internal decision rationale, so the appealed decision
-- defaults to the claim's current decision.
create function private.guard_appeal()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.claim_decision_id := coalesce(new.claim_decision_id, private.latest_claim_decision(new.claim_id));

    if new.claim_decision_id is null then
      raise exception 'Only decided claims can be appealed';
    end if;

    if not private.is_claim_party(new.claim_id, new.appellant_id) then
      raise exception 'Only a claim author can appeal its decision';
    end if;
    if not private.decision_belongs_to_claim(new.claim_decision_id, new.claim_id) then
      raise exception 'The appealed decision belongs to a different claim';
    end if;
  elsif (new.claim_id, new.claim_decision_id, new.appellant_id) is distinct from (old.claim_id, old.claim_decision_id, old.appellant_id) then
    raise exception 'Appeal identity cannot change';
  end if;

  if private.is_api_write() then
    if tg_op = 'INSERT' and new.status not in ('draft', 'submitted') then
      raise exception 'Appeals start as draft or submitted';
    end if;
    if tg_op = 'UPDATE' then
      if not (old.status = 'draft' and new.status in ('draft', 'submitted', 'withdrawn'))
         and not (old.status in ('submitted', 'acknowledged', 'under_review') and new.status = 'withdrawn') then
        raise exception 'Appellants cannot move an appeal from % to %', old.status, new.status;
      end if;
      if old.status <> 'draft'
         and (new.grounds, new.additional_evidence) is distinct from (old.grounds, old.additional_evidence) then
        raise exception 'Submitted appeals cannot be edited';
      end if;
      if (new.acknowledged_at, new.acknowledged_by, new.delay_reason)
         is distinct from (old.acknowledged_at, old.acknowledged_by, old.delay_reason) then
        raise exception 'Appellants cannot change case handling fields';
      end if;
    end if;
  end if;

  if new.status = 'submitted' and new.submitted_at is null then
    new.submitted_at := now();
  end if;

  return new;
end;
$$;

create trigger appeals_guard
before insert or update on public.appeals
for each row execute function private.guard_appeal();

create table public.appeal_panel_assignments (
  id uuid primary key default gen_random_uuid(),
  appeal_id uuid not null references public.appeals (id),
  panelist_id uuid not null references public.profiles (id),
  assigned_by uuid not null references public.profiles (id),
  assigned_at timestamptz not null default now(),
  ended_at timestamptz,
  end_reason text,
  constraint appeal_panel_assignments_not_self_check check (assigned_by <> panelist_id),
  constraint appeal_panel_assignments_end_check check ((ended_at is null) = (end_reason is null))
);

create unique index appeal_panel_assignments_active_idx
  on public.appeal_panel_assignments (appeal_id, panelist_id)
  where ended_at is null;

create trigger appeal_panel_assignments_forbid_delete
before delete on public.appeal_panel_assignments
for each row execute function private.forbid_delete();

create function private.panelist_is_eligible(p_appeal_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
      select 1
      from public.appeals a
      join public.contribution_claims c on c.id = a.claim_id
      where a.id = p_appeal_id
        and private.user_has_role(p_user_id, array['appeals_panel']::public.app_role[], c.cohort_id)
        and not private.is_original_decision_maker(a.claim_id, p_user_id)
        and not private.is_conflicted_for_claim(a.claim_id, p_user_id)
    );
$$;

create function private.guard_panel_assignment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.ended_at is not null
       or (new.appeal_id, new.panelist_id, new.assigned_by, new.assigned_at)
          is distinct from (old.appeal_id, old.panelist_id, old.assigned_by, old.assigned_at) then
      raise exception 'Panel assignments can only be ended';
    end if;
    return new;
  end if;

  if not private.panelist_is_eligible(new.appeal_id, new.panelist_id) then
    raise exception 'Panelist must hold an appeals grant and must not have made or reviewed the original decision'
      using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger appeal_panel_assignments_guard
before insert or update on public.appeal_panel_assignments
for each row execute function private.guard_panel_assignment();

create function private.is_appeal_panelist(p_appeal_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.appeal_panel_assignments p
    where p.appeal_id = p_appeal_id
      and p.panelist_id = (select auth.uid())
      and p.ended_at is null
  );
$$;

create table public.appeal_decisions (
  id uuid primary key default gen_random_uuid(),
  appeal_id uuid not null unique references public.appeals (id),
  outcome public.appeal_outcome not null,
  reason text not null check (char_length(reason) between 1 and 20000),
  remedy_summary text,
  decided_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  constraint appeal_decisions_remedy_check check (outcome <> 'changed' or remedy_summary is not null)
);

create trigger appeal_decisions_forbid_change
before update or delete on public.appeal_decisions
for each row execute function private.forbid_change();

create function public.assign_appeal_panelist(p_appeal_id uuid, p_panelist_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_appeal public.appeals;
  v_claim public.contribution_claims;
  v_actor uuid;
  v_id uuid;
begin
  select * into v_appeal from public.appeals where id = p_appeal_id for update;
  select * into v_claim from public.contribution_claims where id = v_appeal.claim_id;

  if v_appeal.id is null or v_appeal.status not in ('submitted', 'acknowledged', 'under_review') then
    raise exception 'Appeal % is not open', p_appeal_id;
  end if;

  v_actor := private.require_role(array['governance']::public.app_role[], v_claim.cohort_id);

  if private.is_original_decision_maker(v_appeal.claim_id, v_actor) then
    raise exception 'Original decision makers recuse from appeal routing' using errcode = '42501';
  end if;

  insert into public.appeal_panel_assignments (appeal_id, panelist_id, assigned_by)
  values (p_appeal_id, p_panelist_id, v_actor)
  returning id into v_id;

  perform private.record_audit(
    'appeal.panelist.assigned', 'appeal_panel_assignments', v_id, v_claim.cohort_id
  );

  return v_id;
end;
$$;

create function public.acknowledge_appeal(p_appeal_id uuid, p_delay_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_appeal_panelist(p_appeal_id) then
    raise exception 'Only an assigned panelist can acknowledge this appeal' using errcode = '42501';
  end if;

  update public.appeals
  set status = 'acknowledged',
      acknowledged_at = now(),
      acknowledged_by = (select auth.uid()),
      delay_reason = coalesce(p_delay_reason, delay_reason)
  where id = p_appeal_id and status = 'submitted';

  if not found then
    raise exception 'Appeal % is not awaiting acknowledgment', p_appeal_id;
  end if;
end;
$$;

-- Records the panel outcome. A changed outcome is applied through
-- correct_contribution_award (wallets migration), linked to this decision.
create function public.decide_appeal(
  p_appeal_id uuid,
  p_outcome public.appeal_outcome,
  p_reason text,
  p_remedy_summary text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_appeal public.appeals;
  v_claim public.contribution_claims;
  v_id uuid;
begin
  select * into v_appeal from public.appeals where id = p_appeal_id for update;
  select * into v_claim from public.contribution_claims where id = v_appeal.claim_id;

  if v_appeal.id is null or v_appeal.status not in ('acknowledged', 'under_review') then
    raise exception 'Appeal % is not ready for a decision', p_appeal_id;
  end if;

  if not private.is_appeal_panelist(p_appeal_id) or not private.panelist_is_eligible(p_appeal_id, v_actor) then
    raise exception 'Stale or missing authorization: only an eligible, independent panelist can decide'
      using errcode = '42501';
  end if;

  insert into public.appeal_decisions (appeal_id, outcome, reason, remedy_summary, decided_by)
  values (p_appeal_id, p_outcome, p_reason, p_remedy_summary, v_actor)
  returning id into v_id;

  update public.appeals set status = p_outcome::text::public.appeal_status where id = p_appeal_id;

  perform private.record_audit(
    'appeal.decided', 'appeal_decisions', v_id, v_claim.cohort_id, p_reason, null,
    jsonb_build_object('outcome', p_outcome, 'appeal_id', p_appeal_id)
  );

  return v_id;
end;
$$;

grant execute on function public.assign_appeal_panelist(uuid, uuid) to authenticated;
grant execute on function public.acknowledge_appeal(uuid, text) to authenticated;
grant execute on function public.decide_appeal(uuid, public.appeal_outcome, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.claim_evidence_checks enable row level security;
alter table public.claim_internal_notes enable row level security;
alter table public.claim_reviewer_assignments enable row level security;
alter table public.claim_reviews enable row level security;
alter table public.claim_review_scores enable row level security;
alter table public.claim_decisions enable row level security;
alter table public.appeals enable row level security;
alter table public.appeal_panel_assignments enable row level security;
alter table public.appeal_decisions enable row level security;

create function private.can_staff_claim(p_claim_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
      select 1 from public.contribution_claims c
      where c.id = p_claim_id
        and private.has_role(array['verification_lead', 'governance']::public.app_role[], c.cohort_id)
    )
    or private.is_assigned_reviewer(p_claim_id)
    or exists (
      select 1 from public.appeals a
      where a.claim_id = p_claim_id and private.is_appeal_panelist(a.id)
    );
$$;

create policy "claims: assigned reviewers and panelists read"
on public.contribution_claims for select to authenticated
using (private.can_staff_claim(id));

create policy "evidence checks: claim staff read"
on public.claim_evidence_checks for select to authenticated
using (private.can_staff_claim(claim_id));

create policy "evidence checks: verification staff record"
on public.claim_evidence_checks for insert to authenticated
with check (
  checked_by = (select auth.uid())
  and not private.is_claim_party(claim_id, (select auth.uid()))
  and (
    private.is_assigned_reviewer(claim_id)
    or exists (
      select 1 from public.contribution_claims c
      where c.id = claim_id
        and private.has_role(array['verification_lead']::public.app_role[], c.cohort_id)
    )
  )
);

create policy "internal notes: claim staff read"
on public.claim_internal_notes for select to authenticated
using (private.can_staff_claim(claim_id));

create policy "internal notes: claim staff write"
on public.claim_internal_notes for insert to authenticated
with check (author_id = (select auth.uid()) and private.can_staff_claim(claim_id));

create policy "reviewer assignments: claim staff read"
on public.claim_reviewer_assignments for select to authenticated
using (private.can_staff_claim(claim_id));

create policy "reviews: verification leads, governance and panelists read"
on public.claim_reviews for select to authenticated
using (
  exists (
    select 1 from public.contribution_claims c
    where c.id = claim_id
      and private.has_role(array['verification_lead', 'governance']::public.app_role[], c.cohort_id)
  )
  or exists (select 1 from public.appeals a where a.claim_id = claim_reviews.claim_id and private.is_appeal_panelist(a.id))
);

-- Independent reviewers see other reviews only after submitting their own.
create function private.has_reviewed_claim(p_claim_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.claim_reviews r
    where r.claim_id = p_claim_id and r.reviewer_id = (select auth.uid())
  );
$$;

create policy "reviews: reviewers read others after submitting their own"
on public.claim_reviews for select to authenticated
using (private.has_reviewed_claim(claim_id));

create policy "review scores: readers of the review"
on public.claim_review_scores for select to authenticated
using (exists (select 1 from public.claim_reviews r where r.id = review_id));

create policy "decisions: claim staff read"
on public.claim_decisions for select to authenticated
using (private.can_staff_claim(claim_id));

create policy "appeals: appellants manage own"
on public.appeals for all to authenticated
using (appellant_id = (select auth.uid()))
with check (appellant_id = (select auth.uid()));

create policy "appeals: panelists and oversight read"
on public.appeals for select to authenticated
using (
  private.is_appeal_panelist(id)
  or exists (
    select 1 from public.contribution_claims c
    where c.id = claim_id
      and private.has_role(array['governance', 'verification_lead']::public.app_role[], c.cohort_id)
  )
);

create policy "panel assignments: appellants, panelists and governance read"
on public.appeal_panel_assignments for select to authenticated
using (
  exists (
    select 1 from public.appeals a
    join public.contribution_claims c on c.id = a.claim_id
    where a.id = appeal_id
      and (a.appellant_id = (select auth.uid())
           or private.is_appeal_panelist(a.id)
           or private.has_role(array['governance']::public.app_role[], c.cohort_id))
  )
);

create policy "appeal decisions: readers of the appeal"
on public.appeal_decisions for select to authenticated
using (exists (select 1 from public.appeals a where a.id = appeal_id));

grant execute on all functions in schema private to authenticated, service_role;
