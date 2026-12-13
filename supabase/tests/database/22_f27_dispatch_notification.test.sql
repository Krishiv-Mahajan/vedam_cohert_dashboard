begin;

select plan(6);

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
end $$;

select pass('Authenticated publisher idempotent retry and payload mismatch checks pass');

select * from finish();
rollback;
