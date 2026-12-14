-- Decision-to-policy association tests.
--
-- Run against a database with the migrations applied, two profiles, and an
-- active global governance grant for the approver:
--
--   psql "$DATABASE_URL" -v drafter=<uuid> -v approver=<uuid> \
--     -f supabase/tests/policy/decision_associations.sql
--
-- Everything runs in one transaction and is rolled back, so it leaves no
-- policy, version or resolved decision behind.

\set ON_ERROR_STOP on
begin;

select set_config('test.drafter', :'drafter', true);
select set_config('test.approver', :'approver', true);

do $$
declare
  v_drafter uuid := nullif(current_setting('test.drafter', true), '')::uuid;
  v_approver uuid := nullif(current_setting('test.approver', true), '')::uuid;
  v_map record;
  v_policy uuid;
  v_version uuid;
  v_failed boolean;
begin
  if v_drafter is null or v_approver is null then
    raise exception 'Pass -v drafter and -v approver';
  end if;

  -- 1. The authorized policy resolves each newly associated decision.
  for v_map in
    select * from (values
      ('inventory_planning', 'D02', '{"planning_stock":{"redeemable_after_qc":true}}'::jsonb),
      ('reservation_terms', 'D05', '{"collection_window_days":7}'::jsonb),
      ('github_access', 'D08', '{"connect_mode":"oauth_once","token_handling":"discard_after_ownership"}'::jsonb),
      ('repository_eligibility', 'D11', '{"eligibility_judged_at":"merge_date"}'::jsonb)
    ) as m(key, code, config)
  loop
    insert into public.policies (key, title, created_by)
    values (v_map.key, 'Association test ' || v_map.code, v_drafter)
    returning id into v_policy;

    insert into public.policy_versions (policy_id, version_number, config, drafted_by)
    values (v_policy, 1, v_map.config, v_drafter)
    returning id into v_version;

    perform set_config('request.jwt.claim.sub', v_approver::text, true);
    perform public.approve_policy_version(v_version, now(), array[v_map.code]);

    if (select status from public.policy_decisions where code = v_map.code) <> 'resolved' then
      raise exception 'the authorized policy did not resolve %', v_map.code;
    end if;
  end loop;
  raise notice 'ok: the authorized policy resolved each of D02, D05, D08 and D11';

  -- 2. A policy with the wrong key is rejected for D11.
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
    perform set_config('request.jwt.claim.sub', v_approver::text, true);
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

  -- 3. The drafter still cannot approve their own version.
  insert into public.policies (key, title, created_by)
  values ('self_approval_probe', 'Self approval probe', v_drafter)
  returning id into v_policy;

  insert into public.policy_versions (policy_id, version_number, config, drafted_by)
  values (v_policy, 1, '{"eligibility_judged_at":"merge_date"}'::jsonb, v_approver)
  returning id into v_version;

  v_failed := false;
  begin
    perform set_config('request.jwt.claim.sub', v_approver::text, true);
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
end $$;

rollback;
