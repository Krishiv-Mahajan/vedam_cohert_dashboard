-- F27: Notification dispatch RPC and dispatcher read policy for A05 (/admin/notifications)

create or replace function public.dispatch_notification(
  p_title text,
  p_body text,
  p_category text,
  p_audience_type text,
  p_cohort_id uuid default null,
  p_track_id uuid default null,
  p_pod_id uuid default null,
  p_deep_link text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_title text := trim(coalesce(p_title, ''));
  v_body text := trim(coalesce(p_body, ''));
  v_category text := trim(coalesce(p_category, ''));
  v_audience text := trim(coalesce(p_audience_type, ''));
  v_deep_link text := nullif(trim(coalesce(p_deep_link, '')), '');
  v_preview text;
  v_notification_id uuid;
  v_recipient_count integer := 0;
  v_can_dispatch boolean := false;
begin
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  select exists (
    select 1
    from public.role_grants rg
    where rg.user_id = v_actor
      and rg.status = 'active'
      and rg.role in ('community_publisher', 'governance', 'platform_admin')
      and (rg.valid_until is null or rg.valid_until > now())
  ) into v_can_dispatch;

  if not v_can_dispatch then
    raise exception 'Insufficient permissions to dispatch notifications';
  end if;

  if char_length(v_title) < 1 or char_length(v_title) > 200 then
    raise exception 'Title must be between 1 and 200 characters';
  end if;

  if char_length(v_body) < 1 or char_length(v_body) > 5000 then
    raise exception 'Body must be between 1 and 5000 characters';
  end if;

  if v_category not in ('learning', 'track_pod', 'rewards', 'announcement') then
    raise exception 'Invalid notification category';
  end if;

  if v_audience not in ('all_enrolled', 'track', 'pod', 'staff') then
    raise exception 'Invalid audience type';
  end if;

  if v_deep_link is not null and v_deep_link !~ '^/' then
    raise exception 'Deep link must be an internal path starting with /';
  end if;

  v_preview := left(v_body, 280);

  insert into public.notifications (
    event_key,
    category,
    title,
    neutral_preview,
    body,
    sensitivity,
    deep_link,
    is_required,
    entity_table,
    cohort_id
  ) values (
    'announcement:' || gen_random_uuid()::text,
    v_category,
    v_title,
    v_preview,
    v_body,
    'normal',
    v_deep_link,
    false,
    'announcement_dispatch',
    p_cohort_id
  )
  returning id into v_notification_id;

  if v_audience = 'all_enrolled' then
    insert into public.notification_recipients (notification_id, user_id)
    select distinct v_notification_id, cm.user_id
    from public.cohort_memberships cm
    where cm.status = 'active'
      and (p_cohort_id is null or cm.cohort_id = p_cohort_id)
    on conflict (notification_id, user_id) do nothing;
  elsif v_audience = 'track' then
    if p_track_id is null then
      raise exception 'track_id is required for track audience';
    end if;
    insert into public.notification_recipients (notification_id, user_id)
    select distinct v_notification_id, cm.user_id
    from public.cohort_memberships cm
    where cm.status = 'active'
      and cm.primary_track_id = p_track_id
      and (p_cohort_id is null or cm.cohort_id = p_cohort_id)
    on conflict (notification_id, user_id) do nothing;
  elsif v_audience = 'pod' then
    if p_pod_id is null then
      raise exception 'pod_id is required for pod audience';
    end if;
    insert into public.notification_recipients (notification_id, user_id)
    select distinct v_notification_id, pm.user_id
    from public.pod_members pm
    where pm.pod_id = p_pod_id
      and pm.left_at is null
    on conflict (notification_id, user_id) do nothing;
  elsif v_audience = 'staff' then
    insert into public.notification_recipients (notification_id, user_id)
    select distinct v_notification_id, rg.user_id
    from public.role_grants rg
    where rg.status = 'active'
      and (rg.valid_until is null or rg.valid_until > now())
    on conflict (notification_id, user_id) do nothing;
  end if;

  -- Only in_app delivery is active; external email remains gated on Decision D09.
  insert into public.notification_deliveries (
    recipient_id,
    channel,
    status,
    attempts,
    sent_at
  )
  select
    nr.id,
    'in_app'::public.notification_channel,
    'sent'::public.notification_delivery_status,
    1,
    now()
  from public.notification_recipients nr
  where nr.notification_id = v_notification_id
  on conflict (recipient_id, channel) do nothing;

  get diagnostics v_recipient_count = row_count;

  insert into public.audit_events (
    actor_id,
    action,
    entity_table,
    entity_id,
    metadata
  ) values (
    v_actor,
    'notification.dispatched',
    'notifications',
    v_notification_id,
    jsonb_build_object(
      'category', v_category,
      'audience_type', v_audience,
      'recipient_count', v_recipient_count,
      'cohort_id', p_cohort_id,
      'track_id', p_track_id,
      'pod_id', p_pod_id
    )
  );

  return jsonb_build_object(
    'notification_id', v_notification_id,
    'recipient_count', v_recipient_count
  );
end;
$$;

revoke all on function public.dispatch_notification(text, text, text, text, uuid, uuid, uuid, text) from public;
grant execute on function public.dispatch_notification(text, text, text, text, uuid, uuid, uuid, text) to authenticated;

create policy "notifications: dispatchers read announcements"
on public.notifications for select to authenticated
using (
  entity_table = 'announcement_dispatch'
  and exists (
    select 1
    from public.role_grants rg
    where rg.user_id = (select auth.uid())
      and rg.status = 'active'
      and rg.role in ('community_publisher', 'governance', 'platform_admin')
      and (rg.valid_until is null or rg.valid_until > now())
  )
);
