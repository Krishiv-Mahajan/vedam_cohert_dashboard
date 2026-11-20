-- ============================================================================
-- Migration: 20261120110000_f38_operational_approvals_workflow.sql
-- Description: Feature F38 Operational Approvals Workflow Completion
--   1. Implements public.submit_approval_request RPC with ratified operational
--      role routing, staff authorization, and audit logging.
--   2. Implements public.revise_approval_request RPC allowing requesters to
--      submit revisions when changes are requested, bumping request_version.
--   3. Updates public.decide_approval_request to emit in-app notifications
--      to the request owner upon decision resolution (Step 5 of Feature Book).
--   4. Preserves fail-closed defense-in-depth trigger against direct API writes.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. Operational Request Submission RPC
-- ---------------------------------------------------------------------------

create or replace function public.submit_approval_request(
  p_kind public.approval_kind,
  p_title text,
  p_summary text default null,
  p_cohort_id uuid default null,
  p_payload jsonb default '{}'::jsonb,
  p_subject_table text default null,
  p_subject_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_approver_role public.app_role;
  v_id uuid;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  -- Caller must be authorized staff (holds an active human staff role in foundation)
  if not private.holds_any_role(array[
    'platform_admin', 'governance', 'curriculum_lead', 'technical_lead',
    'track_lead', 'mentor', 'verification_lead', 'scorer', 'appeals_panel',
    'event_operations', 'finance_lead', 'rewards_custodian', 'community_publisher'
  ]::public.app_role[]) then
    raise exception 'Only authorized staff members can submit operational approval requests'
      using errcode = '42501';
  end if;

  -- Validate title
  if p_title is null or char_length(trim(p_title)) < 1 or char_length(trim(p_title)) > 200 then
    raise exception 'Title must be between 1 and 200 characters';
  end if;

  -- Validate summary if provided
  if p_summary is not null and char_length(p_summary) > 1000 then
    raise exception 'Summary cannot exceed 1000 characters';
  end if;

  -- Subject reference paired check constraint
  if (p_subject_table is null) <> (p_subject_id is null) then
    raise exception 'Subject table and subject ID must both be specified or both be null';
  end if;

  -- Validate cohort reference if provided
  if p_cohort_id is not null and not exists (select 1 from public.cohorts where id = p_cohort_id) then
    raise exception 'Cohort % does not exist', p_cohort_id;
  end if;

  -- Validate payload structure
  if p_payload is null or jsonb_typeof(p_payload) <> 'object' then
    raise exception 'Payload must be a valid JSON object';
  end if;

  -- Ratified operational routing mapping per Feature Book boundaries:
  -- - Budgets, quotes, and commitments must route to finance authority (finance_lead)
  -- - Stock exceptions route to inventory custodian (rewards_custodian)
  -- - Policy and emergency exceptions route to council governance (governance)
  case p_kind
    when 'budget', 'quote', 'commitment' then
      v_approver_role := 'finance_lead';
    when 'stock_exception' then
      v_approver_role := 'rewards_custodian';
    when 'policy_exception', 'emergency_exception' then
      v_approver_role := 'governance';
    else
      raise exception 'Unsupported approval kind: %', p_kind;
  end case;

  -- Insert approval request
  insert into public.approval_requests (
    kind,
    title,
    summary,
    cohort_id,
    approver_role,
    payload,
    subject_table,
    subject_id,
    requested_by,
    status,
    request_version
  ) values (
    p_kind,
    trim(p_title),
    nullif(trim(p_summary), ''),
    p_cohort_id,
    v_approver_role,
    p_payload,
    p_subject_table,
    p_subject_id,
    v_actor,
    'submitted',
    1
  )
  returning id into v_id;

  -- Record append-only audit event
  perform private.record_audit(
    'approval.submitted',
    'approval_requests',
    v_id,
    p_cohort_id,
    p_summary,
    null,
    jsonb_build_object(
      'kind', p_kind,
      'title', p_title,
      'approver_role', v_approver_role,
      'request_version', 1
    )
  );

  return v_id;
end;
$$;

revoke execute on function public.submit_approval_request(public.approval_kind, text, text, uuid, jsonb, text, uuid) from public;
grant execute on function public.submit_approval_request(public.approval_kind, text, text, uuid, jsonb, text, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Operational Request Revision RPC
-- ---------------------------------------------------------------------------

create or replace function public.revise_approval_request(
  p_request_id uuid,
  p_title text,
  p_summary text default null,
  p_payload jsonb default null,
  p_reason text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.approval_requests;
  v_actor uuid := (select auth.uid());
  v_new_version integer;
begin
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select * into v_request
  from public.approval_requests
  where id = p_request_id
  for update;

  if v_request.id is null then
    raise exception 'Approval request % not found', p_request_id;
  end if;

  if v_request.status <> 'changes_requested' then
    raise exception 'Only approval requests with changes requested can be revised (current status: %)', v_request.status;
  end if;

  -- Only requester or governance/platform_admin can submit revisions
  if v_request.requested_by <> v_actor and not private.holds_any_role(array['governance', 'platform_admin']::public.app_role[]) then
    raise exception 'Only the requester can submit a revision for this approval request'
      using errcode = '42501';
  end if;

  if p_title is null or char_length(trim(p_title)) < 1 or char_length(trim(p_title)) > 200 then
    raise exception 'Title must be between 1 and 200 characters';
  end if;

  if p_summary is not null and char_length(p_summary) > 1000 then
    raise exception 'Summary cannot exceed 1000 characters';
  end if;

  v_new_version := v_request.request_version + 1;

  update public.approval_requests
  set title = trim(p_title),
      summary = coalesce(nullif(trim(p_summary), ''), v_request.summary),
      payload = coalesce(p_payload, v_request.payload),
      status = 'submitted',
      request_version = v_new_version
  where id = p_request_id;

  -- Record append-only audit event for revision
  perform private.record_audit(
    'approval.revised',
    'approval_requests',
    p_request_id,
    v_request.cohort_id,
    p_reason,
    null,
    jsonb_build_object(
      'previous_version', v_request.request_version,
      'new_version', v_new_version,
      'title', p_title
    )
  );

  return p_request_id;
end;
$$;

revoke execute on function public.revise_approval_request(uuid, text, text, jsonb, text) from public;
grant execute on function public.revise_approval_request(uuid, text, text, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Update public.decide_approval_request with In-App Notification Emission
-- ---------------------------------------------------------------------------

create or replace function public.decide_approval_request(
  p_request_id uuid,
  p_request_version integer,
  p_decision public.approval_decision_value,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.approval_requests;
  v_actor uuid;
  v_id uuid;
  v_notif_id uuid;
  v_recip_id uuid;
  v_event_key text;
begin
  select * into v_request from public.approval_requests where id = p_request_id for update;

  if v_request.id is null or v_request.status <> 'submitted' then
    raise exception 'Approval request % is not awaiting a decision', p_request_id;
  end if;

  v_actor := private.require_role(array[v_request.approver_role], v_request.cohort_id);

  if v_actor = v_request.requested_by then
    raise exception 'Separation of duties: requesters must recuse from their own approval' using errcode = '42501';
  end if;

  if p_request_version <> v_request.request_version then
    raise exception 'Stale request: version % was reviewed but the current version is %',
      p_request_version, v_request.request_version;
  end if;

  if p_reason is null or char_length(trim(p_reason)) = 0 then
    raise exception 'Decision reason is mandatory';
  end if;

  insert into public.approval_decisions (request_id, request_version, decision, reason, decided_by)
  values (p_request_id, p_request_version, p_decision, p_reason, v_actor)
  returning id into v_id;

  update public.approval_requests set status = p_decision::text::public.approval_status where id = p_request_id;

  perform private.record_audit(
    'approval.' || p_decision::text, 'approval_requests', p_request_id, v_request.cohort_id, p_reason,
    null, jsonb_build_object('kind', v_request.kind, 'request_version', p_request_version)
  );

  -- Step 5 of Feature Book: Notify the request owner
  begin
    v_event_key := 'approval.decision.' || p_request_id::text || '.' || p_request_version::text || '.' || p_decision::text;
    insert into public.notifications (
      event_key, category, title, neutral_preview, body, sensitivity, deep_link,
      is_required, entity_table, entity_id, cohort_id
    ) values (
      v_event_key,
      'operations.approval',
      'Approval Request ' || initcap(replace(p_decision::text, '_', ' ')),
      'Your approval request "' || v_request.title || '" was ' || replace(p_decision::text, '_', ' ') || '.',
      'Decision rationale: ' || p_reason,
      'normal',
      '/approvals/' || p_request_id::text,
      false,
      'approval_requests',
      p_request_id,
      v_request.cohort_id
    ) on conflict (event_key) do nothing
    returning id into v_notif_id;

    if v_notif_id is not null then
      insert into public.notification_recipients (notification_id, user_id)
      values (v_notif_id, v_request.requested_by)
      on conflict (notification_id, user_id) do nothing
      returning id into v_recip_id;

      if v_recip_id is not null then
        insert into public.notification_deliveries (recipient_id, channel, status)
        values (v_recip_id, 'in_app', 'pending');
      end if;
    end if;
  exception
    when others then
      -- Notification dispatch failure must never break or roll back the primary state transition
      null;
  end;

  return v_id;
end;
$$;

revoke execute on function public.decide_approval_request(uuid, integer, public.approval_decision_value, text) from public;
grant execute on function public.decide_approval_request(uuid, integer, public.approval_decision_value, text) to authenticated;
