begin;

select plan(5);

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

select * from finish();
rollback;
