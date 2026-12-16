-- Reuse the F23 URL contract. Keep existing assessor entry points scoped to
-- submitted evidence and preserve the normal assignment and recusal rules.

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

  if p_action is null or p_action not in ('draft', 'submit', 'withdraw') then
    raise exception 'Invalid assessment action' using errcode = '22023';
  end if;
  if p_action <> 'withdraw' then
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

  v_status := case p_action when 'submit' then 'submitted' when 'withdraw' then 'withdrawn' else 'draft' end;
  if found then
    if v_attempt.attempt_number <> 1 then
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

create or replace function private.is_assigned_evaluator(p_submission_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.assessment_evaluator_assignments a
    where a.submission_id = p_submission_id and a.evaluator_id = (select auth.uid()) and a.ended_at is null
      and private.evaluator_is_eligible(p_submission_id, a.evaluator_id)
  );
$$;

create or replace function private.guard_evaluator_assignment()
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

  -- Check the submission while holding its row lock so a concurrent
  -- withdrawal cannot leave a newly created assignment on closed evidence.
  perform 1
  from public.assessment_submissions s
  join public.cohort_memberships m on m.id = s.membership_id
  where s.id = new.submission_id
    and s.submitted_at is not null and s.status in ('submitted', 'evaluated')
    and ((select auth.uid()) is null or (select auth.uid()) = new.assigned_by)
    and private.user_has_role(new.assigned_by,
      array['governance', 'curriculum_lead']::public.app_role[], m.cohort_id)
  for update of s;
  if not found then
    raise exception 'Submitted assessment unavailable for assignment' using errcode = '42501';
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

create or replace function private.apply_assessment_evaluation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind public.assessment_kind;
begin
  if (select auth.uid()) is null or new.evaluator_id is distinct from (select auth.uid()) then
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
  where s.id = new.submission_id and s.submitted_at is not null
    and s.status in ('submitted', 'evaluated')
  for update of s;
  if not found then
    raise exception 'Submitted assessment unavailable for evaluation' using errcode = 'P2401';
  end if;

  if v_kind in ('capstone', 'technical_defense')
     and (new.individual_explanation is null or new.failure_evidence is null) then
    raise exception 'Capstone and defense evaluations need individual explanation and failure evidence';
  end if;

  update public.assessment_submissions set status = 'evaluated' where id = new.submission_id;

  return new;
end;
$$;
