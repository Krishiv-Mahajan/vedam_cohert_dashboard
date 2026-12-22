-- Migration: 20261124100000_f03_decide_application_reason_guard.sql
-- Enforces mandatory non-empty reason in database RPC public.decide_application
-- when transitioning applications to 'declined' or 'needs_information'.

create or replace function public.decide_application(
  p_application_id uuid,
  p_status public.application_status,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_application public.applications;
  v_actor uuid;
  v_membership_id uuid;
  v_clean_reason text;
begin
  select * into v_application from public.applications where id = p_application_id for update;

  if v_application.id is null then
    raise exception 'Application % not found', p_application_id
      using errcode = 'P0002';
  end if;

  v_actor := private.require_role(
    array['governance', 'curriculum_lead']::public.app_role[], v_application.cohort_id
  );

  if v_actor = v_application.applicant_id then
    raise exception 'Separation of duties: applicants cannot decide their own application'
      using errcode = '42501';
  end if;

  if p_status not in ('under_review', 'needs_information', 'accepted', 'declined') then
    raise exception 'Unsupported decision %', p_status
      using errcode = '22023';
  end if;

  if v_application.status not in ('submitted', 'under_review') then
    raise exception 'Application is % and cannot be decided', v_application.status
      using errcode = '22023';
  end if;

  v_clean_reason := case when p_reason is not null then trim(p_reason) else null end;

  -- Mandatory reason check for negative or info-request decisions
  if p_status in ('declined', 'needs_information') and (v_clean_reason is null or length(v_clean_reason) = 0) then
    raise exception 'A non-empty reason is required when declining an application or requesting information'
      using errcode = '22023';
  end if;

  if v_clean_reason is not null and length(v_clean_reason) > 2000 then
    raise exception 'Decision reason exceeds maximum allowed length of 2000 characters'
      using errcode = '22026';
  end if;

  update public.applications
  set status = p_status,
      decision_reason = v_clean_reason,
      decided_by = case when p_status in ('accepted', 'declined') then v_actor else null end,
      decided_at = case when p_status in ('accepted', 'declined') then now() else null end
  where id = p_application_id;

  if p_status = 'accepted' then
    insert into public.cohort_memberships (cohort_id, user_id, application_id, academic_year)
    values (v_application.cohort_id, v_application.applicant_id, v_application.id, v_application.academic_year)
    returning id into v_membership_id;
  end if;

  perform private.record_audit(
    'admission.application.' || p_status::text, 'applications', p_application_id,
    v_application.cohort_id, v_clean_reason
  );

  return v_membership_id;
end;
$$;
