-- Publish assessment definitions and capture the first evidence attempt.
-- Keep direct API writes out of both tables. Scoped reads remain under RLS.
revoke insert, update, delete on public.assessment_definitions, public.assessment_submissions
  from public, anon, authenticated;

drop policy "assessment definitions: curriculum leads manage" on public.assessment_definitions;
create policy "assessment definitions: scoped staff read"
  on public.assessment_definitions for select to authenticated
  using (private.has_role(array['governance', 'curriculum_lead']::public.app_role[], cohort_id));

drop policy "assessment submissions: members manage own" on public.assessment_submissions;
create policy "assessment submissions: members read own"
  on public.assessment_submissions for select to authenticated
  using (private.owns_membership(membership_id));

alter policy "assessment submissions: supervisors and evaluators read" on public.assessment_submissions
  using (
    submitted_at is not null and status in ('submitted', 'evaluated', 'withdrawn')
    and (private.can_supervise_membership(membership_id) or private.is_assigned_evaluator(id))
  );

create function private.advance_assessment_timestamp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;

drop trigger assessment_definitions_set_updated_at on public.assessment_definitions;
create trigger assessment_definitions_set_updated_at before update on public.assessment_definitions
for each row execute function private.advance_assessment_timestamp();

drop trigger assessment_submissions_set_updated_at on public.assessment_submissions;
create trigger assessment_submissions_set_updated_at before update on public.assessment_submissions
for each row execute function private.advance_assessment_timestamp();

create function public.save_assessment_definition(
  p_id uuid, p_cohort_id uuid, p_code text, p_kind public.assessment_kind,
  p_day_number integer, p_title text, p_rubric jsonb, p_evidence_expectations text,
  p_expected_updated_at timestamptz default null, p_publish boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_definition public.assessment_definitions;
  v_saved public.assessment_definitions;
  v_expectations text := nullif(btrim(p_evidence_expectations), '');
  v_code text := upper(btrim(p_code));
  v_title text := btrim(p_title);
  v_same boolean;
begin
  if v_actor is null or p_cohort_id is null or not private.has_role(
    array['governance', 'curriculum_lead']::public.app_role[], p_cohort_id
  ) then
    raise exception 'Assessment definition unavailable' using errcode = '42501';
  end if;

  if p_id is null or v_code is null or v_code !~ '^[A-Z0-9][A-Z0-9_-]{0,39}$'
     or v_title is null or v_title !~ '[^[:space:]]' or char_length(v_title) > 300
     or p_kind is null or p_kind = 'graduation_review'
     or p_day_number is null or p_day_number = 180
     or (p_kind = 'technical_defense' and p_day_number <> 179)
     or (p_kind <> 'technical_defense' and p_day_number = 179)
     or p_publish is null
     or jsonb_typeof(p_rubric) is distinct from 'object' or octet_length(p_rubric::text) > 24000
     or char_length(v_expectations) > 10000 then
    raise exception 'Invalid assessment definition' using errcode = '22023';
  end if;

  perform 1 from public.cohort_days
    where cohort_id = p_cohort_id and day_number = p_day_number
    for key share;
  if not found then
    raise exception 'Assessment day is unavailable in the cohort schedule' using errcode = 'P2402';
  end if;

  if p_publish then
    if jsonb_typeof(p_rubric -> 'criteria') is distinct from 'array'
       or v_expectations is null or v_expectations !~ '[^[:space:]]' then
      raise exception 'Rubric criteria and evidence expectations are required' using errcode = 'P2403';
    end if;
    if jsonb_array_length(p_rubric -> 'criteria') not between 1 and 20
       or exists (
         select 1 from jsonb_array_elements(p_rubric -> 'criteria') criterion
         where jsonb_typeof(criterion) <> 'string'
           or (criterion #>> '{}') !~ '[^[:space:]]'
           or char_length(criterion #>> '{}') > 500
       ) then
      raise exception 'Rubric criteria and evidence expectations are required' using errcode = 'P2403';
    end if;
    if p_kind in ('capstone', 'technical_defense') and (
      jsonb_typeof(p_rubric -> 'individual_explanation') is distinct from 'string'
      or coalesce(p_rubric ->> 'individual_explanation', '') !~ '[^[:space:]]'
      or jsonb_typeof(p_rubric -> 'failure_evidence') is distinct from 'string'
      or coalesce(p_rubric ->> 'failure_evidence', '') !~ '[^[:space:]]'
    ) then
      raise exception 'Final rubrics need individual explanation and failure evidence' using errcode = 'P2403';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtextextended('f24-assessment-definition:' || p_id::text, 0));
  select * into v_definition from public.assessment_definitions
  where id = p_id and cohort_id = p_cohort_id for update;

  if found then
    v_same := (v_definition.code, v_definition.kind, v_definition.day_number, v_definition.title,
               v_definition.rubric, v_definition.evidence_expectations)
      is not distinct from (v_code, p_kind, p_day_number, v_title, p_rubric, v_expectations);
    if v_same and (
      (p_publish and v_definition.status = 'published')
      or (not p_publish and v_definition.status = 'draft' and p_expected_updated_at is null)
    ) then
      return p_id;
    end if;
    if v_definition.status <> 'draft' or v_definition.updated_at is distinct from p_expected_updated_at then
      raise exception 'Assessment definition changed' using errcode = 'P2401';
    end if;

    update public.assessment_definitions
    set code = v_code, kind = p_kind, day_number = p_day_number, title = v_title,
        rubric = p_rubric, evidence_expectations = v_expectations,
        status = case when p_publish then 'published' else 'draft' end::public.assessment_definition_status,
        published_by = case when p_publish then v_actor end,
        published_at = case when p_publish then clock_timestamp() end
    where id = p_id returning * into v_saved;
  else
    if p_expected_updated_at is not null then
      raise exception 'Assessment definition unavailable' using errcode = '42501';
    end if;

    insert into public.assessment_definitions (
      id, cohort_id, code, kind, day_number, title, rubric, evidence_expectations,
      status, published_by, published_at
    ) values (
      p_id, p_cohort_id, v_code, p_kind, p_day_number, v_title, p_rubric, v_expectations,
      case when p_publish then 'published' else 'draft' end::public.assessment_definition_status,
      case when p_publish then v_actor end, case when p_publish then clock_timestamp() end
    ) on conflict (id) do nothing returning * into v_saved;
    if not found then
      raise exception 'Assessment definition unavailable' using errcode = '42501';
    end if;
  end if;

  perform private.record_audit(
    case when p_publish then 'assessment.definition.published' else 'assessment.definition.draft_saved' end,
    'assessment_definitions', v_saved.id, p_cohort_id
  );
  return v_saved.id;
end;
$$;

create function public.save_assessment_evidence(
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
        or char_length(link #>> '{}') > 2048
        or (link #>> '{}') !~* '^https://[a-z0-9][a-z0-9.-]*(/[[:graph:]]*|[?#][[:graph:]]*)?$'
        or position(chr(92) in (link #>> '{}')) <> 0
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
  where definition_id = p_definition_id and membership_id = p_membership_id and attempt_number = 1
  for update;

  v_status := case p_action when 'submit' then 'submitted' when 'withdraw' then 'withdrawn' else 'draft' end;
  if found then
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

revoke all on function public.save_assessment_definition(
  uuid, uuid, text, public.assessment_kind, integer, text, jsonb, text, timestamptz, boolean
) from public, anon, authenticated;
revoke all on function public.save_assessment_evidence(uuid, uuid, text, text, jsonb, timestamptz)
  from public, anon, authenticated;
grant execute on function public.save_assessment_definition(
  uuid, uuid, text, public.assessment_kind, integer, text, jsonb, text, timestamptz, boolean
) to authenticated;
grant execute on function public.save_assessment_evidence(uuid, uuid, text, text, jsonb, timestamptz)
  to authenticated;
