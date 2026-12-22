begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

insert into auth.users (id, email) values
  ('f2300000-0000-4000-8000-000000000001', 'project-owner@example.test'),
  ('f2300000-0000-4000-8000-000000000002', 'project-peer@example.test'),
  ('f2300000-0000-4000-8000-000000000003', 'project-outsider@example.test');

insert into public.policies (id, key, title) values
  ('f2300000-0000-4000-8000-000000000010', 'f23_test_consent', 'F23 Test Consent');

insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys,
                                    drafted_by, approved_by, approved_at, effective_from) values
  ('f2300000-0000-4000-8000-000000000011', 'f2300000-0000-4000-8000-000000000010', 1, 'approved', '{}', '{}',
   'f2300000-0000-4000-8000-000000000002', 'f2300000-0000-4000-8000-000000000003', now(), now());

insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
  ('f2300000-0000-4000-8000-000000000020', 'F23-TEST', 'Project incubation cohort', 1, array[1]::smallint[]),
  ('f2300000-0000-4000-8000-000000000021', 'F23-OTHER', 'Other project cohort', 230021, array[1]::smallint[]);

insert into public.applications (
  id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id,
  consent_given_at, decided_by, decided_at
) values
  ('f2300000-0000-4000-8000-000000000030', 'f2300000-0000-4000-8000-000000000001', 'f2300000-0000-4000-8000-000000000020',
   1, 'accepted', 'f2300000-0000-4000-8000-000000000011', now(), 'f2300000-0000-4000-8000-000000000003', now()),
  ('f2300000-0000-4000-8000-000000000031', 'f2300000-0000-4000-8000-000000000002', 'f2300000-0000-4000-8000-000000000020',
   1, 'accepted', 'f2300000-0000-4000-8000-000000000011', now(), 'f2300000-0000-4000-8000-000000000003', now()),
  ('f2300000-0000-4000-8000-000000000032', 'f2300000-0000-4000-8000-000000000003', 'f2300000-0000-4000-8000-000000000021',
   1, 'accepted', 'f2300000-0000-4000-8000-000000000011', now(), 'f2300000-0000-4000-8000-000000000002', now());

insert into public.cohort_memberships (cohort_id, user_id, application_id, academic_year, status) values
  ('f2300000-0000-4000-8000-000000000020', 'f2300000-0000-4000-8000-000000000001', 'f2300000-0000-4000-8000-000000000030', 1, 'active'),
  ('f2300000-0000-4000-8000-000000000020', 'f2300000-0000-4000-8000-000000000002', 'f2300000-0000-4000-8000-000000000031', 1, 'active'),
  ('f2300000-0000-4000-8000-000000000021', 'f2300000-0000-4000-8000-000000000003', 'f2300000-0000-4000-8000-000000000032', 1, 'active');

insert into auth.users (id, email)
select ('f2300000-0000-4000-8000-00000000000' || actor)::uuid, 'f23-staff-' || actor || '@example.test'
from generate_series(4, 7) actor;

insert into public.repositories (id, github_repo_id, full_name, html_url, is_archived) values
  ('f2300000-0000-4000-8000-000000000050', 230050, 'example/working-project', 'https://github.com/example/working-project', false),
  ('f2300000-0000-4000-8000-000000000051', 230051, 'example/archived-project', 'https://github.com/example/archived-project', true),
  ('f2300000-0000-4000-8000-000000000052', 230052, 'example/shared-upstream', 'https://github.com/example/shared-upstream', false);

insert into public.role_grants (user_id, role, scope_type, scope_id, status, reason, requested_by, decided_by, decided_at)
values
  ('f2300000-0000-4000-8000-000000000001', 'technical_lead', 'global', null, 'active',
   'Owner conflict fixture', 'f2300000-0000-4000-8000-000000000006', 'f2300000-0000-4000-8000-000000000007', now()),
  ('f2300000-0000-4000-8000-000000000004', 'technical_lead', 'cohort', 'f2300000-0000-4000-8000-000000000020', 'active',
   'Scoped reviewer', 'f2300000-0000-4000-8000-000000000006', 'f2300000-0000-4000-8000-000000000007', now()),
  ('f2300000-0000-4000-8000-000000000005', 'verification_lead', 'repository', 'f2300000-0000-4000-8000-000000000050', 'active',
   'Scoped approver', 'f2300000-0000-4000-8000-000000000006', 'f2300000-0000-4000-8000-000000000007', now()),
  ('f2300000-0000-4000-8000-000000000005', 'verification_lead', 'repository', 'f2300000-0000-4000-8000-000000000052', 'active',
   'Upstream F11 reviewer', 'f2300000-0000-4000-8000-000000000006', 'f2300000-0000-4000-8000-000000000007', now()),
  ('f2300000-0000-4000-8000-000000000006', 'technical_lead', 'repository', 'f2300000-0000-4000-8000-000000000051', 'active',
   'Out of scope reviewer', 'f2300000-0000-4000-8000-000000000003', 'f2300000-0000-4000-8000-000000000007', now());

create function pg_temp.project_id() returns uuid language sql immutable as $$
  select 'f2300000-0000-4000-8000-000000000040'::uuid;
$$;
create function pg_temp.cohort_id() returns uuid language sql immutable as $$
  select 'f2300000-0000-4000-8000-000000000020'::uuid;
$$;
create function pg_temp.repo_id() returns uuid language sql immutable as $$
  select 'f2300000-0000-4000-8000-000000000050'::uuid;
$$;
create function pg_temp.project_version() returns timestamptz language sql stable as $$
  select updated_at from public.projects where id = pg_temp.project_id();
$$;
create function pg_temp.actor(p_actor integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('role', 'authenticated', 'sub', 'f2300000-0000-4000-8000-00000000000' || p_actor)::text, true);
end;
$$;

grant execute on function pg_temp.actor(integer), pg_temp.project_id(), pg_temp.cohort_id(),
  pg_temp.repo_id(), pg_temp.project_version() to authenticated;

set local role authenticated;
do $$ begin perform pg_temp.actor(1); end $$;

select throws_ok(
  $$ select public.save_project_draft(pg_temp.project_id(), pg_temp.cohort_id(), 'Archived', 'builder',
                                      p_repository_name => 'example/archived-project') $$,
  'P2302', 'Repository is unavailable', 'An archived registry record cannot be linked'
);
select throws_ok(
  $$ select public.save_project_draft(pg_temp.project_id(), pg_temp.cohort_id(), 'Unknown', 'builder',
                                      p_repository_name => 'example/not-registered') $$,
  'P2302', 'Repository is unavailable', 'An unregistered repository cannot be forged'
);
select lives_ok(
  $$ select public.save_project_draft(pg_temp.project_id(), pg_temp.cohort_id(), 'First draft', 'builder',
      'Purpose', 'MIT', 'https://example.test/example', 'https://example.test/contribute',
      p_repository_name => 'Example/Working-Project') $$,
  'Repository linkage uses the registered case-insensitive name'
);
select is((select repository_id from public.projects where id = pg_temp.project_id()), pg_temp.repo_id(),
  'The draft stores the registry ID');
select throws_ok(
  $$ select public.transition_project(pg_temp.project_id(), 'list', pg_temp.project_version()) $$,
  'P2303', 'Listing opens on programme day 91', 'An approved calendar is required'
);

reset role;
insert into public.cohort_calendar_versions (id, cohort_id, version_number, status, start_date, timezone, drafted_by, change_reason)
values ('f2300000-0000-4000-8000-000000000060', pg_temp.cohort_id(), 1, 'draft',
        (now() at time zone 'Asia/Kolkata')::date - 90, 'Asia/Kolkata',
        'f2300000-0000-4000-8000-000000000006', 'Day 90 after one pause');

insert into public.cohort_calendar_pauses (calendar_version_id, paused_dates, reason, created_by)
values ('f2300000-0000-4000-8000-000000000060', daterange((now() at time zone 'Asia/Kolkata')::date - 5,
       (now() at time zone 'Asia/Kolkata')::date - 4), 'One day pause', 'f2300000-0000-4000-8000-000000000006');

update public.cohort_calendar_versions
set status = 'approved', approved_by = 'f2300000-0000-4000-8000-000000000007', approved_at = now()
where id = 'f2300000-0000-4000-8000-000000000060';

set local role authenticated;
select is(public.cohort_programme_day(pg_temp.cohort_id()), 90, 'A pause is counted in the approved calendar');
select throws_ok(
  $$ select public.transition_project(pg_temp.project_id(), 'list', pg_temp.project_version()) $$,
  'P2303', 'Listing opens on programme day 91', 'Day 90 still blocks listing after the pause'
);

reset role;
update public.cohort_calendar_versions set status = 'superseded' where id = 'f2300000-0000-4000-8000-000000000060';
insert into public.cohort_calendar_versions (cohort_id, version_number, status, start_date, timezone, drafted_by, approved_by, approved_at, change_reason)
values (pg_temp.cohort_id(), 2, 'approved', (now() at time zone 'Asia/Kolkata')::date - 90, 'Asia/Kolkata',
        'f2300000-0000-4000-8000-000000000006', 'f2300000-0000-4000-8000-000000000007', now(), 'Day 91');

set local role authenticated;
select is(public.cohort_programme_day(pg_temp.cohort_id()), 91, 'The boundary fixture is on programme day 91');
select lives_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000041', pg_temp.cohort_id(), 'Incomplete', 'builder',
      p_repository_name => 'example/working-project') $$,
  'A draft link does not reserve the repository'
);
select throws_ok(
  $$ select public.transition_project('f2300000-0000-4000-8000-000000000041', 'list',
     (select updated_at from public.projects where id = 'f2300000-0000-4000-8000-000000000041')) $$,
  'P2304', 'Project evidence or repository is incomplete', 'Day 91 alone does not list incomplete evidence'
);
select is(public.transition_project(pg_temp.project_id(), 'list', pg_temp.project_version()), pg_temp.project_id(),
  'The owner can list complete evidence on Day 91');
select is((select count(*) from public.repository_classifications where repository_id = pg_temp.repo_id()),
  0::bigint, 'Listing creates no scoring eligibility');

do $$ begin perform pg_temp.actor(2); end $$;
select is((select status::text from public.projects where id = pg_temp.project_id()), 'listed',
  'A cohort peer can read the listed project');
select throws_ok(
  $$ select public.transition_project(pg_temp.project_id(), 'request', pg_temp.project_version()) $$,
  '42501', 'Project is unavailable', 'A peer cannot request verification on behalf of the owner'
);

do $$ begin perform pg_temp.actor(3); end $$;
select is((select count(*) from public.projects where id = pg_temp.project_id()), 0::bigint,
  'A member of a different cohort cannot read a listed project by ID');

do $$ begin perform pg_temp.actor(5); end $$;
select is((select status::text from public.projects where id = pg_temp.project_id()), 'listed',
  'An authorized repository-scoped reviewer can still read the listed project');
do $$ begin perform pg_temp.actor(1); end $$;
select lives_ok(
  $$ select public.save_project_draft('f2300000-0000-4000-8000-000000000042', pg_temp.cohort_id(),
       'Shared upstream project','upstream','Example purpose','MIT','https://example.test:65535/demo',
       'https://example.test/docs',p_repository_name => 'example/shared-upstream') $$,
  'The draft accepts an evidence URL with the highest valid port'
);
reset role;
update public.projects set contributor_docs_url = 'https://example.test:65536/docs'
where id = 'f2300000-0000-4000-8000-000000000042';
set local role authenticated;
select throws_ok(
  $$ select public.transition_project(p.id,'list',p.updated_at) from public.projects p
     where p.id = 'f2300000-0000-4000-8000-000000000042' $$,
  'P2304','Project evidence or repository is incomplete','Legacy malformed evidence cannot qualify for listing'
);
select lives_ok(
  $$ select public.save_project_draft(p.id,p.cohort_id,p.name,p.route,p.purpose,p.license,
       p.working_example_url,'https://example.test/docs',p.updated_at,'example/shared-upstream')
     from public.projects p where p.id = 'f2300000-0000-4000-8000-000000000042' $$,
  'The owner can repair a previously stored malformed link'
);
select lives_ok(
  $$ select public.transition_project(p.id,'list',p.updated_at) from public.projects p
     where p.id = 'f2300000-0000-4000-8000-000000000042' $$,
  'The owner can list a shared upstream project'
);
select lives_ok(
  $$ select public.transition_project(p.id,'request',p.updated_at) from public.projects p
     where p.id = 'f2300000-0000-4000-8000-000000000042' $$,
  'A request alone does not confirm the association'
);
do $$ begin perform pg_temp.actor(5); end $$;
select lives_ok(
  $$ select public.classify_repository('f2300000-0000-4000-8000-000000000052','verified','Independent F11 verification') $$,
  'An unconfirmed upstream listing and request leave independent F11 verification available'
);

do $$ begin perform pg_temp.actor(1); end $$;
select is(public.transition_project(pg_temp.project_id(), 'request', pg_temp.project_version()), pg_temp.project_id(),
  'The owner can request independent verification');
select is((select count(*) from public.get_project_review_queue()), 0::bigint,
  'A staff role does not put the owner’s own project in their verification queue');
select throws_ok(
  $$ select public.review_project(pg_temp.project_id(), 1, 'verify', 'Own review') $$,
  '42501', 'Project is unavailable', 'An owner with a technical grant cannot review their own project'
);

do $$ begin perform pg_temp.actor(3); end $$;
select is((select count(*) from public.projects where id = pg_temp.project_id()), 0::bigint,
  'A member of a different cohort cannot read a project awaiting verification');
select throws_ok(
  $$ select public.verify_project(pg_temp.project_id(), 'Cross-cohort legacy approval') $$,
  '42501', 'Project is unavailable', 'The compatibility RPC rejects a caller without review scope'
);

do $$ begin perform pg_temp.actor(6); end $$;
select is((select count(*) from public.get_project_review_queue()), 0::bigint, 'An unrelated repository grant cannot see the queue entry');
select throws_ok(
  $$ select public.review_project(pg_temp.project_id(), 1, 'verify', 'Out of scope') $$,
  '42501', 'Project is unavailable', 'An out-of-scope review is blocked in the command'
);

do $$ begin perform pg_temp.actor(5); end $$;
select throws_ok(
  $$ select public.approve_project_verification(pg_temp.project_id(), 'No review yet', 1) $$,
  'P2305', 'Independent technical recommendation required', 'A scoped approver needs independent evidence'
);
do $$ begin perform pg_temp.actor(4); end $$;
select throws_ok(
  $$ select public.review_project(pg_temp.project_id(), 1, 'verify', 'Unconfirmed recommendation') $$,
  'P2308', 'Confirm the project repository association before recommending verification',
  'A technical recommendation explicitly confirms the association'
);
select lives_ok(
  $$ select public.review_project(pg_temp.project_id(), 1, 'verify', 'Round one recommendation', true) $$,
  'The cohort-scoped technical lead can recommend verification'
);
do $$ begin perform pg_temp.actor(5); end $$;
select throws_ok(
  $$ select public.classify_repository(pg_temp.repo_id(), 'verified', 'Skip panel') $$,
  'P2307', 'Use the student project verification workflow for this repository',
  'A staff-confirmed association now blocks the F11 bypass'
);
do $$ begin perform pg_temp.actor(4); end $$;
select throws_ok(
  $$ select public.review_project(pg_temp.project_id(), 1, 'verify', 'Retry', true) $$,
  'P2306', 'A review is already recorded for this round', 'A duplicate review cannot be appended'
);
select throws_ok(
  $$ select public.approve_project_verification(pg_temp.project_id(), 'My own recommendation', 1) $$,
  'P2305', 'Independent technical recommendation required', 'A reviewer cannot approve their own recommendation'
);

do $$
begin
  perform pg_temp.actor(1);
  perform public.transition_project(pg_temp.project_id(), 'withdraw', pg_temp.project_version());
  perform public.transition_project(pg_temp.project_id(), 'list', pg_temp.project_version());
  perform public.transition_project(pg_temp.project_id(), 'request', pg_temp.project_version());
  perform pg_temp.actor(5);
end $$;

select throws_ok(
  $$ select public.approve_project_verification(pg_temp.project_id(), 'Stale approval', 1) $$,
  'P2301', 'Project has changed', 'An old approval form cannot apply to a new round'
);
select throws_ok(
  $$ select public.approve_project_verification(pg_temp.project_id(), 'Old recommendation', 2) $$,
  'P2305', 'Independent technical recommendation required', 'A recommendation from a previous round cannot carry forward'
);

do $$ begin perform pg_temp.actor(4); end $$;
select lives_ok(
  $$ select public.review_project(pg_temp.project_id(), 2, 'request_changes', 'Please update the documentation') $$,
  'A technical reviewer can send the project back to incubation'
);
select is((select status::text from public.projects where id = pg_temp.project_id()), 'incubating',
  'Returned evidence is private again');
do $$ begin perform pg_temp.actor(2); end $$;
select is((select count(*) from public.projects where id = pg_temp.project_id()), 0::bigint,
  'Other learners cannot see a returned draft');

do $$
begin
  perform pg_temp.actor(1);
  perform public.transition_project(pg_temp.project_id(), 'list', pg_temp.project_version());
  perform public.transition_project(pg_temp.project_id(), 'request', pg_temp.project_version());
  perform pg_temp.actor(4);
  perform public.review_project(pg_temp.project_id(), 3, 'verify', 'Current recommendation', true);
  perform pg_temp.actor(5);
end $$;

select ok((select can_verify from public.get_project_review_queue() where id = pg_temp.project_id()),
  'The independent approver sees the current recommendation available');
select throws_ok(
  $$ select public.verify_project(pg_temp.project_id(), 'Legacy approval of current round') $$,
  'P2301', 'Project has changed', 'The compatibility RPC cannot approve a newer round implicitly'
);
select throws_ok(
  $$ select public.verify_project(pg_temp.project_id(), 'Backdating attempt', now() - interval '1 minute') $$,
  '22023', 'Project verification takes effect at approval', 'The existing entry point rejects retroactive activation'
);

reset role;
insert into public.conflict_declarations (user_id, project_id, reason, declared_by)
values ('f2300000-0000-4000-8000-000000000005', pg_temp.project_id(), 'Test conflict', 'f2300000-0000-4000-8000-000000000005');
set local role authenticated;
select throws_ok(
  $$ select public.approve_project_verification(pg_temp.project_id(), 'Conflicted approval', 3) $$,
  '42501', 'Project is unavailable', 'A declared project conflict blocks approval'
);
reset role;
update public.conflict_declarations set withdrawn_at = now(), withdrawn_by = 'f2300000-0000-4000-8000-000000000005'
where user_id = 'f2300000-0000-4000-8000-000000000005' and project_id = pg_temp.project_id();
set local role authenticated;

select lives_ok(
  $$ select public.approve_project_verification(pg_temp.project_id(), 'Approved by independent lead', 3) $$,
  'A separate, scoped approver can activate verification'
);
do $$ begin perform pg_temp.actor(3); end $$;
select is((select count(*) from public.projects where id = pg_temp.project_id()), 0::bigint,
  'A member of a different cohort cannot read a verified project by ID');
do $$ begin perform pg_temp.actor(5); end $$;
select results_eq(
  $$ select status::text, verified_at from public.projects where id = pg_temp.project_id() $$,
  $$ select 'verified'::text, lower(effective_period) from public.repository_classifications
     where repository_id = pg_temp.repo_id() and category = 'verified' $$,
  'The project activation and repository lower bound are identical'
);
select is(
  (select count(*) from public.repository_classifications c join public.projects p on p.repository_id = c.repository_id
   where p.id = pg_temp.project_id() and c.category = 'verified'
     and c.effective_period @> (p.verified_at - interval '1 microsecond')),
  0::bigint, 'A pre-activation merge is outside the verified interval'
);

do $$ begin perform pg_temp.actor(1); end $$;
select throws_ok(
  $$ select public.revoke_project(pg_temp.project_id(), pg_temp.project_version(), 'Owner revocation') $$,
  '42501', 'Project is unavailable', 'A conflicted owner cannot revoke their own project'
);
do $$ begin perform pg_temp.actor(5); end $$;
select throws_ok(
  $$ select public.revoke_project(pg_temp.project_id(), pg_temp.project_version(), E' \t ') $$,
  '22023', 'Revocation reason is required', 'Revocation needs a substantive recorded reason'
);
select lives_ok(
  $$ select public.revoke_project(pg_temp.project_id(), pg_temp.project_version(), 'Revoked by independent lead') $$,
  'A scoped independent lead can revoke with an explanation'
);
select throws_ok(
  $$ select public.revoke_project(pg_temp.project_id(), pg_temp.project_version(), 'Repeat revocation') $$,
  'P2301', 'Project has changed', 'Revocation cannot be recorded twice'
);
select results_eq(
  $$ select status::text, revoked_at from public.projects where id = pg_temp.project_id() $$,
  $$ select 'revoked'::text, upper(effective_period) from public.repository_classifications
     where repository_id = pg_temp.repo_id() and category = 'verified' and is_revocation $$,
  'Revocation closes the verified interval at the same timestamp and keeps its history'
);
select is(
  (select c.category::text from public.repository_classifications c join public.projects p on p.repository_id = c.repository_id
   where p.id = pg_temp.project_id() and c.effective_period @> p.revoked_at),
  'listed', 'A merge at the revocation instant is no longer verified'
);

reset role;
select is((select count(*) from public.audit_events where entity_id = pg_temp.project_id() and action = 'project.verified'),
  1::bigint, 'Verification records one project audit event');
select is((select count(*) from public.audit_events where entity_id = pg_temp.project_id() and action = 'project.revoked'),
  1::bigint, 'Revocation records one project audit event');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select * from public.get_project_review_queue() $$,
  '42501', 'permission denied for function get_project_review_queue', 'Anonymous callers cannot see staff verification data');
select * from finish();
rollback;
