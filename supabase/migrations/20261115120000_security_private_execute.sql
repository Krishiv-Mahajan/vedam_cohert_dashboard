-- Security hardening: stop authenticated clients from executing private
-- SECURITY DEFINER mutators and non-RLS helpers directly.
--
-- Prior migrations granted EXECUTE on all private functions to authenticated so
-- RLS predicates and INVOKER triggers could run. That also exposed helpers such
-- as private.ensure_wallet and private.record_audit, which bypass RLS and had
-- no caller authorization of their own.
--
-- PostgREST does not expose the private schema today, but any SQL session as
-- authenticated (or a future schema exposure) could call those helpers. This
-- migration revokes broad execute rights and re-grants only what RLS policies
-- and INVOKER triggers require. Public command RPCs remain SECURITY DEFINER
-- owned by postgres and can still call the revoked helpers.

revoke execute on all functions in schema private from public, anon, authenticated;

grant execute on all functions in schema private to service_role;

do $$
declare
  r record;
  -- Predicates used by RLS policies, plus DEFINER helpers that INVOKER
  -- triggers call while running as the authenticated session user.
  allowed text[] := array[
    'assert_decision_resolved',
    'can_author_mission',
    'can_publish_content',
    'can_read_case_content',
    'can_route_case',
    'can_see_profile',
    'can_staff_award',
    'can_staff_claim',
    'can_staff_pod',
    'can_supervise_membership',
    'can_supervise_user',
    'decision_belongs_to_claim',
    'has_published_items',
    'has_reviewed_claim',
    'has_role',
    'holds_any_role',
    'is_active_alumnus',
    'is_appeal_panelist',
    'is_approved_request',
    'is_assigned_evaluator',
    'is_assigned_reviewer',
    'is_award_recipient',
    'is_case_assignee',
    'is_case_requester',
    'is_claim_author',
    'is_claim_party',
    'is_cohort_member',
    'is_item_published',
    'is_pod_member',
    'is_project_member',
    'is_pull_request_author',
    'latest_claim_decision',
    'member_can_see_mission',
    'owns_membership',
    'owns_wallet',
    'path_uuid',
    'portfolio_item_owner',
    'programme_day',
    'pull_request_is_merged',
    'validate_new_claim'
  ];
begin
  for r in
    select p.oid::regprocedure as sig
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'private'
      and (
        p.prorettype = 'trigger'::regtype
        or not p.prosecdef
        or p.proname = any (allowed)
      )
  loop
    execute format('grant execute on function %s to authenticated', r.sig);
  end loop;
end;
$$;

-- Anonymous portfolio and content-attachment policies need these helpers.
grant execute on function private.path_uuid(text) to anon;
grant execute on function private.is_item_published(uuid) to anon;
grant execute on function private.has_published_items(uuid) to anon;

comment on schema private is
  'Internal helpers for RLS and trusted command functions. Not exposed by the Data API. Authenticated clients may execute only RLS predicates and INVOKER trigger functions; mutating SECURITY DEFINER helpers are callable only by postgres/service_role and DEFINER RPCs.';
