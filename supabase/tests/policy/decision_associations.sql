-- Self-contained, rolled-back policy association regressions for npm run db:test.
begin;
create extension if not exists pgtap with schema extensions;
select plan(1);
insert into auth.users (id, email) values
 ('33000000-0000-0000-0000-000000000001', 'association-drafter@example.test'),
 ('33000000-0000-0000-0000-000000000002', 'association-approver@example.test'),
 ('33000000-0000-0000-0000-000000000003', 'association-requester@example.test');
insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at)
values
 ('33000000-0000-0000-0000-000000000001', 'governance', 'global', 'Synthetic association test', '33000000-0000-0000-0000-000000000003', 'active', '33000000-0000-0000-0000-000000000002', now()),
 ('33000000-0000-0000-0000-000000000002', 'governance', 'global', 'Synthetic association test', '33000000-0000-0000-0000-000000000003', 'active', '33000000-0000-0000-0000-000000000001', now());
-- Isolate canonical keys and decisions from seed state within this transaction.
update public.policies set key = key || '_association_fixture' where key in ('inventory_planning', 'reservation_terms', 'github_access', 'repository_eligibility', 'contribution_awards');
update public.policy_decisions set status = 'open', resolved_by = null, resolved_by_version_id = null, resolved_at = null
where code in ('D01', 'D02', 'D05', 'D06', 'D08', 'D11');

do $$
declare
  v_drafter uuid := '33000000-0000-0000-0000-000000000001';
  v_approver uuid := '33000000-0000-0000-0000-000000000002';
  v_map record;
  v_policy uuid;
  v_version uuid;
  v_failed boolean;
begin


  -- One policy per associated decision, created once and reused below.
  for v_map in
    select * from (values
      ('inventory_planning', 'D02'),
      ('reservation_terms', 'D05'),
      ('github_access', 'D08'),
      ('repository_eligibility', 'D11')
    ) as m(key, code)
  loop
    insert into public.policies (key, title, created_by)
    values (v_map.key, 'Association test ' || v_map.code, v_drafter);
  end loop;

  -- 1. A version that does not actually carry the value is rejected: null,
  -- absent, wrong type, empty string, negative number, and any path the version
  -- itself marks unresolved. The decision stays open through every attempt.
  for v_map in
    select * from (values
      ('D02', '{"planning_stock":{"redeemable_after_qc":null}}'::jsonb, '{}'::text[], 'missing required path planning_stock.redeemable_after_qc'),
      ('D02', '{}'::jsonb, '{}'::text[], 'missing required path planning_stock.redeemable_after_qc'),
      ('D05', '{"collection_window_days":null}'::jsonb, '{}'::text[], 'missing required path collection_window_days'),
      ('D05', '{"collection_window_days":"7"}'::jsonb, '{}'::text[], 'must be a number'),
      ('D05', '{"collection_window_days":-1}'::jsonb, '{}'::text[], 'cannot be negative'),
      ('D05', '{"collection_window_days":0}'::jsonb, '{}'::text[], 'must be at least 1'),
      ('D05', '{"collection_window_days":7.5}'::jsonb, '{}'::text[], 'must be a whole number'),
      ('D05', '{"collection_window_days":7}'::jsonb, '{collection_window_days}', 'marks collection_window_days as unresolved'),
      ('D08', '{"connect_mode":"oauth_once"}'::jsonb, '{}'::text[], 'missing required path token_handling'),
      ('D08', '{"connect_mode":"","token_handling":"discard_after_ownership"}'::jsonb, '{}'::text[], 'cannot be empty'),
      ('D08', '{"connect_mode":"placeholder","token_handling":"placeholder"}'::jsonb, '{}'::text[], 'must be one of'),
      ('D08', '{"connect_mode":"oauth_once","token_handling":"store_forever"}'::jsonb, '{}'::text[], 'must be one of'),
      ('D11', '{"eligibility_judged_at":"merge_date"}'::jsonb, '{eligibility_judged_at}', 'marks eligibility_judged_at as unresolved'),
      ('D11', '{"eligibility_judged_at":"review_date"}'::jsonb, '{}'::text[], 'must be one of')
    ) as m(code, config, unresolved, expected)
  loop
    select id into v_policy from public.policies where key = case v_map.code
      when 'D02' then 'inventory_planning'
      when 'D05' then 'reservation_terms'
      when 'D08' then 'github_access'
      else 'repository_eligibility' end;

    insert into public.policy_versions (policy_id, version_number, config, drafted_by, unresolved_keys)
    values (
      v_policy,
      (select coalesce(max(version_number), 0) + 1 from public.policy_versions where policy_id = v_policy),
      v_map.config, v_drafter, v_map.unresolved
    )
    returning id into v_version;

    v_failed := false;
    begin
      perform set_config('request.jwt.claims', jsonb_build_object('sub', v_approver, 'role', 'authenticated')::text, true);
      perform public.approve_policy_version(v_version, now(), array[v_map.code]);
    exception when others then
      v_failed := true;
      if position(v_map.expected in sqlerrm) = 0 then
        raise exception 'a hollow % version was rejected for the wrong reason: % (expected %)', v_map.code, sqlerrm, v_map.expected;
      end if;
    end;
    if not v_failed then
      raise exception 'a hollow % version was approved with config %', v_map.code, v_map.config;
    end if;

    if (select status from public.policy_decisions where code = v_map.code) = 'resolved' then
      raise exception '% was resolved by a version that does not carry its value', v_map.code;
    end if;
  end loop;
  raise notice 'ok: null, absent, wrong-typed, empty, negative and unresolved values are rejected';

  -- 2. The authorized policy, carrying a real value, resolves each decision.
  for v_map in
    select * from (values
      ('inventory_planning', 'D02', '{"planning_stock":{"redeemable_after_qc":true}}'::jsonb),
      ('reservation_terms', 'D05', '{"collection_window_days":7}'::jsonb),
      ('github_access', 'D08', '{"connect_mode":"oauth_once","token_handling":"discard_after_ownership"}'::jsonb),
      ('repository_eligibility', 'D11', '{"eligibility_judged_at":"merge_date"}'::jsonb)
    ) as m(key, code, config)
  loop
    select id into v_policy from public.policies where key = v_map.key;

    insert into public.policy_versions (policy_id, version_number, config, drafted_by)
    values (
      v_policy,
      (select coalesce(max(version_number), 0) + 1 from public.policy_versions where policy_id = v_policy),
      v_map.config, v_drafter
    )
    returning id into v_version;

    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_approver, 'role', 'authenticated')::text, true);
    perform public.approve_policy_version(v_version, now(), array[v_map.code]);

    if (select status from public.policy_decisions where code = v_map.code) <> 'resolved' then
      raise exception 'the authorized policy did not resolve %', v_map.code;
    end if;
  end loop;
  raise notice 'ok: the authorized policy resolved each of D02, D05, D08 and D11';

  -- 3. A policy with the wrong key is rejected for D11.
  insert into public.policies (key, title, created_by)
  values ('not_the_authorized_key', 'Wrong key', v_drafter)
  returning id into v_policy;

  insert into public.policy_versions (policy_id, version_number, config, drafted_by)
  values (v_policy, 1, '{"eligibility_judged_at":"merge_date"}'::jsonb, v_drafter)
  returning id into v_version;

  -- D11 is resolved by now, so re-open it inside this transaction to test the
  -- association check rather than the already-resolved check.
  update public.policy_decisions set status = 'open', resolved_by = null,
    resolved_by_version_id = null, resolved_at = null where code = 'D11';

  v_failed := false;
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_approver, 'role', 'authenticated')::text, true);
    perform public.approve_policy_version(v_version, now(), array['D11']);
  exception when others then
    v_failed := true;
    if position('only repository_eligibility is authorized' in sqlerrm) = 0 then
      raise exception 'wrong-policy approval failed for the wrong reason: %', sqlerrm;
    end if;
  end;
  if not v_failed then
    raise exception 'a policy with the wrong key was allowed to resolve D11';
  end if;
  raise notice 'ok: a policy with the wrong key was rejected';

  -- 4. The drafter still cannot approve their own version.
  insert into public.policies (key, title, created_by)
  values ('self_approval_probe', 'Self approval probe', v_drafter)
  returning id into v_policy;

  insert into public.policy_versions (policy_id, version_number, config, drafted_by)
  values (v_policy, 1, '{"eligibility_judged_at":"merge_date"}'::jsonb, v_approver)
  returning id into v_version;

  v_failed := false;
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_approver, 'role', 'authenticated')::text, true);
    perform public.approve_policy_version(v_version, now(), array[]::text[]);
  exception when others then
    v_failed := true;
    if position('drafter cannot approve' in sqlerrm) = 0 then
      raise exception 'self-approval failed for the wrong reason: %', sqlerrm;
    end if;
  end;
  if not v_failed then
    raise exception 'the drafter was allowed to approve their own version';
  end if;
  raise notice 'ok: the drafter cannot approve their own version';

  -- 5. The older arms for D01 and D06 use the same check now, so a null or a
  -- wrong type is refused there too.
  insert into public.policies (key, title, created_by)
  values ('contribution_awards', 'Awards probe', v_drafter)
  returning id into v_policy;

  for v_map in
    select * from (values
      ('D01', '{"tiers":{"B1":{"xp":null,"vc":10}}}'::jsonb, 'missing required path tiers.B1.xp'),
      ('D01', '{"tiers":{"B1":{"xp":"150","vc":10}}}'::jsonb, 'must be a number'),
      ('D01', '{"tiers":{"B1":{"xp":150}}}'::jsonb, 'missing required path tiers.B1.vc'),
      ('D06', '{"first_merge_bonus":{"coauthors_eligible":null}}'::jsonb, 'missing required path first_merge_bonus.coauthors_eligible'),
      ('D06', '{"first_merge_bonus":{"coauthors_eligible":"no"}}'::jsonb, 'must be a boolean')
    ) as m(code, config, expected)
  loop
    insert into public.policy_versions (policy_id, version_number, config, drafted_by)
    values (
      v_policy,
      (select coalesce(max(version_number), 0) + 1 from public.policy_versions where policy_id = v_policy),
      v_map.config, v_drafter
    )
    returning id into v_version;

    update public.policy_decisions
    set status = 'open', resolved_by = null, resolved_by_version_id = null, resolved_at = null
    where code = v_map.code;

    v_failed := false;
    begin
      perform set_config('request.jwt.claims', jsonb_build_object('sub', v_approver, 'role', 'authenticated')::text, true);
      perform public.approve_policy_version(v_version, now(), array[v_map.code]);
    exception when others then
      v_failed := true;
      if position(v_map.expected in sqlerrm) = 0 then
        raise exception 'a hollow % version was rejected for the wrong reason: % (expected %)', v_map.code, sqlerrm, v_map.expected;
      end if;
    end;
    if not v_failed then
      raise exception 'a hollow % version was approved with config %', v_map.code, v_map.config;
    end if;
  end loop;
  raise notice 'ok: D01 and D06 refuse a null or wrong-typed value like the new four do';
end $$;

select pass('Decision associations reject hollow/wrong-policy/self-approved versions and resolve valid independent approvals');
select * from finish();
rollback;
