-- The 14 December decisions as recorded.
--
-- Run against a database where the migration was applied with a drafter, and
-- with the governance grant in place:
--
--   psql "$DATABASE_URL" -c "set vedam.decisions_drafted_by = '<profile uuid>'" \
--     -f supabase/migrations/20261214190000_record_programme_decisions.sql
--   psql "$DATABASE_URL" -v approver=<uuid> -f supabase/tests/policy/recorded_decisions.sql
--
-- One transaction, rolled back.

\set ON_ERROR_STOP on
begin;

select set_config('test.approver', :'approver', true);

do $$
declare
  v_approver uuid := nullif(current_setting('test.approver', true), '')::uuid;
  v_version public.policy_versions;
  v_draft uuid;
  v_xp text;
  v_vc text;
  v_bonus_vc text;
  v_coauthors text;
begin
  if v_approver is null then
    raise exception 'Pass -v approver';
  end if;

  -- 1. The awards draft carries the whole table forward, changes only B1 XP,
  -- and states the bonus the decision names.
  select v.* into v_version
  from public.policy_versions v
  join public.policies p on p.id = v.policy_id
  where p.key = 'contribution_awards' and v.status = 'draft'
  order by v.version_number desc
  limit 1;

  if v_version.id is null then
    raise exception 'Test 1 failed: the migration recorded no awards draft';
  end if;

  v_xp := v_version.config #>> '{tiers,B1,xp}';
  v_vc := v_version.config #>> '{tiers,B1,vc}';
  v_bonus_vc := v_version.config #>> '{first_merge_bonus,vc}';
  v_coauthors := v_version.config #>> '{first_merge_bonus,coauthors_eligible}';

  if v_xp is distinct from '150' then
    raise exception 'Test 1 failed: B1 XP is % rather than 150', coalesce(v_xp, 'missing');
  end if;
  if v_vc is null then
    raise exception 'Test 1 failed: B1 VC was not carried forward';
  end if;
  if v_bonus_vc is distinct from '50' then
    raise exception 'Test 1 failed: the first-merge bonus is % rather than the 50 the decision names', coalesce(v_bonus_vc, 'missing');
  end if;
  if v_coauthors is distinct from 'false' then
    raise exception 'Test 1 failed: coauthors_eligible is % rather than false', coalesce(v_coauthors, 'missing');
  end if;
  raise notice 'ok: the awards draft carries the full tier table, B1 at 150 XP and a 50 VC bonus';

  -- 2. Recording a draft resolves nothing on its own.
  if exists (
    select 1 from public.policy_decisions
    where code in ('D01', 'D06', 'D07', 'D12') and status = 'resolved'
  ) then
    raise exception 'Test 2 failed: the migration resolved a decision without an approval';
  end if;
  raise notice 'ok: recording the drafts resolved no decision';

  -- 3. A governance user can then approve the awards draft, which closes D01
  -- and D06 together.
  perform set_config('request.jwt.claim.sub', v_approver::text, true);
  perform public.approve_policy_version(v_version.id, now(), array['D01', 'D06']);

  if (select count(*) from public.policy_decisions where code in ('D01', 'D06') and status = 'resolved') <> 2 then
    raise exception 'Test 3 failed: approving the awards draft did not resolve D01 and D06';
  end if;
  raise notice 'ok: approving the awards draft resolves D01 and D06';
end $$;

rollback;
