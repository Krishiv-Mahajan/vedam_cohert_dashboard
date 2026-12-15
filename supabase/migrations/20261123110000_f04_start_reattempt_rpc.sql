-- Migration: 20261123110000_f04_start_reattempt_rpc.sql
-- F04 Slice 3: Student Diagnostic Reattempt Initialization
-- Atomic, idempotent SECURITY DEFINER RPC allowing an active student to start a new
-- diagnostic attempt draft after their previous attempt has been assessed.

create or replace function public.start_diagnostic_reattempt(
  p_membership_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership record;
  v_latest_attempt public.diagnostic_attempts;
  v_new_attempt public.diagnostic_attempts;
  v_actor uuid;
  v_next_number integer;
begin
  -- 1. Authenticate caller
  v_actor := auth.uid();
  if v_actor is null then
    raise exception 'Authentication required';
  end if;

  -- 2. Lock membership row and verify ownership and active status
  select m.id, m.status, m.user_id, m.cohort_id
  into v_membership
  from public.cohort_memberships m
  where m.id = p_membership_id
  for update;

  if v_membership.id is null then
    raise exception 'Membership % not found', p_membership_id;
  end if;

  if v_membership.user_id <> v_actor then
    raise exception 'Learners can only start reattempts for their own membership';
  end if;

  if v_membership.status not in ('active', 'paused') then
    raise exception 'Only active or paused members can start diagnostic reattempts. Current status: %', v_membership.status;
  end if;

  -- 3. Lock and check latest attempt for this membership
  select * into v_latest_attempt
  from public.diagnostic_attempts
  where membership_id = p_membership_id
  order by attempt_number desc
  limit 1
  for update;

  -- 4. Invariant checks
  if v_latest_attempt.id is not null then
    -- Idempotency check: if a draft already exists, return it without creating another
    if v_latest_attempt.status = 'draft' then
      return jsonb_build_object(
        'success', true,
        'attempt_id', v_latest_attempt.id,
        'attempt_number', v_latest_attempt.attempt_number,
        'status', v_latest_attempt.status,
        'is_new', false
      );
    end if;

    -- If currently submitted and waiting for assessment, cannot start reattempt
    if v_latest_attempt.status = 'submitted' then
      raise exception 'Cannot start a reattempt while previous attempt is under review';
    end if;

    -- If not assessed, forbid
    if v_latest_attempt.status <> 'assessed' then
      raise exception 'Cannot start a reattempt from status: %', v_latest_attempt.status;
    end if;
  end if;

  -- 5. Calculate next attempt number
  v_next_number := coalesce(v_latest_attempt.attempt_number, 0) + 1;

  -- 6. Insert new draft attempt
  insert into public.diagnostic_attempts (
    membership_id,
    attempt_number,
    status
  ) values (
    p_membership_id,
    v_next_number,
    'draft'
  )
  returning * into v_new_attempt;

  -- 7. Record audit event
  perform private.record_audit(
    'learning.diagnostic.reattempt_started',
    'diagnostic_attempts',
    v_new_attempt.id,
    v_membership.cohort_id,
    'Diagnostic reattempt #' || v_next_number || ' started by learner',
    null,
    jsonb_build_object(
      'membership_id', p_membership_id,
      'attempt_number', v_next_number,
      'previous_attempt_id', v_latest_attempt.id
    )
  );

  return jsonb_build_object(
    'success', true,
    'attempt_id', v_new_attempt.id,
    'attempt_number', v_new_attempt.attempt_number,
    'status', v_new_attempt.status,
    'is_new', true
  );
end;
$$;

grant execute on function public.start_diagnostic_reattempt(uuid) to authenticated;

comment on function public.start_diagnostic_reattempt(uuid) is
  'F04: Idempotently and atomically starts a new diagnostic reattempt draft for an eligible student after assessment.';
