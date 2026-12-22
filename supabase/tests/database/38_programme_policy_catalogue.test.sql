begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into auth.users(id,email) values
 ('38000000-0000-0000-0000-000000000001','catalogue-gov@example.test'),
 ('38000000-0000-0000-0000-000000000002','catalogue-requester@example.test'),
 ('38000000-0000-0000-0000-000000000003','catalogue-approver@example.test');
insert into public.role_grants(user_id,role,scope_type,reason,requested_by,status,decided_by,decided_at)
values ('38000000-0000-0000-0000-000000000001','governance','global','Catalogue test','38000000-0000-0000-0000-000000000002','active','38000000-0000-0000-0000-000000000003',now());

set local role anon;
select throws_ok($$select public.register_programme_policy_catalogue()$$,'42501',null,'anonymous registration denied');
set local role authenticated;
set local request.jwt.claims = '{"sub":"38000000-0000-0000-0000-000000000002","role":"authenticated"}';
select throws_ok($$select public.register_programme_policy_catalogue()$$,'42501',null,'ordinary actor cannot register policy keys');
set local request.jwt.claims = '{"sub":"38000000-0000-0000-0000-000000000001","role":"authenticated"}';
select lives_ok($$select public.register_programme_policy_catalogue()$$,'global governor registers the catalogue');
select is((select count(*) from public.policies where key in ('contribution_awards','consent','graduate_terms','inventory_planning','reservation_terms','github_access','repository_eligibility','quality_rubric','issue_claims')),9::bigint,'every established runtime and decision key exists');
select is(public.register_programme_policy_catalogue(),0,'repeated registration is idempotent');
select is((select count(*) from public.policy_versions where policy_id in (select id from public.policies where key in ('contribution_awards','consent','graduate_terms','inventory_planning','reservation_terms','github_access','repository_eligibility','quality_rubric','issue_claims'))),0::bigint,'no draft or approved versions created implicitly');
select is((select count(*) from public.policy_decisions where status='resolved'),0::bigint,'no decision resolved');
reset role;
select is((select count(*) from public.audit_events where action='policy.catalogue_registered' and actor_id='38000000-0000-0000-0000-000000000001'),8::bigint,'one audit event per newly registered key');
select is((select title from public.policies where key='issue_claims'),'Issue Claims Policy','existing parent metadata remains untouched');
select * from finish();
rollback;
