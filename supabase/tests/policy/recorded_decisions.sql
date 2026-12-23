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

select plan(4);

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

  v_xp := v_version.config #>> '{tiers,B1,xp}';
  v_vc := v_version.config #>> '{tiers,B1,vc}';
  v_bonus_vc := v_version.config #>> '{first_merge_bonus,vc}';
  v_coauthors := v_version.config #>> '{first_merge_bonus,coauthors_eligible}';

  perform ok(v_version.id is not null, 'the migration recorded an awards draft');

  perform ok(
    v_xp is not distinct from '150'
    and v_vc is not null
    and v_bonus_vc is not distinct from '50'
    and v_coauthors is not distinct from 'false',
    format(
      'the awards draft carries the full tier table, B1 at 150 XP and a 50 VC bonus (B1 %s XP, %s VC, bonus %s, coauthors %s)',
      coalesce(v_xp, 'missing'), coalesce(v_vc, 'missing'),
      coalesce(v_bonus_vc, 'missing'), coalesce(v_coauthors, 'missing')
    )
  );

  -- 2. Recording a draft resolves nothing on its own.
  perform ok(
    not exists (
      select 1 from public.policy_decisions
      where code in ('D01', 'D06', 'D07', 'D12') and status = 'resolved'
    ),
    'recording the drafts resolved no decision'
  );

  -- 3. A governance user can then approve the awards draft, which closes D01
  -- and D06 together.
  if v_version.id is not null then
    perform set_config('request.jwt.claim.sub', v_approver::text, true);
    perform public.approve_policy_version(v_version.id, now(), array['D01', 'D06']);
  end if;

  perform ok(
    (select count(*) from public.policy_decisions where code in ('D01', 'D06') and status = 'resolved') = 2,
    'approving the awards draft resolves D01 and D06'
  );
end $$;

select * from finish();

rollback;
