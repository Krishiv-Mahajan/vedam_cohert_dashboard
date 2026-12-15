-- Preserve previous evidence and evaluations. The nullable link distinguishes
-- workflow-created reattempts from historical data imported before F24.
alter table public.assessment_submissions
  add column previous_attempt_id uuid unique references public.assessment_submissions(id);

revoke insert, update, delete on public.assessment_evaluator_assignments, public.assessment_evaluations
  from public, anon, authenticated;
drop policy "evaluator assignments: curriculum leads assign" on public.assessment_evaluator_assignments;
drop policy "evaluations: assigned evaluators sign" on public.assessment_evaluations;

create or replace function public.save_assessment_evidence(
  p_definition_id uuid, p_membership_id uuid, p_action text,
  p_evidence text default null, p_links jsonb default '[]'::jsonb,
  p_expected_updated_at timestamptz default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_membership public.cohort_memberships;
  v_definition public.assessment_definitions;
  v_attempt public.assessment_submissions;
  v_previous_id uuid;
  v_text text := case when p_evidence ~ '[^[:space:]]' then btrim(p_evidence) end;
  v_status public.assessment_submission_status;
  v_links jsonb := p_links;
begin
  select * into v_membership from public.cohort_memberships
  where id = p_membership_id and user_id = v_actor and status in ('active', 'paused')
  for share;
  if not found then
    raise exception 'Assessment unavailable' using errcode = '42501';
  end if;

  select * into v_definition from public.assessment_definitions
  where id = p_definition_id and cohort_id = v_membership.cohort_id
    and kind <> 'graduation_review' and (status = 'published' or p_action = 'withdraw')
  for share;
  if not found then
    raise exception 'Assessment unavailable' using errcode = '42501';
  end if;

  if p_action is null or p_action not in ('draft', 'submit', 'withdraw', 'reattempt') then
    raise exception 'Invalid assessment action' using errcode = '22023';
  end if;
  if p_action in ('draft', 'submit') then
    if char_length(v_text) > 50000 or jsonb_typeof(v_links) is distinct from 'array'
       or octet_length(v_links::text) > 18000 then
      raise exception 'Invalid assessment evidence' using errcode = '22023';
    end if;
    if jsonb_array_length(v_links) > 8 or exists (
      select 1 from jsonb_array_elements(v_links) link
      where jsonb_typeof(link) <> 'string'
        or (link #>> '{}') !~* '^https://'
        or not private.is_project_evidence_url(link #>> '{}')
    ) then
      raise exception 'Assessment links must be valid HTTPS addresses' using errcode = '22023';
    end if;
    if p_action = 'submit' and v_text is null and jsonb_array_length(v_links) = 0 then
      raise exception 'Add evidence before submitting' using errcode = 'P2404';
    end if;
  end if;

  -- The natural key lets the first save be replayed without creating another attempt.
  perform pg_advisory_xact_lock(hashtextextended(
    'f24-assessment-evidence:' || p_definition_id::text || ':' || p_membership_id::text, 0
  ));
  select * into v_attempt from public.assessment_submissions
  where definition_id = p_definition_id and membership_id = p_membership_id
  order by attempt_number desc
  limit 1
  for update;

  if p_action = 'reattempt' then
    if v_attempt.status = 'draft' and v_attempt.previous_attempt_id is not null and exists (
      select 1 from public.assessment_submissions p
      where p.id = v_attempt.previous_attempt_id and p.updated_at = p_expected_updated_at
    ) then
      return v_attempt.id;
    end if;
    if v_attempt.id is null or v_attempt.updated_at is distinct from p_expected_updated_at
       or not (
         (v_attempt.status = 'withdrawn' and v_attempt.previous_attempt_id is not null)
         or (v_attempt.status = 'evaluated'
             and exists (select 1 from public.assessment_evaluations e where e.submission_id = v_attempt.id)
             and not exists (select 1 from public.assessment_evaluations e
                             where e.submission_id = v_attempt.id and e.outcome = 'competent'))
       ) then
      raise exception 'A signed remediation outcome is required for a new attempt' using errcode = 'P2405';
    end if;

    v_previous_id := v_attempt.id;
    insert into public.assessment_submissions
      (definition_id, membership_id, attempt_number, previous_attempt_id)
    values (p_definition_id, p_membership_id, v_attempt.attempt_number + 1, v_previous_id)
    returning * into v_attempt;
    perform private.record_audit('assessment.evidence.reattempt', 'assessment_submissions',
      v_attempt.id, v_membership.cohort_id, null, null,
      jsonb_build_object('previous_attempt_id', v_previous_id));
    return v_attempt.id;
  end if;

  v_status := case p_action when 'submit' then 'submitted' when 'withdraw' then 'withdrawn' else 'draft' end;
  if found then
    if v_attempt.attempt_number <> 1 and v_attempt.previous_attempt_id is null then
      raise exception 'Assessment evidence changed' using errcode = 'P2401';
    end if;
    if v_attempt.status = 'withdrawn' and p_action = 'withdraw' then
      return v_attempt.id;
    end if;
    if v_attempt.status = v_status and (v_attempt.evidence, v_attempt.links) is not distinct from (v_text, v_links)
       and (v_status = 'submitted' or p_expected_updated_at is null) then
      return v_attempt.id;
    end if;
    if v_attempt.updated_at is distinct from p_expected_updated_at
       or v_attempt.status not in ('draft', 'submitted')
       or (v_attempt.status = 'submitted' and p_action <> 'withdraw') then
      raise exception 'Assessment evidence changed' using errcode = 'P2401';
    end if;

    update public.assessment_submissions
    set status = v_status,
        evidence = case when p_action = 'withdraw' then v_attempt.evidence else v_text end,
        links = case when p_action = 'withdraw' then v_attempt.links else v_links end
    where id = v_attempt.id returning * into v_attempt;
  else
    if p_expected_updated_at is not null or p_action = 'withdraw' then
      raise exception 'Assessment evidence changed' using errcode = 'P2401';
    end if;
    insert into public.assessment_submissions (definition_id, membership_id, attempt_number, status, evidence, links)
    values (p_definition_id, p_membership_id, 1, v_status, v_text, v_links)
    returning * into v_attempt;
  end if;

  perform private.record_audit(
    'assessment.evidence.' || v_status::text, 'assessment_submissions', v_attempt.id, v_membership.cohort_id
  );
  return v_attempt.id;
end;
$$;

create or replace function private.evaluator_is_eligible(p_submission_id uuid, p_evaluator_id uuid)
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
    join public.assessment_definitions d on d.id = s.definition_id and d.cohort_id = m.cohort_id
    where s.id = p_submission_id
      and d.kind <> 'graduation_review'
      and m.user_id <> p_evaluator_id
      and not private.is_conflicted(p_evaluator_id, m.user_id, null, null)
      and (
        private.user_has_role(p_evaluator_id,
          array['curriculum_lead', 'track_lead', 'technical_lead', 'mentor', 'governance']::public.app_role[],
          m.cohort_id)
        or exists (
          select 1 from public.track_placements tp
          join public.cohort_tracks ct on ct.id = tp.cohort_track_id and ct.cohort_id = m.cohort_id
          where tp.membership_id = m.id and tp.status = 'active'
            and private.user_has_role(p_evaluator_id, array['track_lead', 'technical_lead']::public.app_role[],
              null, ct.track_id, ct.id)
        )
        or exists (
          select 1 from public.pod_memberships pm
          where pm.membership_id = m.id and pm.status = 'active'
            and private.user_has_role(p_evaluator_id, array['mentor']::public.app_role[],
              p_pod_id => pm.pod_id)
        )
      )
  );
$$;

create or replace function private.is_assigned_evaluator(p_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assessment_evaluator_assignments a
    join public.assessment_submissions s on s.id = a.submission_id
    where a.submission_id = p_submission_id and a.evaluator_id = (select auth.uid()) and a.ended_at is null
      and s.submitted_at is not null and s.status in ('submitted', 'evaluated')
      and private.evaluator_is_eligible(p_submission_id, a.evaluator_id)
  );
$$;

alter policy "evaluator assignments: learners, supervisors and evaluators read"
  on public.assessment_evaluator_assignments
  using (
    (evaluator_id = (select auth.uid()) and (ended_at is not null or private.is_assigned_evaluator(submission_id)))
    or exists (
      select 1 from public.assessment_submissions s
      where s.id = submission_id
        and (private.owns_membership(s.membership_id) or private.can_supervise_membership(s.membership_id))
    )
  );

create policy "assessment definitions: assigned evaluators read"
  on public.assessment_definitions for select to authenticated
  using (status <> 'draft' and exists (
    select 1 from public.assessment_submissions s
    where s.definition_id = assessment_definitions.id and private.is_assigned_evaluator(s.id)
  ));

-- Acquire the same submission lock before any assignment or decision changes.
-- Optional locking keeps candidate lookups read-only.
create function private.assessment_review_cohort(p_submission_id uuid, p_lock boolean)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cohort_id uuid;
begin
  select m.cohort_id into v_cohort_id
  from public.assessment_submissions s
  join public.cohort_memberships m on m.id = s.membership_id
  join public.assessment_definitions d on d.id = s.definition_id and d.cohort_id = m.cohort_id
  where s.id = p_submission_id and m.user_id <> (select auth.uid())
    and s.submitted_at is not null and s.status = 'submitted' and d.kind <> 'graduation_review'
    and private.has_role(array['governance', 'curriculum_lead']::public.app_role[], m.cohort_id);
  if not found then
    raise exception 'Submitted assessment unavailable for assignment' using errcode = '42501';
  end if;
  if p_lock then
    perform 1 from public.assessment_submissions
    where id = p_submission_id and status = 'submitted' and submitted_at is not null
    for update;
    if not found then
      raise exception 'Submitted assessment unavailable for assignment' using errcode = '42501';
    end if;
  end if;
  return v_cohort_id;
end;
$$;
revoke all on function private.assessment_review_cohort(uuid, boolean) from public, anon, authenticated;

create function public.list_assessment_evaluators(p_submission_id uuid, p_name text default '')
returns table (evaluator_id uuid, display_name text)
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.assessment_review_cohort(p_submission_id, false);
  if p_name is null or char_length(p_name) > 100 then
    raise exception 'Invalid evaluator search' using errcode = '22023';
  end if;
  return query
  select p.id, p.display_name
  from public.profiles p
  where p.id <> (select auth.uid())
    and strpos(lower(coalesce(p.display_name, '')), lower(p_name)) > 0
    and exists (
      select 1 from public.role_grants g where g.user_id = p.id and g.status = 'active'
        and g.role in ('curriculum_lead', 'track_lead', 'technical_lead', 'mentor', 'governance')
    )
    and private.evaluator_is_eligible(p_submission_id, p.id)
  order by p.display_name, p.id
  limit 50;
end;
$$;

create function public.assign_assessment_evaluator(p_submission_id uuid, p_evaluator_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cohort_id uuid := private.assessment_review_cohort(p_submission_id, true);
  v_actor uuid := (select auth.uid());
  v_id uuid;
begin
  if p_evaluator_id is not distinct from v_actor or not private.evaluator_is_eligible(p_submission_id, p_evaluator_id) then
    raise exception 'Evaluator is not an eligible, unconflicted assessor for this learner' using errcode = '42501';
  end if;
  select id into v_id from public.assessment_evaluator_assignments
  where submission_id = p_submission_id and evaluator_id = p_evaluator_id and ended_at is null;
  if found then
    return v_id;
  end if;
  if exists (select 1 from public.assessment_evaluator_assignments where submission_id = p_submission_id and ended_at is null) then
    raise exception 'End the active assignment before assigning another evaluator' using errcode = 'P2406';
  end if;

  insert into public.assessment_evaluator_assignments (submission_id, evaluator_id, assigned_by)
  values (p_submission_id, p_evaluator_id, v_actor) returning id into v_id;
  perform private.record_audit('assessment.evaluator.assigned', 'assessment_evaluator_assignments', v_id, v_cohort_id);
  return v_id;
end;
$$;

create function public.end_assessment_evaluator(p_submission_id uuid, p_assignment_id uuid, p_reason text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cohort_id uuid := private.assessment_review_cohort(p_submission_id, true);
  v_assignment public.assessment_evaluator_assignments;
  v_reason text := btrim(p_reason);
begin
  if v_reason is null or v_reason !~ '[^[:space:]]' or char_length(v_reason) > 2000 then
    raise exception 'Provide a reason for ending the assignment' using errcode = '22023';
  end if;
  select * into v_assignment from public.assessment_evaluator_assignments
  where id = p_assignment_id and submission_id = p_submission_id;
  if not found or (v_assignment.ended_at is not null and v_assignment.end_reason is distinct from v_reason) then
    raise exception 'Assessment assignment changed' using errcode = 'P2401';
  end if;
  if v_assignment.ended_at is null then
    update public.assessment_evaluator_assignments set ended_at = clock_timestamp(), end_reason = v_reason
    where id = v_assignment.id;
    perform private.record_audit('assessment.evaluator.ended', 'assessment_evaluator_assignments', v_assignment.id, v_cohort_id);
  end if;
  return v_assignment.id;
end;
$$;

create function public.sign_assessment_evaluation(
  p_submission_id uuid, p_assignment_id uuid, p_outcome public.assessment_outcome, p_feedback text,
  p_individual_explanation text default null, p_failure_evidence text default null, p_remediation_plan text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_submission public.assessment_submissions;
  v_evaluation public.assessment_evaluations;
  v_definition public.assessment_definitions;
  v_text text := btrim(p_feedback);
  v_individual text := case when p_individual_explanation ~ '[^[:space:]]' then btrim(p_individual_explanation) end;
  v_failure text := case when p_failure_evidence ~ '[^[:space:]]' then btrim(p_failure_evidence) end;
  v_remediation text := case when p_remediation_plan ~ '[^[:space:]]' then btrim(p_remediation_plan) end;
begin
  if v_actor is null or not exists (
    select 1 from public.assessment_evaluator_assignments a where a.id = p_assignment_id
      and a.submission_id = p_submission_id and a.evaluator_id = v_actor
  ) then
    raise exception 'Only an assigned, unconflicted evaluator can sign this assessment' using errcode = '42501';
  end if;
  select * into v_submission from public.assessment_submissions where id = p_submission_id for update;
  if not exists (
    select 1 from public.assessment_evaluator_assignments a where a.id = p_assignment_id
      and a.submission_id = p_submission_id and a.evaluator_id = v_actor and a.ended_at is null
  ) or not private.evaluator_is_eligible(p_submission_id, v_actor) then
    raise exception 'Only an assigned, unconflicted evaluator can sign this assessment' using errcode = '42501';
  end if;
  if v_submission.submitted_at is null or v_submission.status not in ('submitted', 'evaluated') then
    raise exception 'Submitted assessment unavailable for evaluation' using errcode = 'P2401';
  end if;

  if p_outcome is null or v_text is null or v_text !~ '[^[:space:]]' or char_length(v_text) > 20000
     or char_length(v_individual) > 20000 or char_length(v_failure) > 20000 or char_length(v_remediation) > 20000
     or (p_outcome <> 'competent' and v_remediation is null) then
    raise exception 'Provide feedback and remediation for an incomplete assessment' using errcode = '22023';
  end if;
  select * into v_definition from public.assessment_definitions where id = v_submission.definition_id;
  if v_definition.kind in ('capstone', 'technical_defense') and (v_individual is null or v_failure is null) then
    raise exception 'Capstone and defense evaluations need individual explanation and failure evidence' using errcode = '22023';
  end if;

  if v_submission.status = 'evaluated' then
    select * into v_evaluation from public.assessment_evaluations e
    where e.submission_id = p_submission_id and e.evaluator_id = v_actor
      and (e.outcome, e.feedback, e.individual_explanation, e.failure_evidence, e.remediation_plan)
        is not distinct from (p_outcome, v_text, v_individual, v_failure, v_remediation)
    order by e.signed_at, e.id limit 1;
    if found then
      return v_evaluation.id;
    end if;
    raise exception 'A signed assessment outcome cannot be changed' using errcode = 'P2401';
  end if;
  insert into public.assessment_evaluations
    (submission_id, evaluator_id, outcome, feedback, individual_explanation, failure_evidence, remediation_plan)
  values (p_submission_id, v_actor, p_outcome, v_text, v_individual, v_failure, v_remediation)
  returning * into v_evaluation;
  perform private.record_audit('assessment.evaluation.signed', 'assessment_evaluations',
    v_evaluation.id, v_definition.cohort_id);
  return v_evaluation.id;
end;
$$;

revoke all on function public.list_assessment_evaluators(uuid, text),
  public.assign_assessment_evaluator(uuid, uuid), public.end_assessment_evaluator(uuid, uuid, text),
  public.sign_assessment_evaluation(uuid, uuid, public.assessment_outcome, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.list_assessment_evaluators(uuid, text),
  public.assign_assessment_evaluator(uuid, uuid), public.end_assessment_evaluator(uuid, uuid, text),
  public.sign_assessment_evaluation(uuid, uuid, public.assessment_outcome, text, text, text, text)
  to authenticated;
