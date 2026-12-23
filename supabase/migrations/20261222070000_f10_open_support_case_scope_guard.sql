-- F10: Harden public.open_support_case with membership and cohort ownership guards.
-- Because open_support_case is SECURITY DEFINER, it must enforce the caller's
-- ownership of p_membership_id and consistency with p_cohort_id so a learner
-- cannot open a support case linked to another student's membership or cohort.

create or replace function public.open_support_case(
  p_kind public.support_case_kind,
  p_summary text,
  p_description text default null,
  p_contact_preference text default null,
  p_cohort_id uuid default null,
  p_membership_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_membership public.cohort_memberships;
  v_cohort_id uuid := p_cohort_id;
  v_trimmed_summary text;
  v_trimmed_description text;
  v_trimmed_contact text;
  v_case_id uuid;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_summary is null or char_length(trim(p_summary)) < 1 or char_length(trim(p_summary)) > 300 then
    raise exception 'Summary must be between 1 and 300 characters';
  end if;

  if p_membership_id is not null then
    select * into v_membership
    from public.cohort_memberships
    where id = p_membership_id;

    if v_membership.id is null or v_membership.user_id <> v_actor then
      raise exception 'Not authorized to open a support case for this membership'
        using errcode = '42501';
    end if;

    if p_cohort_id is not null and v_membership.cohort_id <> p_cohort_id then
      raise exception 'Membership does not belong to the specified cohort';
    end if;

    v_cohort_id := v_membership.cohort_id;
  elsif p_cohort_id is not null then
    if not exists (
      select 1 from public.cohort_memberships cm
      where cm.user_id = v_actor and cm.cohort_id = p_cohort_id
    ) then
      raise exception 'Not authorized to open a support case for this cohort'
        using errcode = '42501';
    end if;
  end if;

  v_trimmed_summary := trim(p_summary);
  v_trimmed_description := nullif(trim(coalesce(p_description, '')), '');
  v_trimmed_contact := nullif(trim(coalesce(p_contact_preference, '')), '');

  if v_trimmed_description is not null and char_length(v_trimmed_description) > 20000 then
    raise exception 'Description cannot exceed 20000 characters';
  end if;

  if v_trimmed_contact is not null and char_length(v_trimmed_contact) > 500 then
    raise exception 'Contact preference cannot exceed 500 characters';
  end if;

  insert into public.support_cases (
    requester_id,
    cohort_id,
    membership_id,
    kind,
    status
  ) values (
    v_actor,
    v_cohort_id,
    p_membership_id,
    p_kind,
    'open'
  )
  returning id into v_case_id;

  insert into public.support_case_details (
    case_id,
    summary,
    description,
    contact_preference
  ) values (
    v_case_id,
    v_trimmed_summary,
    v_trimmed_description,
    v_trimmed_contact
  );

  -- Record metadata-only audit event (never log confidential case content)
  perform private.record_audit(
    'support.case.opened',
    'support_cases',
    v_case_id,
    v_cohort_id,
    null,
    null,
    jsonb_build_object('kind', p_kind)
  );

  return v_case_id;
end;
$$;

revoke all on function public.open_support_case(
  public.support_case_kind,
  text,
  text,
  text,
  uuid,
  uuid
) from public;

grant execute on function public.open_support_case(
  public.support_case_kind,
  text,
  text,
  text,
  uuid,
  uuid
) to authenticated;
