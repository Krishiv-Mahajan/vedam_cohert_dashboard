-- Audited rollout switch, off by default even if D07 is already resolved.
insert into public.system_settings (key, value, description)
values (
  'features.application_submission',
  '{"enabled": false}'::jsonb,
  'Enable applicant submission after the consent policy and admissions rollout are ready.'
)
on conflict (key) do nothing;

create or replace function private.guard_application()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_cohort public.cohorts;
begin
  select * into v_cohort from public.cohorts where id = new.cohort_id;

  if private.is_api_write() then
    if tg_op = 'INSERT' and new.status <> 'draft' then
      raise exception 'Applications start as drafts';
    end if;

    if tg_op = 'INSERT' then
      if new.consent_policy_version_id is not null or new.consent_given_at is not null
         or new.submitted_at is not null then
        raise exception 'Consent is recorded by the submission command' using errcode = '42501';
      end if;
    end if;

    if tg_op = 'UPDATE' then
      if new.status = 'submitted' then
        perform private.assert_decision_resolved('D07');
        raise exception 'Use the application submission command' using errcode = '42501';
      end if;

      if (new.consent_policy_version_id, new.consent_given_at, new.submitted_at)
         is distinct from
         (old.consent_policy_version_id, old.consent_given_at, old.submitted_at) then
        raise exception 'Consent is recorded by the submission command' using errcode = '42501';
      end if;

      if old.status not in ('draft', 'needs_information')
         and not (old.status in ('submitted', 'under_review') and new.status = 'withdrawn') then
        raise exception 'Application % can no longer be edited by the applicant', old.id;
      end if;

      if new.status not in ('draft', 'withdrawn') and new.status is distinct from old.status then
        raise exception 'Applicants cannot set status %', new.status;
      end if;

      if (new.decided_by, new.decided_at, new.decision_reason, new.applicant_id, new.cohort_id)
         is distinct from
         (old.decided_by, old.decided_at, old.decision_reason, old.applicant_id, old.cohort_id) then
        raise exception 'Applicants cannot change decision fields, applicant or cohort';
      end if;
    end if;
  end if;

  if new.status = 'submitted' and (tg_op = 'INSERT' or old.status is distinct from 'submitted') then
    perform private.assert_decision_resolved('D07');

    if new.consent_policy_version_id is distinct from
       (private.active_policy_version('consent')).id then
      raise exception 'Consent must reference the current approved consent policy';
    end if;

    if not (new.academic_year = any (v_cohort.eligible_academic_years)) then
      raise exception 'Cohort % does not admit academic year %', v_cohort.code, new.academic_year;
    end if;

    new.submitted_at := now();
  end if;

  if new.status = 'accepted' and not (new.academic_year = any (v_cohort.eligible_academic_years)) then
    raise exception 'Cohort % does not admit academic year %', v_cohort.code, new.academic_year;
  end if;

  return new;
end;
$$;

create function private.application_submission_consent()
returns public.policy_versions
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_policy public.policy_versions;
begin
  if not exists (
    select 1 from public.system_settings
    where key = 'features.application_submission' and value -> 'enabled' = 'true'::jsonb
  ) or not exists (
    select 1 from public.policy_decisions where code = 'D07' and status = 'resolved'
  ) then
    return null;
  end if;

  begin
    v_policy := private.active_policy_version('consent');
  exception when raise_exception then
    return null; -- No consent policy is effective yet.
  end;

  if nullif(btrim(v_policy.public_summary), '') is null then
    return null;
  end if;

  return v_policy;
end;
$$;

revoke execute on function private.application_submission_consent()
  from public, anon, authenticated, service_role;

create function public.get_application_submission_consent()
returns table (policy_version_id uuid, version_number integer, public_summary text)
language sql
stable
security definer
set search_path = ''
as $$
  select consent.id, consent.version_number, consent.public_summary
  from private.application_submission_consent() consent
  where (select auth.uid()) is not null and consent.id is not null;
$$;

create function public.submit_application(
  p_application_id uuid,
  p_policy_version_id uuid,
  p_expected_updated_at timestamptz,
  p_consent_accepted boolean
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_application public.applications;
  v_policy public.policy_versions;
begin
  if v_actor is null then
    raise exception 'Sign in to submit an application' using errcode = '42501';
  end if;
  if p_consent_accepted is distinct from true or p_policy_version_id is null then
    raise exception 'Consent acknowledgement is required' using errcode = '22023';
  end if;

  select * into v_application
  from public.applications
  where id = p_application_id and applicant_id = v_actor
  for update;

  if not found then
    raise exception 'Application is unavailable' using errcode = '42501';
  end if;

  if v_application.status = 'submitted'
     and v_application.consent_policy_version_id = p_policy_version_id then
    return v_application.id;
  end if;
  if v_application.status not in ('draft', 'needs_information')
     or v_application.updated_at is distinct from p_expected_updated_at then
    raise exception 'Application changed. Refresh and review your saved draft.' using errcode = '55000';
  end if;

  v_policy := private.application_submission_consent();
  if v_policy.id is null then
    raise exception 'Application submission is currently closed' using errcode = '55000';
  end if;
  if v_policy.id is distinct from p_policy_version_id then
    raise exception 'Consent policy changed. Refresh and review the current terms.' using errcode = '55000';
  end if;

  perform 1
  from public.allowed_students roster
  join public.cohorts cohort on cohort.id = v_application.cohort_id
  where roster.email = (select auth.jwt() ->> 'email')::extensions.citext
    and roster.is_active
    and roster.academic_year = v_application.academic_year
    and (roster.cohort_id is null or roster.cohort_id = cohort.id)
    and v_application.academic_year = any (cohort.eligible_academic_years)
    and cohort.status in ('scheduled', 'active')
  for share of roster, cohort;

  if not found then
    raise exception 'Application is ineligible for this cohort' using errcode = '42501';
  end if;
  if nullif(btrim(v_application.institution_name), '') is null
     and v_application.institutional_identity_id is null then
    raise exception 'Institution name is required' using errcode = '22023';
  end if;

  update public.applications
  set status = 'submitted',
      consent_policy_version_id = v_policy.id,
      consent_given_at = now()
  where id = v_application.id;

  perform private.record_audit(
    'admission.application.submitted', 'applications', v_application.id,
    v_application.cohort_id, null, v_policy.id,
    jsonb_build_object('consent_given_at', now())
  );

  return v_application.id;
end;
$$;

revoke execute on function public.get_application_submission_consent(),
  public.submit_application(uuid, uuid, timestamptz, boolean)
  from public, anon, authenticated, service_role;
grant execute on function public.get_application_submission_consent(),
  public.submit_application(uuid, uuid, timestamptz, boolean)
  to authenticated;
