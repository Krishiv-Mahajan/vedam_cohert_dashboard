-- F18 read-only catalogue: self-contained, transaction-scoped fixture data.
-- Policy approvals below are test fixtures only, never live policy decisions.
begin;
create extension if not exists pgtap with schema extensions;
select plan(47);

insert into auth.users (id, email) values
 ('18000000-0000-4000-8000-000000000001', 'catalogue-drafter@test.local'),
 ('18000000-0000-4000-8000-000000000002', 'catalogue-approver@test.local'),
 ('18000000-0000-4000-8000-000000000003', 'catalogue-member@test.local'),
 ('18000000-0000-4000-8000-000000000004', 'catalogue-applicant@test.local');
insert into public.policies (id, key, title) values
 ('18100000-0000-4000-8000-000000000001', 'f18_fixture_terms', 'F18 fixture policy');
insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys, drafted_by, approved_by, approved_at, effective_from) values
 ('18200000-0000-4000-8000-000000000001', '18100000-0000-4000-8000-000000000001', 1, 'approved', '{}', '{}', '18000000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000002', now(), now() - interval '1 hour');
update public.policy_decisions set status = 'resolved', resolved_by_version_id = '18200000-0000-4000-8000-000000000001', resolved_by = '18000000-0000-4000-8000-000000000002', resolved_at = now() where code = 'D05';
-- Genuine admitted-member fixtures; a signed-in account alone is not a member.
insert into public.policies (id, key, title) values
 ('18100000-0000-4000-8000-000000000002', 'consent', 'F18 test consent');
insert into public.policy_versions (id, policy_id, version_number, status, config, unresolved_keys, drafted_by, approved_by, approved_at, effective_from) values
 ('18200000-0000-4000-8000-000000000002', '18100000-0000-4000-8000-000000000002', 1, 'approved', '{}', '{}', '18000000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000002', now(), now() - interval '1 hour');
insert into public.cohorts (id, code, name, intake_number, eligible_academic_years) values
 ('18700000-0000-4000-8000-000000000001', 'F18', 'Catalogue test cohort', 118, array[1]::smallint[]);
insert into public.applications (id, applicant_id, cohort_id, academic_year, status, consent_policy_version_id, consent_given_at, decided_by, decided_at) values
 ('18800000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000003', '18700000-0000-4000-8000-000000000001', 1, 'accepted', '18200000-0000-4000-8000-000000000002', now(), '18000000-0000-4000-8000-000000000002', now());
insert into public.cohort_memberships (id, cohort_id, user_id, application_id, academic_year) values
 ('18900000-0000-4000-8000-000000000001', '18700000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000003', '18800000-0000-4000-8000-000000000001', 1);
insert into public.reward_offer_terms (id, version_number, status, hold_duration, collection_window, cancellation_terms, exchange_rules, drafted_by, approved_by, approved_at) values
 ('18300000-0000-4000-8000-000000000001', 1, 'approved', interval '1 day', 'Event collection', 'Release hold on cancellation', 'Member agreement for substitution', '18000000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000002', now());
insert into public.reward_offer_terms (id, version_number, status, hold_duration, collection_window, cancellation_terms, exchange_rules, drafted_by) values
 ('18300000-0000-4000-8000-000000000002', 2, 'draft', interval '1 day', 'Draft', 'Draft', 'Draft', '18000000-0000-4000-8000-000000000001');
insert into public.reward_items (id, name, kind, status, offer_terms_id, provider_confirmed_by, provider_confirmed_at) values
 ('18400000-0000-4000-8000-000000000001', 'Fixture shirt', 'merchandise', 'published', '18300000-0000-4000-8000-000000000001', null, null),
 ('18400000-0000-4000-8000-000000000002', 'Fixture pass', 'benefit', 'published', '18300000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000001', now()),
 ('18400000-0000-4000-8000-000000000003', 'Proposed shipment', 'merchandise', 'proposed', null, null, null);
insert into public.reward_variants (id, item_id, sku, label, vc_price, status, received_qty, reserved_qty, fulfilled_qty, quarantined_qty) values
 ('18500000-0000-4000-8000-000000000001', '18400000-0000-4000-8000-000000000001', 'F18-S', 'Small', 30, 'published', 5, 1, 1, 1),
 ('18500000-0000-4000-8000-000000000002', '18400000-0000-4000-8000-000000000001', 'F18-M', 'Medium', 30, 'published', 0, 0, 0, 0),
 ('18500000-0000-4000-8000-000000000003', '18400000-0000-4000-8000-000000000001', 'F18-L', 'Large', null, 'draft', 0, 0, 0, 0),
 ('18500000-0000-4000-8000-000000000004', '18400000-0000-4000-8000-000000000002', 'F18-PASS', 'General pass', 40, 'published', 1, 0, 0, 0),
 ('18500000-0000-4000-8000-000000000005', '18400000-0000-4000-8000-000000000003', 'F18-PROP', 'Proposed', 30, 'published', 0, 0, 0, 0);
insert into public.inventory_plans (variant_id, proposed_quantity, proposed_unit_cost) values
 ('18500000-0000-4000-8000-000000000002', 100, 0);
insert into public.wallets (id, user_id) values
 ('18600000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000003'),
 ('18600000-0000-4000-8000-000000000002', '18000000-0000-4000-8000-000000000002');

set local role anon;
select throws_ok($$ select * from public.reward_items $$, '42501', null, 'Anonymous visitors cannot read the private catalogue');
set local role authenticated;
set local request.jwt.claims to '{"sub":"18000000-0000-4000-8000-000000000003","role":"authenticated"}';
select is((select count(*) from public.reward_items), 2::bigint, 'Members see only published merchandise and benefits');
select is((select count(*) from public.reward_items where id = '18400000-0000-4000-8000-000000000003'), 0::bigint, 'Direct IDs cannot expose proposed items');
select is((select count(*) from public.reward_variants), 3::bigint, 'Only published variants of published items are visible');
select is((select count(*) from public.reward_variants where id = '18500000-0000-4000-8000-000000000003'), 0::bigint, 'Draft size is not exposed as a purchasable variant');
select is((select count(*) from public.reward_variants where id = '18500000-0000-4000-8000-000000000005'), 0::bigint, 'A published variant under a proposed parent is hidden');
select is((select available_qty from public.reward_variants where sku = 'F18-S'), 2, 'Available stock excludes reserved, fulfilled and quarantined units');
select is((select available_qty from public.reward_variants where sku = 'F18-M'), 0, 'One hundred proposed units do not replenish a sold-out size');
select is((select count(*) from public.reward_offer_terms), 1::bigint, 'Members see approved terms only');
select is((select count(*) from public.inventory_plans), 0::bigint, 'Private procurement planning is not part of member catalogue reads');
select is((select count(*) from public.wallet_balances where user_id = '18000000-0000-4000-8000-000000000002'), 0::bigint, 'Peer wallet balances remain hidden');
select is((select vc_available from public.wallet_balances where user_id = '18000000-0000-4000-8000-000000000003'), 0::bigint, 'Read-only catalogue fixture does not post credits or holds');
select is((select count(*) from public.reward_variants where id = '18500000-0000-4000-8000-000000000001' and item_id = '18400000-0000-4000-8000-000000000002'), 0::bigint, 'An exact variant ID must also match the selected item');
-- Direct Data API/RLS access must agree with the application capability gate.
set local request.jwt.claims to '{"sub":"18000000-0000-4000-8000-000000000004","role":"authenticated"}';
select is((select count(*) from public.reward_items), 0::bigint, 'Unadmitted signed-in accounts cannot bypass the page gate through reward_items');
select is((select count(*) from public.reward_variants), 0::bigint, 'Unadmitted signed-in accounts cannot read variant stock/prices directly');
select is((select count(*) from public.reward_offer_terms), 0::bigint, 'Unadmitted signed-in accounts cannot read offer terms directly');
-- User-editable JWT metadata never grants Rewards capability.
set local request.jwt.claims to '{"sub":"18000000-0000-4000-8000-000000000004","role":"authenticated","user_metadata":{"role":"governance"}}';
select is((select count(*) from public.reward_items), 0::bigint, 'Forged metadata roles do not grant catalogue access');

-- These grants are independent, transaction-local database fixtures only.
reset role;
insert into public.role_grants (id, user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at) values
 ('19000000-0000-4000-8000-000000000001', '18000000-0000-4000-8000-000000000001', 'finance_lead', 'global', 'F18 fixture', '18000000-0000-4000-8000-000000000003', 'active', '18000000-0000-4000-8000-000000000002', now());
set local role authenticated;
set local request.jwt.claims to '{"sub":"18000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is((select count(*) from public.reward_items), 3::bigint, 'Valid global finance retains existing inventory-management reads');
select is((select count(*) from public.reward_offer_terms), 2::bigint, 'Valid global finance retains existing terms-management reads');
reset role;
update public.role_grants set status='revoked', revoked_by='18000000-0000-4000-8000-000000000002', revoked_at=now(), revoke_reason='Fixture revocation' where id='19000000-0000-4000-8000-000000000001';
set local role authenticated;
select is((select count(*) from public.reward_items), 0::bigint, 'Revocation takes effect without replacing the existing JWT');
reset role;
insert into public.role_grants (id, user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at) values
 ('19000000-0000-4000-8000-000000000002', '18000000-0000-4000-8000-000000000001', 'mentor', 'global', 'F18 unrelated staff fixture', '18000000-0000-4000-8000-000000000003', 'active', '18000000-0000-4000-8000-000000000002', now());
set local role authenticated;
select is((select count(*) from public.reward_items), 0::bigint, 'Dashboard-only mentor capability does not grant Rewards reads');
reset role;
insert into public.role_grants (id, user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at, valid_from, valid_until) values
 ('19000000-0000-4000-8000-000000000003', '18000000-0000-4000-8000-000000000001', 'finance_lead', 'global', 'F18 expired fixture', '18000000-0000-4000-8000-000000000003', 'active', '18000000-0000-4000-8000-000000000002', now() - interval '3 days', now() - interval '2 days', now() - interval '1 day');
set local role authenticated;
select is((select count(*) from public.reward_items), 0::bigint, 'Expired Rewards grants cannot read the catalogue');
reset role;
insert into public.role_grants (id, user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at, valid_from, valid_until) values
 ('19000000-0000-4000-8000-000000000004', '18000000-0000-4000-8000-000000000001', 'finance_lead', 'global', 'F18 future fixture', '18000000-0000-4000-8000-000000000003', 'active', '18000000-0000-4000-8000-000000000002', now(), now() + interval '1 day', now() + interval '2 days');
set local role authenticated;
select is((select count(*) from public.reward_items), 0::bigint, 'Future-dated Rewards grants do not grant early access');
reset role;
insert into public.role_grants (id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at) values
 ('19000000-0000-4000-8000-000000000005', '18000000-0000-4000-8000-000000000001', 'finance_lead', 'cohort', '18700000-0000-4000-8000-000000000001', 'F18 cohort fixture', '18000000-0000-4000-8000-000000000003', 'active', '18000000-0000-4000-8000-000000000002', now());
set local role authenticated;
select is((select count(*) from public.reward_items where status='published'), 2::bigint, 'Valid cohort Rewards staff can browse the published catalogue');
reset role;
update public.role_grants set status='revoked', revoked_by='18000000-0000-4000-8000-000000000002', revoked_at=now(), revoke_reason='Fixture cohort revocation' where id='19000000-0000-4000-8000-000000000005';
set local role authenticated;
select is((select count(*) from public.reward_items), 0::bigint, 'Revoked cohort grant cannot retain catalogue access');
reset role;
update public.cohort_memberships set status='paused' where id='18900000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims to '{"sub":"18000000-0000-4000-8000-000000000003","role":"authenticated"}';
select is((select count(*) from public.reward_items), 2::bigint, 'Paused members retain the parent route catalogue capability');
reset role;
update public.cohort_memberships set status='withdrawn' where id='18900000-0000-4000-8000-000000000001';
set local role authenticated;
select is((select count(*) from public.reward_items), 0::bigint, 'Withdrawn membership no longer authorizes catalogue reads');
select is((select count(*) from public.reward_variants), 0::bigint, 'Withdrawal also removes direct variant-price/stock reads');
select ok(not (select prosecdef from pg_proc where oid='private.can_read_reward_catalogue()'::regprocedure), 'Catalogue helper does not bypass RLS with SECURITY DEFINER');
select ok(not has_function_privilege('anon', 'private.can_read_reward_catalogue()', 'EXECUTE'), 'Anonymous role cannot execute the private capability helper');
select is((select count(*) from pg_policies where schemaname='public' and tablename in ('reward_items','reward_variants','reward_offer_terms') and permissive='RESTRICTIVE'), 3::bigint, 'All three catalogue tables require the capability in addition to permissive policies');
-- Platform admins already inherit published reads from the existing permissive
-- member policies; a restrictive policy grants nothing but does not remove these.
reset role;
insert into public.role_grants (id, user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at) values
 ('19000000-0000-4000-8000-000000000006', '18000000-0000-4000-8000-000000000004', 'platform_admin', 'global', 'F18 admin regression', '18000000-0000-4000-8000-000000000003', 'active', '18000000-0000-4000-8000-000000000002', now());
set local role authenticated;
set local request.jwt.claims to '{"sub":"18000000-0000-4000-8000-000000000004","role":"authenticated"}';
select is((select count(*) from public.reward_items), 2::bigint, 'Platform admin without membership sees published items');
select is((select count(*) from public.reward_variants), 3::bigint, 'Platform admin sees published variants under published parents only');
select is((select count(*) from public.reward_offer_terms), 1::bigint, 'Platform admin sees approved terms only');
reset role;
update public.role_grants set status='revoked', revoked_by='18000000-0000-4000-8000-000000000002', revoked_at=now(), revoke_reason='Admin revocation regression' where id='19000000-0000-4000-8000-000000000006';
set local role authenticated;
select is((select count(*) from public.reward_items), 0::bigint, 'Revoked platform admin loses catalogue reads');
-- F33 lookup is deliberately separate from catalogue reads and writes.
select throws_ok($$ select * from public.get_inventory_import_existing_keys('18700000-0000-4000-8000-000000000001', array['F18-S']) $$, '42501', null, 'Unprivileged account cannot probe inventory identifiers');
reset role;
insert into public.role_grants (id, user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at) values
 ('19000000-0000-4000-8000-000000000007', '18000000-0000-4000-8000-000000000001', 'curriculum_lead', 'cohort', '18700000-0000-4000-8000-000000000001', 'F33 preview regression', '18000000-0000-4000-8000-000000000003', 'active', '18000000-0000-4000-8000-000000000002', now());
set local role authenticated;
set local request.jwt.claims to '{"sub":"18000000-0000-4000-8000-000000000001","role":"authenticated"}';
select is((select count(*) from public.reward_variants), 0::bigint, 'Curriculum import permission does not expose catalogue prices or stock');
select results_eq($$ select existing_key from public.get_inventory_import_existing_keys('18700000-0000-4000-8000-000000000001', array['F18-S', 'F18-L', 'F18-NEW', 'F18-S']) order by existing_key $$, $$ values ('F18-L'::text), ('F18-S'::text) $$, 'Matching curriculum lead receives only requested existing keys including drafts');
select throws_ok($$ select * from public.get_inventory_import_existing_keys('18700000-0000-4000-8000-000000000002', array['F18-S']) $$, '42501', null, 'Curriculum lead cannot use another cohort scope');
select throws_ok($$ select * from public.get_inventory_import_existing_keys(null, array['F18-S']) $$, '42501', null, 'Null cohort never expands to global scope');
select throws_ok($$ select * from public.get_inventory_import_existing_keys('18700000-0000-4000-8000-000000000001', array_fill('F18-S'::text, array[1001])) $$, '22023', null, 'Identifier lookup is bounded to 1000 keys per call');
select throws_ok($$ select * from public.get_inventory_import_existing_keys('18700000-0000-4000-8000-000000000001', array[null::text]) $$, '22023', null, 'Null identifier is rejected');
select is((select count(*) from public.get_inventory_import_existing_keys('18700000-0000-4000-8000-000000000001', '{}'::text[])), 0::bigint, 'Empty lookup returns no inventory identifiers');
reset role;
update public.role_grants set status='revoked', revoked_by='18000000-0000-4000-8000-000000000002', revoked_at=now(), revoke_reason='F33 regression revocation' where id='19000000-0000-4000-8000-000000000007';
set local role authenticated;
select throws_ok($$ select * from public.get_inventory_import_existing_keys('18700000-0000-4000-8000-000000000001', array['F18-S']) $$, '42501', null, 'Revoked import permission immediately blocks identifier lookup');
select ok(not has_function_privilege('anon', 'public.get_inventory_import_existing_keys(uuid,text[])', 'EXECUTE'), 'Anonymous role cannot invoke identifier lookup');
select ok(not (select prosecdef from pg_proc where oid='public.get_inventory_import_existing_keys(uuid,text[])'::regprocedure), 'Exposed lookup wrapper is SECURITY INVOKER');
reset role;
select is((select received_qty from public.reward_variants where sku='F18-S'), 5, 'Preview lookup does not change stock');
select * from finish();
rollback;
