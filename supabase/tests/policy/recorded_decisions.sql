-- The 14 December decisions as recorded.
--
-- Run against a database where the migration was applied with a drafter:
--
--   psql "$DATABASE_URL" -c "set vedam.decisions_drafted_by = '<profile uuid>'" \
--     -f supabase/migrations/20261214190000_record_programme_decisions.sql
--   psql "$DATABASE_URL" -f supabase/tests/policy/recorded_decisions.sql
--
-- The approver is created here, so the script needs no external variable and is
-- discovered by `supabase test db` like the other suites. One transaction,
-- rolled back.

begin;

create extension if not exists pgtap with schema extensions;

select plan(3);

-- The approver this script uses: a governor who is not the drafter, with a grant
-- requested and decided by two other people, so no external variable is needed.
insert into auth.users (id, email)
values ('55555555-5555-5555-5555-555555555555', 'policy_approver@vedam.test'),
       ('88888888-8888-8888-8888-888888888888', 'policy_admin@vedam.test'),
       ('99999999-9999-9999-9999-999999999999', 'policy_chair@vedam.test')
on conflict (id) do nothing;

insert into public.role_grants (user_id, role, scope_type, is_senior, reason, requested_by, status, decided_by, decided_at)
values ('55555555-5555-5555-5555-555555555555', 'governance', 'global', false, 'test approver',
        '88888888-8888-8888-8888-888888888888', 'active', '99999999-9999-9999-9999-999999999999', now())
on conflict do nothing;


do $$
declare
  v_approver uuid := '55555555-5555-5555-5555-555555555555';
  v_version public.policy_versions;
  v_draft uuid;
  v_xp text;
  v_vc text;
  v_bonus_vc text;
  v_coauthors text;
begin
  -- 1. The awards draft carries the whole table forward, changes only B1 XP,
  -- and states the bonus the decision names.
  select v.* into v_version
  from public.policy_versions v
  join public.policies p on p.id = v.policy_id
  where p.key = 'contribution_awards' and v.status = 'draft'
  order by v.version_number desc
  limit 1;

  if v_version.id is null then
    perform ok(false, 'Test 1 failed: the migration recorded no awards draft'); return;
  end if;

  v_xp := v_version.config #>> '{tiers,B1,xp}';
  v_vc := v_version.config #>> '{tiers,B1,vc}';
  v_bonus_vc := v_version.config #>> '{first_merge_bonus,vc}';
  v_coauthors := v_version.config #>> '{first_merge_bonus,coauthors_eligible}';

  if v_xp is distinct from '150' then
    perform ok(false, format('Test 1 failed: B1 XP is % rather than 150',  coalesce(v_xp, 'missing'))); return;
  end if;
  if v_vc is null then
    perform ok(false, 'Test 1 failed: B1 VC was not carried forward'); return;
  end if;
  if v_bonus_vc is distinct from '50' then
    perform ok(false, format('Test 1 failed: the first-merge bonus is % rather than the 50 the decision names',  coalesce(v_bonus_vc, 'missing'))); return;
  end if;
  if v_coauthors is distinct from 'false' then
    perform ok(false, format('Test 1 failed: coauthors_eligible is % rather than false',  coalesce(v_coauthors, 'missing'))); return;
  end if;
  perform ok(true, 'the awards draft carries the full tier table, B1 at 150 XP and a 50 VC bonus');

  -- 2. Recording a draft resolves nothing on its own.
  if exists (
    select 1 from public.policy_decisions
    where code in ('D01', 'D06', 'D07', 'D12') and status = 'resolved'
  ) then
    perform ok(false, 'Test 2 failed: the migration resolved a decision without an approval'); return;
  end if;
  perform ok(true, 'recording the drafts resolved no decision');

  -- 3. A governance user can then approve the awards draft, which closes D01
  -- and D06 together.
  perform set_config('request.jwt.claim.sub', v_approver::text, true);
  perform public.approve_policy_version(v_version.id, now(), array['D01', 'D06']);

  if (select count(*) from public.policy_decisions where code in ('D01', 'D06') and status = 'resolved') <> 2 then
    perform ok(false, 'Test 3 failed: approving the awards draft did not resolve D01 and D06'); return;
  end if;
  perform ok(true, 'approving the awards draft resolves D01 and D06');
end $$;

select * from finish();

rollback;
