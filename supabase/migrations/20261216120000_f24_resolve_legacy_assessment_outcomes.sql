-- Legacy attempts can have several immutable signed evaluations. Remediation
-- takes priority until the learner earns competence on a new attempt.
create function private.authoritative_assessment_outcome(p_submission_id uuid)
returns public.assessment_outcome
language sql
stable
set search_path = ''
as $$
  select e.outcome
  from public.assessment_evaluations e
  where e.submission_id = p_submission_id
  order by (e.outcome = 'competent'), e.signed_at desc, e.id
  limit 1;
$$;

revoke all on function private.authoritative_assessment_outcome(uuid)
  from public, anon, authenticated;

-- Restart a submitted first attempt without discarding its withdrawn evidence.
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

-- Keep the existing graduation command and bind the signed F24 evidence in its audit event.
create or replace function public.complete_graduation(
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
  v_final_count bigint;
  v_evaluation_ids uuid[];
begin
  -- 1. Row locking to prevent concurrent graduation attempts
  select * into v_membership
  from public.cohort_memberships
  where id = p_membership_id
  for update;

  if v_membership.id is null then
    raise exception 'Cohort membership % does not exist', p_membership_id
      using errcode = 'P0002';
  end if;

  if v_membership.status = 'graduated' then
    raise exception 'Member is already graduated'
      using errcode = '23505';
  end if;

  if v_membership.status <> 'active' then
    raise exception 'Only active members can graduate (current status: %)', v_membership.status
      using errcode = '22023';
  end if;

  -- 2. Authorization: governance or curriculum_lead scoped to cohort
  v_actor := private.require_role(
    array['governance', 'curriculum_lead']::public.app_role[],
    v_membership.cohort_id
  );

  -- 3. Self-graduation prevention
  if v_actor = v_membership.user_id then
    raise exception 'Members cannot sign their own graduation'
      using errcode = '42501';
  end if;

  -- 4. Handover validation
  if p_handover_completed_at is null then
    raise exception 'Handover completion timestamp is required'
      using errcode = '22023';
  end if;

  if p_handover_completed_at > now() then
    raise exception 'Handover completion timestamp cannot be in the future'
      using errcode = '22023';
  end if;

  if p_handover_completed_at < v_membership.joined_at then
    raise exception 'Handover completion timestamp cannot precede cohort enrollment date'
      using errcode = '22023';
  end if;

  -- 5. Learning outcome validation
  if p_learning_outcome is null or trim(p_learning_outcome) = '' or char_length(trim(p_learning_outcome)) < 10 then
    raise exception 'Learning outcome must be substantive (at least 10 characters)'
      using errcode = '22023';
  end if;

  if char_length(p_learning_outcome) > 2000 then
    raise exception 'Learning outcome cannot exceed 2000 characters'
      using errcode = '22023';
  end if;

  -- 6. D12 assertion and active policy version binding
  perform private.assert_decision_resolved('D12');
  v_policy := private.active_policy_version('graduate_terms');

  -- Use the latest attempt for each published final rubric. Holding the
  -- membership lock also prevents the learner from changing their evidence.
  select count(*), array_agg(signed.id order by d.id) filter (where signed.id is not null)
  into v_final_count, v_evaluation_ids
  from public.assessment_definitions d
  left join lateral (
    select a.id, a.status, a.submitted_at
    from public.assessment_submissions a
    where a.definition_id = d.id and a.membership_id = v_membership.id
    order by a.attempt_number desc
    limit 1
  ) latest on true
  left join lateral (
    select e.id
    from public.assessment_evaluations e
    where e.submission_id = latest.id and latest.status = 'evaluated'
      and latest.submitted_at is not null and e.outcome = 'competent'
      and e.individual_explanation ~ '[^[:space:]]'
      and e.failure_evidence ~ '[^[:space:]]'
      and private.authoritative_assessment_outcome(latest.id) = 'competent'
    order by e.signed_at desc, e.id
    limit 1
  ) signed on true
  where d.cohort_id = v_membership.cohort_id and d.status = 'published'
    and d.kind in ('capstone', 'technical_defense');

  if v_final_count = 0 or coalesce(cardinality(v_evaluation_ids), 0) <> v_final_count then
    raise exception 'Each published final assessment requires a signed competent outcome on its latest attempt'
      using errcode = 'P2408';
  end if;

  -- 7. Insert graduation record (triggers graduation_records_create_alumni)
  insert into public.graduation_records (
    membership_id,
    learning_outcome,
    handover_completed_at,
    transcript_summary,
    signed_by,
    policy_version_id
  )
  values (
    p_membership_id,
    trim(p_learning_outcome),
    p_handover_completed_at,
    nullif(trim(p_transcript_summary), ''),
    v_actor,
    v_policy.id
  )
  returning id into v_id;

  -- 8. Transition cohort membership status to graduated
  perform set_config('app.status_reason', 'Graduated', true);
  update public.cohort_memberships
  set status = 'graduated', graduated_at = now()
  where id = p_membership_id;

  -- 9. Record enriched audit trail event
  perform private.record_audit(
    'membership.graduated',
    'graduation_records',
    v_id,
    v_membership.cohort_id,
    null,
    v_policy.id,
    jsonb_build_object(
      'student_user_id', v_membership.user_id,
      'assessment_evaluation_ids', to_jsonb(v_evaluation_ids),
      'learning_outcome', trim(p_learning_outcome),
      'handover_completed_at', p_handover_completed_at,
      'transcript_summary', nullif(trim(p_transcript_summary), '')
    )
  );

  return v_id;
end;
$$;
