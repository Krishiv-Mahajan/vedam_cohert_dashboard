-- F27: Notification dispatch RPC, list_dispatchable_pods RPC, and dispatcher read policy for A05 (/admin/notifications)

drop function if exists public.dispatch_notification(text, text, text, text, uuid, uuid, uuid, text);
drop function if exists public.dispatch_notification(text, text, text, text, uuid, uuid, uuid, uuid, text);
drop function if exists public.list_dispatchable_pods(uuid);

create or replace function public.list_dispatchable_pods(
  p_cohort_id uuid default null
)
returns table (
  id uuid,
  name text,
  cohort_id uuid,
  track_id uuid
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  return query
  select distinct
    p.id,
    p.name,
    p.cohort_id,
    ct.track_id
  from public.pods p
  join public.cohort_tracks ct
    on ct.id = p.cohort_track_id
   and ct.cohort_id = p.cohort_id
  where p.status = 'active'
    and (p_cohort_id is null or p.cohort_id = p_cohort_id)
    and exists (
      select 1
      from public.role_grants rg
      where rg.user_id = v_actor
        and rg.status = 'active'
        and rg.revoked_at is null
        and rg.valid_from <= now()
        and (rg.valid_until is null or rg.valid_until > now())
        and rg.role in ('community_publisher', 'governance', 'platform_admin')
        and (
          rg.scope_type = 'global'
          or (rg.scope_type = 'cohort' and rg.scope_id = p.cohort_id)
          or (rg.scope_type = 'track' and rg.scope_id = ct.track_id)
          or (rg.scope_type = 'pod' and rg.scope_id = p.id)
        )
    )
  order by p.name asc;
end;
$$;

revoke all on function public.list_dispatchable_pods(uuid) from public;
grant execute on function public.list_dispatchable_pods(uuid) to authenticated;

create or replace function public.dispatch_notification(
  p_title text,
  p_body text,
  p_category text,
  p_audience_type text,
  p_request_id uuid,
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
  v_event_key text;
  v_fingerprint text;
  v_existing_fingerprint text;
  v_notification_id uuid;
  v_recipient_count integer := 0;
  v_resolved_cohort_id uuid := p_cohort_id;
  v_target_cohort_id uuid := null;
  v_target_track_id uuid := null;
  v_target_pod_id uuid := null;
  v_pod_cohort_id uuid;
  v_pod_track_id uuid;
  v_pod_status public.pod_status;
  v_can_dispatch boolean := false;
begin
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  if p_request_id is null then
    raise exception 'p_request_id is required for idempotent dispatch';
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

  -- Reject ASCII control chars (tabs/newlines), backslashes, protocol-relative //, and non-canonical prefixes
  if v_deep_link is not null and (
    v_deep_link ~ '[\x00-\x1F\x7F\\]'
    or v_deep_link !~ '^/([a-zA-Z0-9._~:@!$&''()*+,;=%-]|$)'
  ) then
    raise exception 'Deep link must be a strict same-origin path starting with a single /';
  end if;

  -- Resolve & validate target scope
  if v_audience = 'all_enrolled' then
    if v_resolved_cohort_id is null then
      raise exception 'cohort_id is required for all_enrolled audience';
    end if;
    v_target_cohort_id := v_resolved_cohort_id;
  elsif v_audience = 'track' then
    if v_resolved_cohort_id is null or p_track_id is null then
      raise exception 'cohort_id and track_id are required for track audience';
    end if;
    if not exists (
      select 1
      from public.cohort_tracks ct
      where ct.cohort_id = v_resolved_cohort_id
        and ct.track_id = p_track_id
    ) then
      raise exception 'Track does not belong to the specified cohort';
    end if;
    v_target_cohort_id := v_resolved_cohort_id;
    v_target_track_id := p_track_id;
  elsif v_audience = 'pod' then
    if p_pod_id is null then
      raise exception 'pod_id is required for pod audience';
    end if;
    select p.cohort_id, ct.track_id, p.status
    into v_pod_cohort_id, v_pod_track_id, v_pod_status
    from public.pods p
    join public.cohort_tracks ct
      on ct.id = p.cohort_track_id
     and ct.cohort_id = p.cohort_id
    where p.id = p_pod_id;

    if v_pod_cohort_id is null then
      raise exception 'Target pod not found';
    end if;
    if v_pod_status <> 'active' then
      raise exception 'Target pod is not active';
    end if;
    if p_cohort_id is not null and v_pod_cohort_id <> p_cohort_id then
      raise exception 'Target pod does not belong to the specified cohort';
    end if;
    if p_track_id is not null and v_pod_track_id <> p_track_id then
      raise exception 'Target pod does not belong to the specified track';
    end if;
    v_resolved_cohort_id := v_pod_cohort_id;
    v_target_cohort_id := v_pod_cohort_id;
    v_target_track_id := v_pod_track_id;
    v_target_pod_id := p_pod_id;
  end if;

  -- Enforce grant scope and full validity window (revoked_at, valid_from, valid_until)
  select exists (
    select 1
    from public.role_grants rg
    where rg.user_id = v_actor
      and rg.status = 'active'
      and rg.revoked_at is null
      and rg.valid_from <= now()
      and (rg.valid_until is null or rg.valid_until > now())
      and rg.role in ('community_publisher', 'governance', 'platform_admin')
      and (
        rg.scope_type = 'global'
        or (
          v_audience in ('all_enrolled', 'track', 'pod')
          and rg.scope_type = 'cohort'
          and rg.scope_id = v_resolved_cohort_id
        )
        or (
          v_audience = 'track'
          and rg.scope_type = 'track'
          and rg.scope_id = p_track_id
        )
        or (
          v_audience = 'pod'
          and rg.scope_type = 'track'
          and rg.scope_id = v_pod_track_id
        )
        or (
          v_audience = 'pod'
          and rg.scope_type = 'pod'
          and rg.scope_id = p_pod_id
        )
      )
  ) into v_can_dispatch;

  if not v_can_dispatch then
    raise exception 'Insufficient permissions or out-of-scope grant for notification dispatch';
  end if;

  -- Deterministic canonical fingerprint over normalized inputs + caller
  v_fingerprint := jsonb_build_object(
    'actor', v_actor,
    'audience', v_audience,
    'cohort_id', v_resolved_cohort_id,
    'track_id', p_track_id,
    'pod_id', p_pod_id,
    'category', v_category,
    'title', v_title,
    'body', v_body,
    'deep_link', coalesce(v_deep_link, '')
  )::text;

  -- Idempotency check scoped to caller + p_request_id
  v_event_key := 'announcement:' || v_actor::text || ':' || p_request_id::text;

  select n.id
  into v_notification_id
  from public.notifications n
  where n.event_key = v_event_key;

  if v_notification_id is not null then
    select ae.metadata->>'payload_fingerprint'
    into v_existing_fingerprint
    from public.audit_events ae
    where ae.entity_table = 'notifications'
      and ae.entity_id = v_notification_id
      and ae.action = 'notification.dispatched'
    order by ae.occurred_at desc
    limit 1;

    if v_existing_fingerprint is distinct from v_fingerprint then
      raise exception 'Request ID already used for a different notification payload';
    end if;

    select count(*)::integer
    into v_recipient_count
    from public.notification_recipients nr
    where nr.notification_id = v_notification_id;

    return jsonb_build_object(
      'notification_id', v_notification_id,
      'recipient_count', v_recipient_count
    );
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
    v_event_key,
    v_category,
    v_title,
    v_preview,
    v_body,
    'normal',
    v_deep_link,
    false,
    'announcement_dispatch',
    v_target_cohort_id
  )
  on conflict (event_key) do nothing
  returning id into v_notification_id;

  if v_notification_id is null then
    select n.id
    into v_notification_id
    from public.notifications n
    where n.event_key = v_event_key;

    select ae.metadata->>'payload_fingerprint'
    into v_existing_fingerprint
    from public.audit_events ae
    where ae.entity_table = 'notifications'
      and ae.entity_id = v_notification_id
      and ae.action = 'notification.dispatched'
      and ae.actor_id = v_actor
    order by ae.occurred_at desc
    limit 1;

    if v_existing_fingerprint is distinct from v_fingerprint then
      raise exception 'Request ID already used for a different notification payload';
    end if;

    select count(*)::integer
    into v_recipient_count
    from public.notification_recipients nr
    where nr.notification_id = v_notification_id;

    return jsonb_build_object(
      'notification_id', v_notification_id,
      'recipient_count', v_recipient_count
    );
  end if;

  if v_audience = 'all_enrolled' then
    insert into public.notification_recipients (notification_id, user_id)
    select distinct v_notification_id, cm.user_id
    from public.cohort_memberships cm
    where cm.status in ('active', 'paused')
      and cm.cohort_id = v_resolved_cohort_id
    on conflict (notification_id, user_id) do nothing;
  elsif v_audience = 'track' then
    insert into public.notification_recipients (notification_id, user_id)
    select distinct v_notification_id, cm.user_id
    from public.track_placements tp
    join public.cohort_tracks ct
      on ct.id = tp.cohort_track_id
     and ct.cohort_id = tp.cohort_id
    join public.cohort_memberships cm
      on cm.id = tp.membership_id
     and cm.cohort_id = tp.cohort_id
    where tp.cohort_id = v_resolved_cohort_id
      and ct.track_id = p_track_id
      and tp.status = 'active'
      and tp.ended_at is null
      and cm.status = 'active'
    on conflict (notification_id, user_id) do nothing;
  elsif v_audience = 'pod' then
    insert into public.notification_recipients (notification_id, user_id)
    select distinct v_notification_id, cm.user_id
    from public.pod_memberships pm
    join public.cohort_memberships cm
      on cm.id = pm.membership_id
     and cm.cohort_id = pm.cohort_id
    where pm.pod_id = p_pod_id
      and pm.status = 'active'
      and pm.ended_at is null
      and cm.status = 'active'
    on conflict (notification_id, user_id) do nothing;
  elsif v_audience = 'staff' then
    insert into public.notification_recipients (notification_id, user_id)
    select distinct v_notification_id, rg.user_id
    from public.role_grants rg
    where rg.status = 'active'
      and rg.revoked_at is null
      and rg.valid_from <= now()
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
      'cohort_id', v_target_cohort_id,
      'track_id', v_target_track_id,
      'pod_id', v_target_pod_id,
      'request_id', p_request_id,
      'payload_fingerprint', v_fingerprint
    )
  );

  return jsonb_build_object(
    'notification_id', v_notification_id,
    'recipient_count', v_recipient_count
  );
end;
$$;

revoke all on function public.dispatch_notification(text, text, text, text, uuid, uuid, uuid, uuid, text) from public;
grant execute on function public.dispatch_notification(text, text, text, text, uuid, uuid, uuid, uuid, text) to authenticated;

create or replace function private.can_read_dispatched_notification(
  p_notification_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.notifications n
    join public.role_grants rg
      on rg.user_id = (select auth.uid())
     and rg.status = 'active'
     and rg.revoked_at is null
     and rg.valid_from <= now()
     and (rg.valid_until is null or rg.valid_until > now())
     and rg.role in ('community_publisher', 'governance', 'platform_admin')
    where n.id = p_notification_id
      and n.entity_table = 'announcement_dispatch'
      and (
        rg.scope_type = 'global'
        or exists (
          select 1
          from public.audit_events ae
          where ae.entity_table = 'notifications'
            and ae.entity_id = n.id
            and ae.action = 'notification.dispatched'
            and (
              (
                rg.scope_type = 'cohort'
                and ae.metadata->>'audience_type' in ('all_enrolled', 'track', 'pod')
                and ae.metadata->>'cohort_id' = rg.scope_id::text
              )
              or (
                rg.scope_type = 'track'
                and (
                  (
                    ae.metadata->>'audience_type' = 'track'
                    and ae.metadata->>'track_id' = rg.scope_id::text
                  )
                  or (
                    ae.metadata->>'audience_type' = 'pod'
                    and exists (
                      select 1
                      from public.pods p
                      join public.cohort_tracks ct
                        on ct.id = p.cohort_track_id
                       and ct.cohort_id = p.cohort_id
                      where p.id::text = ae.metadata->>'pod_id'
                        and ct.track_id = rg.scope_id
                    )
                  )
                )
              )
              or (
                rg.scope_type = 'pod'
                and ae.metadata->>'audience_type' = 'pod'
                and ae.metadata->>'pod_id' = rg.scope_id::text
              )
            )
        )
      )
  );
$$;

revoke all on function private.can_read_dispatched_notification(uuid) from public;
grant execute on function private.can_read_dispatched_notification(uuid) to authenticated;

drop policy if exists "notifications: dispatchers read announcements" on public.notifications;

create policy "notifications: dispatchers read announcements"
on public.notifications for select to authenticated
using (
  entity_table = 'announcement_dispatch'
  and (select private.can_read_dispatched_notification(id))
);
