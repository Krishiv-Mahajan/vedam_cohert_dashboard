-- Fix D1: Allow INSERT ... RETURNING on public.pods by checking
-- private.can_manage_cohort_track_pods(cohort_track_id) in the SELECT policy
-- (can_staff_pod queries public.pods by id, which cannot see the uncommitted row
-- during INSERT ... RETURNING in a STABLE function).
-- Fix D7: Populate non-confidential audit reason when opening a support case.

drop policy if exists "pods: members and staff read accessible pods" on public.pods;
create policy "pods: members and staff read accessible pods"
on public.pods for select to authenticated
using (
  private.is_pod_member(id)
  or private.can_manage_cohort_track_pods(cohort_track_id)
  or private.can_staff_pod(id)
);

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
    'Opened ' || p_kind::text || ' support case',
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
            or (p_kind <> 'confidential_support' and g.role in ('curriculum_lead', 'platform_admin'))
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
