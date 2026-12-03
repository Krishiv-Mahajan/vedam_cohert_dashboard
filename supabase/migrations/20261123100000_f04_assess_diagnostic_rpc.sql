-- Migration: 20261123100000_f04_assess_diagnostic_rpc.sql
-- F04: Onboarding Diagnostic Assessment & Readiness Pathway Assignment
-- Atomic SECURITY DEFINER RPC to assess a submitted diagnostic attempt,
-- assign the readiness pathway, and record comprehensive audit events.

create or replace function public.assess_diagnostic_attempt(
  p_attempt_id uuid,
  p_pathway public.readiness_pathway,
  p_feedback text,
  p_reattempt_plan text default null,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_attempt public.diagnostic_attempts;
  v_membership public.cohort_memberships;
  v_actor uuid;
  v_pathway_assignment_id uuid;
  v_feedback text;
  v_reattempt_plan text;
  v_reason text;
begin
  -- 1. Validate feedback input
  v_feedback := trim(coalesce(p_feedback, ''));
  if char_length(v_feedback) < 5 then
    raise exception 'Assessment feedback must be at least 5 characters';
  end if;
  if char_length(v_feedback) > 5000 then
    raise exception 'Assessment feedback cannot exceed 5000 characters';
  end if;

  v_reattempt_plan := nullif(trim(coalesce(p_reattempt_plan, '')), '');
  if v_reattempt_plan is not null and char_length(v_reattempt_plan) > 5000 then
    raise exception 'Reattempt plan cannot exceed 5000 characters';
  end if;

  -- 2. Lock and fetch diagnostic attempt row
  select * into v_attempt
  from public.diagnostic_attempts
  where id = p_attempt_id
  for update;

  if v_attempt.id is null then
    raise exception 'Diagnostic attempt % not found', p_attempt_id;
  end if;

  if v_attempt.status <> 'submitted' then
    raise exception 'Only submitted diagnostic attempts can be assessed. Current status: %', v_attempt.status;
  end if;

  -- 3. Lock membership row and verify existence & active status
  select * into v_membership
  from public.cohort_memberships
  where id = v_attempt.membership_id
  for share;

  if v_membership.id is null then
    raise exception 'Membership % not found', v_attempt.membership_id;
  end if;

  if v_membership.status not in ('active', 'paused') then
    raise exception 'Cannot assess diagnostic for membership with status %', v_membership.status;
  end if;

  -- 4. Verify supervisory role authorization (governance or curriculum_lead for this cohort/global)
  v_actor := private.require_role(
    array['governance', 'curriculum_lead']::public.app_role[],
    v_membership.cohort_id
  );

  -- 5. Anti-gaming / Separation of duties invariant: learner cannot assess their own diagnostic
  if v_actor = v_membership.user_id then
    raise exception 'Learners cannot assess their own diagnostic';
  end if;

  -- 6. Construct audit reason
  v_reason := coalesce(
    nullif(trim(p_reason), ''),
    'Diagnostic assessment attempt #' || v_attempt.attempt_number || ': ' || p_pathway::text
  );
  if char_length(v_reason) > 2000 then
    v_reason := substring(v_reason from 1 for 2000);
  end if;

  -- 7. Update diagnostic attempt to assessed state
  update public.diagnostic_attempts
  set status = 'assessed',
      recommended_pathway = p_pathway,
      feedback = v_feedback,
      reattempt_plan = v_reattempt_plan,
      assessed_by = v_actor,
      assessed_at = now(),
      updated_at = now()
  where id = p_attempt_id;

  -- 8. Atomically assign pathway via public.assign_pathway
  v_pathway_assignment_id := public.assign_pathway(
    v_attempt.membership_id,
    p_pathway,
    v_reason,
    p_attempt_id
  );

  -- 9. Record diagnostic assessment audit event
  perform private.record_audit(
    'learning.diagnostic.assessed',
    'diagnostic_attempts',
    p_attempt_id,
    v_membership.cohort_id,
    v_reason,
    null,
    jsonb_build_object(
      'pathway', p_pathway,
      'attempt_number', v_attempt.attempt_number,
      'pathway_assignment_id', v_pathway_assignment_id,
      'membership_id', v_attempt.membership_id
    )
  );

  -- 10. Return structured result
  return jsonb_build_object(
    'success', true,
    'attempt_id', p_attempt_id,
    'membership_id', v_attempt.membership_id,
    'cohort_id', v_membership.cohort_id,
    'pathway', p_pathway,
    'pathway_assignment_id', v_pathway_assignment_id,
    'assessed_by', v_actor,
    'assessed_at', now()
  );
end;
$$;

grant execute on function public.assess_diagnostic_attempt(uuid, public.readiness_pathway, text, text, text) to authenticated;

comment on function public.assess_diagnostic_attempt(uuid, public.readiness_pathway, text, text, text) is
  'F04: Atomically assesses a submitted diagnostic attempt, sets pathway recommendation, assigns the pathway via assign_pathway, and writes audit logs.';
