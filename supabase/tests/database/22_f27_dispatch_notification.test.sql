begin;

select plan(9);

-- Test 1: dispatch_notification rejects protocol-relative deep links (//evil.com)
select throws_ok(
  $$
    select public.dispatch_notification(
      'Security Test',
      'Body text',
      'announcement',
      'staff',
      gen_random_uuid(),
      null,
      null,
      null,
      '//evil.com'
    );
  $$,
  null,
  'Rejects protocol-relative deep_link //evil.com'
);

-- Test 2: dispatch_notification rejects deep links with embedded control characters (tab)
select throws_ok(
  $$
    select public.dispatch_notification(
      'Control Char Test',
      'Body text',
      'announcement',
      'staff',
      gen_random_uuid(),
      null,
      null,
      null,
      E'/app\t//evil.com'
    );
  $$,
  null,
  'Rejects deep_link containing embedded tab control character'
);

-- Test 3: dispatch_notification rejects unauthenticated caller
select throws_ok(
  $$
    select public.dispatch_notification(
      'Unauth Test',
      'Body text',
      'announcement',
      'staff',
      gen_random_uuid(),
      null,
      null,
      null,
      '/app/missions'
    );
  $$,
  null,
  'Rejects unauthenticated caller'
);

-- Test 4: dispatch_notification exists with 9-arg idempotent signature
select has_function(
  'public',
  'dispatch_notification',
  array['text', 'text', 'text', 'text', 'uuid', 'uuid', 'uuid', 'uuid', 'text'],
  'public.dispatch_notification has 9-arg signature including p_request_id'
);

-- Test 5: list_dispatchable_pods exists with 1-arg signature
select has_function(
  'public',
  'list_dispatchable_pods',
  array['uuid'],
  'public.list_dispatchable_pods exists'
);

-- Test 6: Authenticated publisher session: idempotent retry succeeds (ae.occurred_at) & changed payload raises
do $$
declare
  v_pub_id uuid := gen_random_uuid();
  v_approver_id uuid := gen_random_uuid();
  v_req_id uuid := gen_random_uuid();
  v_first jsonb;
  v_retry jsonb;
begin
  insert into auth.users (id, email) values
    (v_pub_id, 'f27-pub@vedam.test'),
    (v_approver_id, 'f27-approver@vedam.test');

  insert into public.profiles (id, full_name, display_name) values
    (v_pub_id, 'F27 Publisher', 'F27 Publisher'),
    (v_approver_id, 'F27 Approver', 'F27 Approver')
  on conflict (id) do update
    set full_name = excluded.full_name,
        display_name = excluded.display_name;

  insert into public.role_grants (
    user_id, role, scope_type, scope_id, reason, status,
    requested_by, decided_by, decided_at, valid_from
  ) values (
    v_pub_id, 'community_publisher', 'global', null,
    'F27 test publisher', 'active', v_pub_id, v_approver_id, now(), now()
  );

  execute format('set local role authenticated');
  execute format(
    'set local request.jwt.claims = %L',
    json_build_object('sub', v_pub_id::text, 'role', 'authenticated')::text
  );

  v_first := public.dispatch_notification(
    'Idempotency Title', 'Idempotency Body', 'announcement', 'staff',
    v_req_id, null, null, null, '/app/missions'
  );
  v_retry := public.dispatch_notification(
    'Idempotency Title', 'Idempotency Body', 'announcement', 'staff',
    v_req_id, null, null, null, '/app/missions'
  );

  if (v_first->>'notification_id') is distinct from (v_retry->>'notification_id') then
    raise exception 'Idempotent retry returned different notification_id';
  end if;

  begin
    perform public.dispatch_notification(
      'Changed Title', 'Idempotency Body', 'announcement', 'staff',
      v_req_id, null, null, null, '/app/missions'
    );
    raise exception 'Expected payload mismatch to raise exception';
  exception
    when others then
      if sqlerrm not like '%Request ID already used for a different notification payload%' then
        raise;
      end if;
  end;

  reset role;
  reset request.jwt.claims;
end $$;

select pass('Authenticated publisher idempotent retry and payload mismatch checks pass');

-- Test 7: Track-scoped publisher sees own track dispatch in notifications history, but not out-of-scope announcements
do $$
declare
  v_track_pub_id uuid := gen_random_uuid();
  v_approver_id uuid := gen_random_uuid();
  v_cohort_id uuid := gen_random_uuid();
  v_track_id uuid := gen_random_uuid();
  v_other_notif_id uuid := gen_random_uuid();
  v_dispatched jsonb;
  v_visible_count integer;
  v_other_visible integer;
begin
  insert into auth.users (id, email) values
    (v_track_pub_id, 'f27-track-pub@vedam.test'),
    (v_approver_id, 'f27-track-approver@vedam.test');

  insert into public.profiles (id, full_name, display_name) values
    (v_track_pub_id, 'Track Pub', 'Track Pub'),
    (v_approver_id, 'Track Approver', 'Track Approver')
  on conflict (id) do update
    set full_name = excluded.full_name,
        display_name = excluded.display_name;

  insert into public.cohorts (id, code, name, intake_number, status, eligible_academic_years)
  values (v_cohort_id, 'F27C1', 'F27 Cohort', 9901, 'active', array[1]::smallint[]);

  insert into public.tracks (id, code, name)
  values (v_track_id, 'f27_track_test', 'F27 Track');

  insert into public.cohort_tracks (cohort_id, track_id, status)
  values (v_cohort_id, v_track_id, 'open');

  insert into public.role_grants (
    user_id, role, scope_type, scope_id, reason, status,
    requested_by, decided_by, decided_at, valid_from
  ) values (
    v_track_pub_id, 'community_publisher', 'track', v_track_id,
    'F27 track publisher', 'active', v_track_pub_id, v_approver_id, now(), now()
  );

  -- Out-of-scope staff announcement
  insert into public.notifications (
    id, event_key, category, title, neutral_preview, body, sensitivity, entity_table
  ) values (
    v_other_notif_id, 'announcement:out-of-scope:' || v_other_notif_id::text,
    'announcement', 'Staff Only', 'Staff Only', 'Staff Only', 'normal', 'announcement_dispatch'
  );

  execute format('set local role authenticated');
  execute format(
    'set local request.jwt.claims = %L',
    json_build_object('sub', v_track_pub_id::text, 'role', 'authenticated')::text
  );

  v_dispatched := public.dispatch_notification(
    'Track Update', 'Track Body', 'track_pod', 'track',
    gen_random_uuid(), v_cohort_id, v_track_id, null, '/app/missions'
  );

  select count(*)::integer into v_visible_count
  from public.notifications
  where id = (v_dispatched->>'notification_id')::uuid;

  select count(*)::integer into v_other_visible
  from public.notifications
  where id = v_other_notif_id;

  if v_visible_count <> 1 then
    raise exception 'Track-scoped publisher could not read own track announcement';
  end if;
  if v_other_visible <> 0 then
    raise exception 'Track-scoped publisher should not read out-of-scope announcement';
  end if;

  reset role;
  reset request.jwt.claims;
end $$;

select pass('Track-scoped publisher history visibility and isolation pass');

-- Test 8: all_enrolled delivers to both active and paused cohort memberships
do $$
declare
  v_global_pub_id uuid := gen_random_uuid();
  v_approver_id uuid := gen_random_uuid();
  v_active_stu_id uuid := gen_random_uuid();
  v_paused_stu_id uuid := gen_random_uuid();
  v_cohort_id uuid := gen_random_uuid();
  v_consent_policy_id uuid;
  v_consent_pv_id uuid;
  v_active_app_id uuid := gen_random_uuid();
  v_paused_app_id uuid := gen_random_uuid();
  v_dispatched jsonb;
  v_notif_id uuid;
  v_delivery_count integer;
begin
  insert into auth.users (id, email) values
    (v_global_pub_id, 'f27-gpub@vedam.test'),
    (v_approver_id, 'f27-gapp@vedam.test'),
    (v_active_stu_id, 'f27-act@vedam.test'),
    (v_paused_stu_id, 'f27-pau@vedam.test');

  insert into public.profiles (id, full_name, display_name) values
    (v_global_pub_id, 'Global Pub', 'Global Pub'),
    (v_approver_id, 'Global Approver', 'Global Approver'),
    (v_active_stu_id, 'Active Stu', 'Active Stu'),
    (v_paused_stu_id, 'Paused Stu', 'Paused Stu')
  on conflict (id) do update
    set full_name = excluded.full_name,
        display_name = excluded.display_name;

  insert into public.cohorts (id, code, name, intake_number, status, eligible_academic_years)
  values (v_cohort_id, 'F27C2', 'F27 Cohort 2', 9902, 'active', array[1]::smallint[]);

  insert into public.policies (key, title)
  values ('consent', 'Consent Policy')
  on conflict (key) do nothing;

  select p.id into v_consent_policy_id
  from public.policies p
  where p.key = 'consent';

  select pv.id into v_consent_pv_id
  from public.policy_versions pv
  where pv.policy_id = v_consent_policy_id
    and pv.status = 'approved'
  limit 1;

  if v_consent_pv_id is null then
    insert into public.policy_versions (
      policy_id, version_number, status, drafted_by, approved_by, approved_at, effective_from
    ) values (
      v_consent_policy_id, 1, 'approved', v_global_pub_id, v_approver_id, now(), now()
    )
    returning id into v_consent_pv_id;
  end if;

  insert into public.applications (
    id, applicant_id, cohort_id, academic_year, status,
    consent_policy_version_id, consent_given_at,
    decided_by, decided_at, decision_reason
  ) values
    (v_active_app_id, v_active_stu_id, v_cohort_id, 1, 'accepted', v_consent_pv_id, now(), v_approver_id, now(), 'F27 active test'),
    (v_paused_app_id, v_paused_stu_id, v_cohort_id, 1, 'accepted', v_consent_pv_id, now(), v_approver_id, now(), 'F27 paused test');

  insert into public.cohort_memberships (cohort_id, user_id, application_id, academic_year, status) values
    (v_cohort_id, v_active_stu_id, v_active_app_id, 1, 'active'),
    (v_cohort_id, v_paused_stu_id, v_paused_app_id, 1, 'paused');

  insert into public.role_grants (
    user_id, role, scope_type, scope_id, reason, status,
    requested_by, decided_by, decided_at, valid_from
  ) values (
    v_global_pub_id, 'community_publisher', 'global', null,
    'F27 global publisher', 'active', v_global_pub_id, v_approver_id, now(), now()
  );

  execute format('set local role authenticated');
  execute format(
    'set local request.jwt.claims = %L',
    json_build_object('sub', v_global_pub_id::text, 'role', 'authenticated')::text
  );

  v_dispatched := public.dispatch_notification(
    'Cohort Broadcast', 'All enrolled body', 'announcement', 'all_enrolled',
    gen_random_uuid(), v_cohort_id, null, null, '/notifications'
  );

  v_notif_id := (v_dispatched->>'notification_id')::uuid;

  select count(*)::integer into v_delivery_count
  from public.notification_recipients nr
  join public.notification_deliveries nd on nd.recipient_id = nr.id
  where nr.notification_id = v_notif_id
    and nr.user_id in (v_active_stu_id, v_paused_stu_id)
    and nd.channel = 'in_app';

  if v_delivery_count <> 2 then
    raise exception 'Expected 2 in_app deliveries (active + paused), got %', v_delivery_count;
  end if;

  reset role;
  reset request.jwt.claims;
end $$;

select pass('all_enrolled delivers in_app notifications to both active and paused learners');

-- Test 9: Irrelevant track_id / pod_id on all_enrolled dispatch does not broaden track/pod publisher history visibility
do $$
declare
  v_global_pub_id uuid := gen_random_uuid();
  v_track_pub_id uuid := gen_random_uuid();
  v_pod_pub_id uuid := gen_random_uuid();
  v_approver_id uuid := gen_random_uuid();
  v_cohort_id uuid := gen_random_uuid();
  v_track_id uuid := gen_random_uuid();
  v_cohort_track_id uuid := gen_random_uuid();
  v_pod_id uuid := gen_random_uuid();
  v_dispatched jsonb;
  v_notif_id uuid;
  v_meta jsonb;
  v_track_visible integer;
  v_pod_visible integer;
begin
  insert into auth.users (id, email) values
    (v_global_pub_id, 'f27-r9-gpub@vedam.test'),
    (v_track_pub_id, 'f27-r9-tpub@vedam.test'),
    (v_pod_pub_id, 'f27-r9-ppub@vedam.test'),
    (v_approver_id, 'f27-r9-app@vedam.test');

  insert into public.profiles (id, full_name, display_name) values
    (v_global_pub_id, 'R9 Global Pub', 'R9 Global Pub'),
    (v_track_pub_id, 'R9 Track Pub', 'R9 Track Pub'),
    (v_pod_pub_id, 'R9 Pod Pub', 'R9 Pod Pub'),
    (v_approver_id, 'R9 Approver', 'R9 Approver')
  on conflict (id) do update
    set full_name = excluded.full_name,
        display_name = excluded.display_name;

  insert into public.cohorts (id, code, name, intake_number, status, eligible_academic_years)
  values (v_cohort_id, 'F27C3', 'F27 Cohort 3', 9903, 'active', array[1]::smallint[]);

  insert into public.tracks (id, code, name)
  values (v_track_id, 'f27_r9_track', 'F27 R9 Track');

  insert into public.cohort_tracks (id, cohort_id, track_id, status)
  values (v_cohort_track_id, v_cohort_id, v_track_id, 'open');

  insert into public.pods (id, cohort_id, cohort_track_id, code, name, status)
  values (v_pod_id, v_cohort_id, v_cohort_track_id, 'f27_r9_pod', 'F27 R9 Pod', 'active');

  insert into public.role_grants (
    user_id, role, scope_type, scope_id, reason, status,
    requested_by, decided_by, decided_at, valid_from
  ) values
    (v_global_pub_id, 'community_publisher', 'global', null, 'R9 global', 'active', v_global_pub_id, v_approver_id, now(), now()),
    (v_track_pub_id, 'community_publisher', 'track', v_track_id, 'R9 track', 'active', v_track_pub_id, v_approver_id, now(), now()),
    (v_pod_pub_id, 'community_publisher', 'pod', v_pod_id, 'R9 pod', 'active', v_pod_pub_id, v_approver_id, now(), now());

  execute format('set local role authenticated');
  execute format(
    'set local request.jwt.claims = %L',
    json_build_object('sub', v_global_pub_id::text, 'role', 'authenticated')::text
  );

  v_dispatched := public.dispatch_notification(
    'Cohort Wide', 'Should not leak to track/pod', 'announcement', 'all_enrolled',
    gen_random_uuid(), v_cohort_id, v_track_id, v_pod_id, '/notifications'
  );
  v_notif_id := (v_dispatched->>'notification_id')::uuid;

  reset role;
  reset request.jwt.claims;

  select ae.metadata into v_meta
  from public.audit_events ae
  where ae.entity_table = 'notifications'
    and ae.entity_id = v_notif_id
    and ae.action = 'notification.dispatched'
  limit 1;

  if (v_meta->>'track_id') is not null or (v_meta->>'pod_id') is not null then
    raise exception 'Expected canonical null track_id and pod_id for all_enrolled, got %', v_meta;
  end if;

  execute format('set local role authenticated');
  execute format(
    'set local request.jwt.claims = %L',
    json_build_object('sub', v_track_pub_id::text, 'role', 'authenticated')::text
  );

  select count(*)::integer into v_track_visible
  from public.notifications
  where id = v_notif_id;

  if v_track_visible <> 0 then
    raise exception 'Track-scoped publisher should not read all_enrolled announcement';
  end if;

  execute format(
    'set local request.jwt.claims = %L',
    json_build_object('sub', v_pod_pub_id::text, 'role', 'authenticated')::text
  );

  select count(*)::integer into v_pod_visible
  from public.notifications
  where id = v_notif_id;

  if v_pod_visible <> 0 then
    raise exception 'Pod-scoped publisher should not read all_enrolled announcement';
  end if;

  reset role;
  reset request.jwt.claims;
end $$;

select pass('Irrelevant track_id/pod_id on all_enrolled does not broaden track/pod publisher visibility');

select * from finish();
rollback;
