-- Issue #10: Verify parent policy key 'issue_claims' is registered without
-- auto-approving any live policy version, fails closed until governance approves
-- a valid claim_days value, and sets expires_at accordingly once approved.
begin;

create extension if not exists pgtap with schema extensions;

select plan(7);

-- 1. Parent policy row exists from migrations
select is(
  (select count(*) from public.policies where key = 'issue_claims'),
  1::bigint,
  'issue_claims parent policy row is registered by migration'
);

-- 2. No live/approved policy_versions row is auto-created by migration
select is(
  (
    select count(*)
    from public.policy_versions pv
    join public.policies p on p.id = pv.policy_id
    where p.key = 'issue_claims'
      and pv.status = 'approved'
  ),
  0::bigint,
  'migration does not auto-approve any issue_claims policy version'
);

-- Seed isolated synthetic fixtures
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000036a1', 'gov1-f36@test.local'),
  ('00000000-0000-0000-0000-0000000036a2', 'gov2-f36@test.local'),
  ('00000000-0000-0000-0000-0000000036a3', 'requester-f36@test.local'),
  ('00000000-0000-0000-0000-0000000036b1', 'student-f36@test.local');

insert into public.role_grants (user_id, role, scope_type, status, reason, requested_by, decided_by, decided_at, decision_reason) values
  ('00000000-0000-0000-0000-0000000036a1', 'governance', 'global', 'active', 'Test fixture', '00000000-0000-0000-0000-0000000036a3', '00000000-0000-0000-0000-0000000036a2', now(), 'Approved for test'),
  ('00000000-0000-0000-0000-0000000036a2', 'governance', 'global', 'active', 'Test fixture', '00000000-0000-0000-0000-0000000036a3', '00000000-0000-0000-0000-0000000036a1', now(), 'Approved for test');

insert into public.cohorts (id, code, name, intake_number, status, eligible_academic_years) values
  ('36000000-0000-0000-0000-000000003601', 'C36T', 'Cohort Issue Claims Test', 1, 'active', array[1, 2]::smallint[]);

insert into public.policies (id, key, title) values
  ('36000000-0000-0000-0000-000000003650', 'consent', 'Consent Fixture F36')
on conflict (key) do nothing;

insert into public.policy_versions (
  id, policy_id, version_number, status, config, unresolved_keys, effective_from, drafted_by, approved_by, approved_at
) values (
  '36000000-0000-0000-0000-000000003659',
  (select id from public.policies where key = 'consent'),
  1,
  'approved',
  '{}'::jsonb,
  '{}',
  now() - interval '1 day',
  '00000000-0000-0000-0000-0000000036a1',
  '00000000-0000-0000-0000-0000000036a2',
  now() - interval '1 day'
);

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status,
  consent_policy_version_id, consent_given_at, decided_by, decided_at
) values (
  '36000000-0000-0000-0000-000000003661',
  '00000000-0000-0000-0000-0000000036b1',
  '36000000-0000-0000-0000-000000003601',
  1,
  'accepted',
  '36000000-0000-0000-0000-000000003659',
  now(),
  '00000000-0000-0000-0000-0000000036a1',
  now()
);

insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year, status) values
  ('36000000-0000-0000-0000-000000003621', '36000000-0000-0000-0000-000000003601', '00000000-0000-0000-0000-0000000036b1', '36000000-0000-0000-0000-000000003661', 1, 'active');

insert into public.repositories (id, github_repo_id, full_name, html_url) values
  ('36000000-0000-0000-0000-000000003631', 36000001, 'vedam-test/issue-claims-reg', 'https://github.com/vedam-test/issue-claims-reg');

insert into public.curated_issues (id, repository_id, github_issue_number, title, html_url, status) values
  ('36000000-0000-0000-0000-000000003641', '36000000-0000-0000-0000-000000003631', 10, 'Test issue for claim policy', 'https://github.com/vedam-test/issue-claims-reg/issues/10', 'open');

-- 3. Student claim fails closed while no approved issue_claims version exists
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000036b1", "role": "authenticated"}';

select throws_like(
  $$ select public.claim_issue('36000000-0000-0000-0000-000000003641', '36000000-0000-0000-0000-000000003621', 'Before approval') $$,
  '%no approved issue_claims policy%',
  'claim_issue fails closed before governance approves an issue_claims version'
);

-- 4. Governance drafter creates a draft version for the pre-registered issue_claims policy
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000036a1", "role": "authenticated"}';

select lives_ok(
  $$
    insert into public.policy_versions (
      id, policy_id, version_number, status, config, unresolved_keys, public_summary, drafted_by
    ) values (
      '36000000-0000-0000-0000-000000003671',
      (select id from public.policies where key = 'issue_claims'),
      1,
      'draft',
      '{"claim_days": 9}'::jsonb,
      '{}',
      'Synthetic regression fixture for claim duration',
      '00000000-0000-0000-0000-0000000036a1'
    )
  $$,
  'governance drafter can draft a policy version under the registered issue_claims key'
);

-- 5. Independent governance member approves via approve_policy_version
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000036a2", "role": "authenticated"}';

select lives_ok(
  $$
    select public.approve_policy_version(
      '36000000-0000-0000-0000-000000003671',
      now(),
      array[]::text[],
      null
    )
  $$,
  'independent governance approver can approve issue_claims version via RPC'
);

-- 6. Student can now claim and expires_at reflects approved claim_days (9 days)
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000036b1", "role": "authenticated"}';

select lives_ok(
  $$
    select public.claim_issue(
      '36000000-0000-0000-0000-000000003641',
      '36000000-0000-0000-0000-000000003621',
      'After approval'
    )
  $$,
  'claim_issue succeeds after governance approves an issue_claims version'
);

select ok(
  (
    select
      abs(extract(epoch from ((c.expires_at - c.claimed_at) - interval '9 days'))) < 5
    from public.issue_claims c
    where c.issue_id = '36000000-0000-0000-0000-000000003641'
      and c.membership_id = '36000000-0000-0000-0000-000000003621'
      and c.status = 'active'
  ),
  'claim_issue sets expires_at to claimed_at + 9 days from approved policy'
);

select * from finish();
rollback;
