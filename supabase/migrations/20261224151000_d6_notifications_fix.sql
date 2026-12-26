-- Fix D6 (#213):
-- 1. Use valid enum 'normal' (instead of 'standard') in private.apply_learning_review().
-- 2. Notify eligible support/welfare staff when open_support_case creates a case.
-- 3. Notify the requester as well as the assignee when assign_support_case runs.

create or replace function private.apply_learning_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_version public.learning_submission_versions;
  v_submission public.learning_submissions;
  v_member_user uuid;
  v_cohort_id uuid;
  v_mission_title text;
  v_notif_id uuid;
  v_recip_id uuid;
  v_title text;
  v_preview text;
begin
  select * into v_version from public.learning_submission_versions where id = new.submission_version_id;
  select * into v_submission from public.learning_submissions where id = v_version.submission_id for update;
  select user_id, cohort_id into v_member_user, v_cohort_id
  from public.cohort_memberships
  where id = v_submission.membership_id;

  if v_member_user = new.reviewer_id then
    raise exception 'Learners cannot review their own evidence';
  end if;

  if new.reviewer_id <> (select auth.uid()) or not private.can_supervise_membership(v_submission.membership_id) then
    raise exception 'Only an assigned mentor or lead can review this submission' using errcode = '42501';
  end if;

  if v_version.status <> 'submitted'
     or v_submission.status <> 'submitted'
     or v_submission.current_version_number <> v_version.version_number then
    raise exception 'Stale review: version % is not the current submitted version', v_version.version_number;
  end if;

  update public.learning_submissions
  set status = new.decision::text::public.learning_submission_status,
      accepted_at = case when new.decision = 'accepted' then now() end
  where id = v_submission.id;

  select mv.title into v_mission_title
  from public.missions m
  join public.mission_versions mv on mv.mission_id = m.id
  where m.id = v_submission.mission_id
  order by mv.version_number desc
  limit 1;

  if new.decision = 'accepted' then
    v_title := 'Mission Evidence Accepted';
    v_preview := coalesce(v_mission_title, 'Your mission submission') || ' (v' || v_version.version_number || ') was accepted by your mentor.';
  else
    v_title := 'Mission Changes Requested';
    v_preview := coalesce(v_mission_title, 'Your mission submission') || ' (v' || v_version.version_number || ') needs updates. Check mentor feedback.';
  end if;

  begin
    insert into public.notifications (
      event_key, category, title, neutral_preview, body, sensitivity, deep_link,
      is_required, entity_table, entity_id, cohort_id
    ) values (
      'learning.review.' || new.id::text,
      'learning',
      v_title,
      v_preview,
      new.feedback,
      'normal',
      '/app/missions/' || v_submission.mission_id::text,
      false,
      'learning_reviews',
      new.id,
      v_cohort_id
    )
    on conflict (event_key) do nothing
    returning id into v_notif_id;

    if v_notif_id is not null and v_member_user is not null then
      insert into public.notification_recipients (notification_id, user_id)
      values (v_notif_id, v_member_user)
      on conflict (notification_id, user_id) do nothing
      returning id into v_recip_id;

      if v_recip_id is not null then
        insert into public.notification_deliveries (recipient_id, channel, status)
        values (v_recip_id, 'in_app', 'pending')
        on conflict (recipient_id, channel) do nothing;
      end if;
    end if;
  exception
    when others then
      null;
  end;

  return new;
end;
$$;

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
  v_notif_id uuid;
  v_recip_id uuid;
  v_staff_user uuid;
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

  -- Notify routing staff in-app without leaking confidential case content
  begin
    insert into public.notifications (
      event_key, category, title, neutral_preview, body, sensitivity, deep_link,
      is_required, entity_table, entity_id, cohort_id
    ) values (
      'support.case.opened.' || v_case_id::text,
      'support.case',
      'New Support Case Opened',
      'A new support case was submitted and is awaiting assignment on the Support & Welfare Desk.',
      null,
      'confidential',
      '/work/support',
      false,
      'support_cases',
      v_case_id,
      v_cohort_id
    )
    on conflict (event_key) do nothing
    returning id into v_notif_id;

    if v_notif_id is not null then
      for v_staff_user in
        select distinct g.user_id
        from public.role_grants g
        where g.status = 'active'
          and g.valid_from <= now()
          and (g.valid_until is null or g.valid_until > now())
          and g.user_id <> v_actor
          and (
            g.role = 'governance'
            or (p_kind <> 'confidential_support' and g.role = 'curriculum_lead')
          )
          and (
            g.scope_type = 'global'
            or (v_cohort_id is not null and g.scope_type = 'cohort' and g.scope_id = v_cohort_id)
          )
      loop
        insert into public.notification_recipients (notification_id, user_id)
        values (v_notif_id, v_staff_user)
        on conflict (notification_id, user_id) do nothing
        returning id into v_recip_id;

        if v_recip_id is not null then
          insert into public.notification_deliveries (recipient_id, channel, status)
          values (v_recip_id, 'in_app', 'pending')
          on conflict (recipient_id, channel) do nothing;
        end if;
      end loop;
    end if;
  exception
    when others then
      null;
  end;

  return v_case_id;
end;
$$;

create or replace function public.assign_support_case(
  p_case_id uuid,
  p_assignee_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_case public.support_cases;
  v_id uuid;
  v_notif_id uuid;
  v_req_notif_id uuid;
  v_recip_id uuid;
begin
  select * into v_case from public.support_cases where id = p_case_id for update;

  if v_case.id is null then
    raise exception 'Support case % not found', p_case_id;
  end if;

  if not private.can_route_case(p_case_id) then
    raise exception 'Not authorized to route this case' using errcode = '42501';
  end if;

  if p_assignee_id = v_case.requester_id then
    raise exception 'The requester cannot own their own case';
  end if;

  if not exists (
    select 1 from public.role_grants g
    where g.user_id = p_assignee_id
      and g.status = 'active'
      and g.valid_from <= now()
      and (g.valid_until is null or g.valid_until > now())
  ) then
    raise exception 'Case owners must hold an active staff grant';
  end if;

  insert into public.support_case_assignments (case_id, assignee_id, assigned_by, reason)
  values (p_case_id, p_assignee_id, (select auth.uid()), p_reason)
  returning id into v_id;

  update public.support_cases
  set status = 'assigned'
  where id = p_case_id and status = 'open';

  perform private.record_audit(
    'support.case.assigned', 'support_cases', p_case_id, v_case.cohort_id, p_reason, null,
    jsonb_build_object('kind', v_case.kind, 'assignee_id', p_assignee_id)
  );

  begin
    insert into public.notifications (
      event_key, category, title, neutral_preview, body, sensitivity, deep_link,
      is_required, entity_table, entity_id, cohort_id
    ) values (
      'support.case.assigned.' || v_id::text,
      'support.case',
      'Support Case Assigned',
      'A support case has been assigned to you on the Support & Welfare Desk.',
      null,
      'confidential',
      '/work/support',
      false,
      'support_cases',
      p_case_id,
      v_case.cohort_id
    )
    on conflict (event_key) do nothing
    returning id into v_notif_id;

    if v_notif_id is not null then
      insert into public.notification_recipients (notification_id, user_id)
      values (v_notif_id, p_assignee_id)
      on conflict (notification_id, user_id) do nothing
      returning id into v_recip_id;

      if v_recip_id is not null then
        insert into public.notification_deliveries (recipient_id, channel, status)
        values (v_recip_id, 'in_app', 'pending')
        on conflict (recipient_id, channel) do nothing;
      end if;
    end if;

    -- Also notify the requester that their case has been assigned
    insert into public.notifications (
      event_key, category, title, neutral_preview, body, sensitivity, deep_link,
      is_required, entity_table, entity_id, cohort_id
    ) values (
      'support.case.assigned.requester.' || v_id::text,
      'support.case',
      'Support Case Assigned',
      'Your support case has been assigned to a staff member.',
      null,
      'confidential',
      '/support',
      false,
      'support_cases',
      p_case_id,
      v_case.cohort_id
    )
    on conflict (event_key) do nothing
    returning id into v_req_notif_id;

    if v_req_notif_id is not null and v_case.requester_id is not null then
      insert into public.notification_recipients (notification_id, user_id)
      values (v_req_notif_id, v_case.requester_id)
      on conflict (notification_id, user_id) do nothing
      returning id into v_recip_id;

      if v_recip_id is not null then
        insert into public.notification_deliveries (recipient_id, channel, status)
        values (v_recip_id, 'in_app', 'pending')
        on conflict (recipient_id, channel) do nothing;
      end if;
    end if;
  exception
    when others then
      null;
  end;

  return v_id;
end;
$$;
