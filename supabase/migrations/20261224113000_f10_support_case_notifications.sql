-- Notify staff assignees on support case assignment and notify requester/assignees
-- when a support case is resolved or closed. Preserves confidential sensitivity
-- (body must remain null when sensitivity = 'confidential').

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
  exception
    when others then
      null;
  end;

  return v_id;
end;
$$;

create or replace function private.notify_support_case_status_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status_label text;
  v_requester_notif_id uuid;
  v_staff_notif_id uuid;
  v_recip_id uuid;
  v_assignee record;
  v_stamp text;
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  if new.status not in ('resolved', 'closed') then
    return new;
  end if;

  v_status_label := initcap(replace(new.status::text, '_', ' '));
  v_stamp := to_char(clock_timestamp(), 'YYYYMMDDHH24MISSUS');

  -- Notify requester (student) with safe neutral preview and /support deep link
  begin
    insert into public.notifications (
      event_key, category, title, neutral_preview, body, sensitivity, deep_link,
      is_required, entity_table, entity_id, cohort_id
    ) values (
      'support.case.status.requester.' || new.id::text || '.' || new.status::text || '.' || v_stamp,
      'support.case',
      'Support Case ' || v_status_label,
      'Your support request has been marked ' || replace(new.status::text, '_', ' ') || '.',
      null,
      'confidential',
      '/support',
      false,
      'support_cases',
      new.id,
      new.cohort_id
    )
    on conflict (event_key) do nothing
    returning id into v_requester_notif_id;

    if v_requester_notif_id is not null then
      insert into public.notification_recipients (notification_id, user_id)
      values (v_requester_notif_id, new.requester_id)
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

  -- Notify active staff assignees with /work/support deep link
  begin
    insert into public.notifications (
      event_key, category, title, neutral_preview, body, sensitivity, deep_link,
      is_required, entity_table, entity_id, cohort_id
    ) values (
      'support.case.status.staff.' || new.id::text || '.' || new.status::text || '.' || v_stamp,
      'support.case',
      'Support Case ' || v_status_label,
      'An assigned support case was marked ' || replace(new.status::text, '_', ' ') || '.',
      null,
      'confidential',
      '/work/support',
      false,
      'support_cases',
      new.id,
      new.cohort_id
    )
    on conflict (event_key) do nothing
    returning id into v_staff_notif_id;

    if v_staff_notif_id is not null then
      for v_assignee in
        select distinct a.assignee_id
        from public.support_case_assignments a
        where a.case_id = new.id
          and a.ended_at is null
      loop
        v_recip_id := null;
        insert into public.notification_recipients (notification_id, user_id)
        values (v_staff_notif_id, v_assignee.assignee_id)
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

  return new;
end;
$$;

drop trigger if exists support_cases_notify_status_change on public.support_cases;
create trigger support_cases_notify_status_change
after update of status on public.support_cases
for each row execute function private.notify_support_case_status_change();
