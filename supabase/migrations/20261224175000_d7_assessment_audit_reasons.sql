-- Fix D7: Populate audit_events.reason for assessment evidence submission,
-- reattempt, evaluator assignment, and evaluator assignment ending.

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
  v_reason text;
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
         (v_attempt.status = 'withdrawn' and v_attempt.submitted_at is not null
           and (v_attempt.attempt_number = 1 or v_attempt.previous_attempt_id is not null))
         or (v_attempt.status = 'evaluated'
             and coalesce(private.authoritative_assessment_outcome(v_attempt.id) <> 'competent', false))
       ) then
      raise exception 'Withdraw submitted evidence or receive a signed remediation outcome before starting another attempt' using errcode = 'P2405';
    end if;

    v_previous_id := v_attempt.id;
    insert into public.assessment_submissions
      (definition_id, membership_id, attempt_number, previous_attempt_id)
    values (p_definition_id, p_membership_id, v_attempt.attempt_number + 1, v_previous_id)
    returning * into v_attempt;
    perform private.record_audit('assessment.evidence.reattempt', 'assessment_submissions',
      v_attempt.id, v_membership.cohort_id, 'Learner started assessment reattempt', null,
      jsonb_build_object('previous_attempt_id', v_previous_id));
    return v_attempt.id;
  end if;

  v_status := case p_action when 'submit' then 'submitted' when 'withdraw' then 'withdrawn' else 'draft' end;
  v_reason := case p_action
    when 'submit' then 'Learner submitted assessment evidence'
    when 'withdraw' then 'Learner withdrew assessment evidence'
    else 'Learner saved assessment evidence draft'
  end;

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
    'assessment.evidence.' || v_status::text,
    'assessment_submissions',
    v_attempt.id,
    v_membership.cohort_id,
    v_reason
  );
  return v_attempt.id;
end;
$$;

create or replace function public.assign_assessment_evaluator(p_submission_id uuid, p_evaluator_id uuid)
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
  perform private.record_audit(
    'assessment.evaluator.assigned',
    'assessment_evaluator_assignments',
    v_id,
    v_cohort_id,
    'Assigned independent evaluator for assessment submission'
  );
  return v_id;
end;
$$;

create or replace function public.end_assessment_evaluator(p_submission_id uuid, p_assignment_id uuid, p_reason text)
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
    perform private.record_audit(
      'assessment.evaluator.ended',
      'assessment_evaluator_assignments',
      v_assignment.id,
      v_cohort_id,
      v_reason
    );
  end if;
  return v_assignment.id;
end;
$$;
