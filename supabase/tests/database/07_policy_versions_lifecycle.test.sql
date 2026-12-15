-- ============================================================================
-- Test Suite 07: Policy Versions Lifecycle & Hardening (F32)
-- ============================================================================
-- Tests policy version lifecycle, separation of duties, non-retroactivity,
-- decision validation, policy-to-decision association fail-closed rules,
-- unresolved config blocking, resolution notes, comment recording,
-- immutability, supersession, and audit events.
-- ============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgtap WITH SCHEMA extensions;

SELECT plan(30);

-- ----------------------------------------------------------------------------
-- Setup test identities & policies
-- ----------------------------------------------------------------------------
INSERT INTO auth.users (id, email)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'gov_drafter@vedam.test'),
    ('22222222-2222-2222-2222-222222222222', 'gov_approver@vedam.test'),
    ('33333333-3333-3333-3333-333333333333', 'platform_admin@vedam.test'),
    ('44444444-4444-4444-4444-444444444444', 'mentor@vedam.test');

-- Drafter has governance role
INSERT INTO public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at, valid_from)
VALUES ('11111111-1111-1111-1111-111111111111', 'governance', 'global', null, 'bootstrap drafter', '33333333-3333-3333-3333-333333333333', 'active', '22222222-2222-2222-2222-222222222222', now(), now());

-- Approver has governance role
INSERT INTO public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at, valid_from)
VALUES ('22222222-2222-2222-2222-222222222222', 'governance', 'global', null, 'bootstrap approver', '33333333-3333-3333-3333-333333333333', 'active', '11111111-1111-1111-1111-111111111111', now(), now());

-- Platform admin has platform_admin role
INSERT INTO public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at, valid_from)
VALUES ('33333333-3333-3333-3333-333333333333', 'platform_admin', 'global', null, 'bootstrap admin', '11111111-1111-1111-1111-111111111111', 'active', '22222222-2222-2222-2222-222222222222', now(), now());

-- Mentor has mentor role
INSERT INTO public.role_grants (user_id, role, scope_type, scope_id, reason, requested_by, status, decided_by, decided_at, valid_from)
VALUES ('44444444-4444-4444-4444-444444444444', 'mentor', 'global', null, 'bootstrap mentor', '11111111-1111-1111-1111-111111111111', 'active', '22222222-2222-2222-2222-222222222222', now(), now());

-- Create test policies
UPDATE public.policies SET key = key || '_fixture_' || substr(id::text, 1, 8) WHERE key IN ('consent', 'contribution_awards');

INSERT INTO public.policies (id, key, title, created_by)
VALUES
    ('71000000-0000-0000-0000-000000000001', 'consent', 'Consent Policy', '11111111-1111-1111-1111-111111111111'),
    ('71000000-0000-0000-0000-000000000002', 'contribution_awards', 'Contribution Awards Policy', '11111111-1111-1111-1111-111111111111');

-- ============================================================================
-- SECTION 1: Authorization Controls (Tests 1 - 3)
-- ============================================================================

-- Test 1: Anonymous cannot call approve_policy_version
SET LOCAL ROLE anon;
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('00000000-0000-0000-0000-000000000000'::uuid, now(), ARRAY['D07']::text[], 'notes') $$,
    '42501',
    NULL,
    'Test 1: Anonymous user cannot execute approve_policy_version'
);

-- Test 2: Non-governance user (mentor) cannot call approve_policy_version
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "44444444-4444-4444-4444-444444444444", "role": "authenticated"}';
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('00000000-0000-0000-0000-000000000000'::uuid, now(), ARRAY['D07']::text[], 'notes') $$,
    '42501',
    NULL,
    'Test 2: Non-governance user (mentor) cannot approve policy versions'
);

-- Test 3: platform_admin cannot call approve_policy_version (governance only)
SET LOCAL request.jwt.claims TO '{"sub": "33333333-3333-3333-3333-333333333333", "role": "authenticated"}';
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('00000000-0000-0000-0000-000000000000'::uuid, now(), ARRAY['D07']::text[], 'notes') $$,
    '42501',
    NULL,
    'Test 3: Platform admin without governance role cannot approve policy versions'
);

-- ============================================================================
-- SECTION 2: Policy Version Drafting & Lifecycle (Tests 4 - 6)
-- ============================================================================

-- Act as Gov Drafter
SET LOCAL request.jwt.claims TO '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

-- Test 4: Drafter can create draft policy version for consent
INSERT INTO public.policy_versions (
    id,
    policy_id,
    version_number,
    status,
    config,
    unresolved_keys,
    public_summary,
    drafted_by
) VALUES (
    '72000000-0000-0000-0000-000000000001',
    '71000000-0000-0000-0000-000000000001',
    1,
    'draft',
    '{"consent_model": "explicit", "retention_days": 365}'::jsonb,
    '{}'::text[],
    'Initial consent draft',
    '11111111-1111-1111-1111-111111111111'
);

SELECT is(
    (SELECT status FROM public.policy_versions WHERE id = '72000000-0000-0000-0000-000000000001'),
    'draft',
    'Test 4: Governance drafter can insert draft policy version'
);

-- Test 5: Drafter can update draft policy version while in draft
UPDATE public.policy_versions
SET public_summary = 'Updated consent draft summary'
WHERE id = '72000000-0000-0000-0000-000000000001';

SELECT is(
    (SELECT public_summary FROM public.policy_versions WHERE id = '72000000-0000-0000-0000-000000000001'),
    'Updated consent draft summary',
    'Test 5: Drafter can update policy version in draft status'
);

-- Test 6: Drafter can transition status from draft to in_review
UPDATE public.policy_versions
SET status = 'in_review'
WHERE id = '72000000-0000-0000-0000-000000000001';

SELECT is(
    (SELECT status FROM public.policy_versions WHERE id = '72000000-0000-0000-0000-000000000001'),
    'in_review',
    'Test 6: Policy version successfully transitioned to in_review'
);

-- ============================================================================
-- SECTION 3: Separation of Duties (Test 7)
-- ============================================================================

-- Test 7: Drafter cannot approve their own policy version
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000001'::uuid, now(), ARRAY['D07']::text[], 'Self approval attempt') $$,
    '42501',
    NULL,
    'Test 7: Drafter cannot approve their own policy version (separation of duties)'
);

-- ============================================================================
-- SECTION 4: Non-Retroactivity Protection (Test 8)
-- ============================================================================

-- Switch to Approver
SET LOCAL request.jwt.claims TO '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

-- Test 8: Backdated effective_from (> 5 mins in past) is rejected
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000001'::uuid, now() - interval '1 hour', ARRAY['D07']::text[], 'Backdated') $$,
    'P0001',
    NULL,
    'Test 8: Backdated effective_from (> 5 minutes ago) is rejected'
);

-- ============================================================================
-- SECTION 5: Decision Code Validation (Tests 9 - 11)
-- ============================================================================

-- Test 9: Malformed decision code format is rejected
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000001'::uuid, now(), ARRAY['INVALID']::text[], 'Bad format') $$,
    '22023',
    NULL,
    'Test 9: Malformed decision code format is rejected'
);

-- Test 10: Unknown / non-existent decision code is rejected
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000001'::uuid, now(), ARRAY['D99']::text[], 'Unknown code') $$,
    '22023',
    NULL,
    'Test 10: Non-existent decision code is rejected'
);

-- Test 11: Duplicate decision codes in array are rejected
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000001'::uuid, now(), ARRAY['D07', 'D07']::text[], 'Duplicate codes') $$,
    '22023',
    NULL,
    'Test 11: Duplicate decision codes in resolves_decisions are rejected'
);

-- ============================================================================
-- SECTION 6: Policy-to-Decision Association Fail-Closed (Tests 12 - 13)
-- ============================================================================

-- Test 12: Resolving D01 (contribution award) with consent policy is rejected
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000001'::uuid, now(), ARRAY['D01']::text[], 'Mismatched policy') $$,
    '42501',
    NULL,
    'Test 12: Cannot resolve D01 with consent policy (association check)'
);

-- Test 13: Unassociated decision (e.g. D03 pod size) cannot be resolved by approve_policy_version
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000001'::uuid, now(), ARRAY['D03']::text[], 'Unassociated decision') $$,
    '42501',
    NULL,
    'Test 13: Unassociated decision D03 cannot be resolved via policy approval'
);

-- ============================================================================
-- SECTION 7: Unresolved Configuration Blocking (Tests 14 - 15)
-- ============================================================================

-- Switch back to Drafter to create a draft contribution_awards policy with unresolved key
SET LOCAL request.jwt.claims TO '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

INSERT INTO public.policy_versions (
    id,
    policy_id,
    version_number,
    status,
    config,
    unresolved_keys,
    public_summary,
    drafted_by
) VALUES (
    '72000000-0000-0000-0000-000000000003',
    '71000000-0000-0000-0000-000000000002',
    1,
    'in_review',
    '{"tiers": {"B2": {"xp": 100}}}'::jsonb,
    ARRAY['tiers.B1.xp']::text[],
    'Draft with unresolved B1 xp',
    '11111111-1111-1111-1111-111111111111'
);

-- Switch to Approver
SET LOCAL request.jwt.claims TO '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

-- Test 14: Approving contribution_awards resolving D01 is blocked when tiers.B1.xp is in unresolved_keys
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000003'::uuid, now(), ARRAY['D01']::text[], 'Attempt unresolved D01') $$,
    '22023',
    NULL,
    'Test 14: Unresolved key tiers.B1.xp blocks resolution of D01'
);

-- Test 15: Approving contribution_awards resolving D01 is blocked when tiers.B1.xp is missing from config
UPDATE public.policy_versions
SET unresolved_keys = '{}'::text[]
WHERE id = '72000000-0000-0000-0000-000000000003';

SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000003'::uuid, now(), ARRAY['D01']::text[], 'Attempt missing config D01') $$,
    '22023',
    NULL,
    'Test 15: Missing config key tiers.B1.xp blocks resolution of D01'
);

-- ============================================================================
-- SECTION 8: Resolution Notes Validation (Tests 16 - 17)
-- ============================================================================

-- Test 16: Providing resolution notes when no decisions are being resolved is rejected
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000001'::uuid, now(), '{}'::text[], 'Notes with no decisions') $$,
    '22023',
    NULL,
    'Test 16: Resolution notes provided without resolving any decision is rejected'
);

-- Test 17: Resolution notes exceeding 2000 characters are rejected
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000001'::uuid, now(), ARRAY['D07']::text[], repeat('A', 2001)) $$,
    '22023',
    NULL,
    'Test 17: Resolution notes exceeding 2000 characters are rejected'
);

-- ============================================================================
-- SECTION 9: Successful Approval & Decision Resolution (Tests 18 - 21)
-- ============================================================================

-- Test 18: Approving consent v1 resolving D07 succeeds
SELECT lives_ok(
    $$ SELECT public.approve_policy_version(
        '72000000-0000-0000-0000-000000000001'::uuid,
        now(),
        ARRAY['D07']::text[],
        'Resolved D07 with standard consent retention parameters.'
    ) $$,
    'Test 18: Governance approver successfully approves policy version and resolves D07'
);

-- Test 19: Policy version is now approved with approved_by and approved_at set
SELECT is(
    (SELECT status FROM public.policy_versions WHERE id = '72000000-0000-0000-0000-000000000001'),
    'approved',
    'Test 19: Policy version status is approved'
);

-- Test 20: Decision D07 is resolved with resolution notes and resolved_by set
SELECT is(
    (SELECT status FROM public.policy_decisions WHERE code = 'D07'),
    'resolved',
    'Test 20: Decision D07 status is resolved'
);

-- Test 21: Approval comment was automatically recorded in policy_version_comments
SELECT is(
    (SELECT count(*)::integer FROM public.policy_version_comments
     WHERE policy_version_id = '72000000-0000-0000-0000-000000000001'
       AND body = 'Approval: Resolved D07 with standard consent retention parameters.'),
    1,
    'Test 21: Approval comment recorded in policy_version_comments'
);

-- ============================================================================
-- SECTION 10: Protection of Already-Resolved Decisions (Test 22)
-- ============================================================================

-- Switch back to Drafter to create consent v2
SET LOCAL request.jwt.claims TO '{"sub": "11111111-1111-1111-1111-111111111111", "role": "authenticated"}';

INSERT INTO public.policy_versions (
    id,
    policy_id,
    version_number,
    status,
    config,
    unresolved_keys,
    public_summary,
    drafted_by
) VALUES (
    '72000000-0000-0000-0000-000000000002',
    '71000000-0000-0000-0000-000000000001',
    2,
    'in_review',
    '{"consent_model": "explicit", "retention_days": 180}'::jsonb,
    '{}'::text[],
    'Shortened retention days',
    '11111111-1111-1111-1111-111111111111'
);

-- Switch to Approver
SET LOCAL request.jwt.claims TO '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

-- Test 22: Attempting to resolve D07 again is rejected
SELECT throws_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000002'::uuid, now(), ARRAY['D07']::text[], 'Re-resolving D07') $$,
    '22023',
    NULL,
    'Test 22: Already-resolved decision D07 cannot be resolved again'
);

-- ============================================================================
-- SECTION 11: Policy Version Immutability (Tests 23 - 25)
-- ============================================================================

-- Test 23: Direct update on approved version affects 0 rows under RLS
DO $$
DECLARE
    v_rows integer;
BEGIN
    UPDATE public.policy_versions
    SET public_summary = 'Tampered Title'
    WHERE id = '72000000-0000-0000-0000-000000000001';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows != 0 THEN
        RAISE EXCEPTION 'RLS allowed direct update of approved version';
    END IF;
END $$;
SELECT pass('Test 23: Direct update of approved policy version is filtered to 0 rows by RLS');

-- Test 24: Direct update on approved version throws exception if trigger is reached
RESET ROLE;
SELECT throws_ok(
    $$ UPDATE public.policy_versions SET public_summary = 'Tampered' WHERE id = '72000000-0000-0000-0000-000000000001' $$,
    'P0001',
    NULL,
    'Test 24: Trigger blocks direct update on approved policy version'
);

-- Test 25: Deletion of policy version is forbidden by trigger
SELECT throws_ok(
    $$ DELETE FROM public.policy_versions WHERE id = '72000000-0000-0000-0000-000000000001' $$,
    'P0001',
    NULL,
    'Test 25: Trigger blocks delete on policy_versions'
);

-- ============================================================================
-- SECTION 12: Supersession of Previous Active Version (Tests 26 - 27)
-- ============================================================================

-- Act as Approver to approve consent v2 without resolving any decisions
-- Note: effective_from is set to future so v1.effective_to (set to v2.effective_from) > v1.effective_from
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "22222222-2222-2222-2222-222222222222", "role": "authenticated"}';

SELECT lives_ok(
    $$ SELECT public.approve_policy_version('72000000-0000-0000-0000-000000000002'::uuid, now() + interval '1 day', '{}'::text[], null) $$,
    'Test 26: Consent v2 approved successfully without decision resolution'
);

-- Test 27: Consent v1 is now superseded and Consent v2 is approved
SELECT is(
    (SELECT status FROM public.policy_versions WHERE id = '72000000-0000-0000-0000-000000000001'),
    'superseded',
    'Test 27: Previous active version v1 was transitioned to superseded'
);

-- ============================================================================
-- SECTION 13: Append-Only Policy Comments (Tests 28 - 29)
-- ============================================================================

-- Test 28: Direct update on policy_version_comments affects 0 rows under RLS
DO $$
DECLARE
    v_rows integer;
BEGIN
    UPDATE public.policy_version_comments
    SET body = 'Tampered Comment'
    WHERE policy_version_id = '72000000-0000-0000-0000-000000000001';
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    IF v_rows != 0 THEN
        RAISE EXCEPTION 'RLS allowed update on comments';
    END IF;
END $$;
SELECT pass('Test 28: Direct update on policy_version_comments affects 0 rows under RLS');

-- Test 29: Trigger prevents update/delete on comments even when bypassing RLS
RESET ROLE;
SELECT throws_ok(
    $$ UPDATE public.policy_version_comments SET body = 'Tampered' WHERE policy_version_id = '72000000-0000-0000-0000-000000000001' $$,
    'P0001',
    NULL,
    'Test 29: Trigger blocks update on policy_version_comments'
);

-- ============================================================================
-- SECTION 14: Audit Trail Integrity (Test 30)
-- ============================================================================

-- Test 30: policy.version.approved audit events were recorded for both approvals
SELECT is(
    (SELECT count(*)::integer FROM public.audit_events
     WHERE action = 'policy.version.approved'
       AND entity_id IN ('72000000-0000-0000-0000-000000000001'::uuid, '72000000-0000-0000-0000-000000000002'::uuid)),
    2,
    'Test 30: Two policy.version.approved audit events recorded in audit_events ledger'
);

SELECT * FROM finish();
ROLLBACK;
