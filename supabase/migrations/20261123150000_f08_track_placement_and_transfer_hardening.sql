-- F08: Track Placement & Transfer Workflow Hardening
-- Hardens public.place_in_track with separation-of-duties self-placement guard,
-- explicit reason validation, atomic capacity verification under row lock,
-- Day 49 transfer cutoff enforcement with governance override,
-- and downstream pod-formation unassignment integration on track transfer.

create or replace function public.place_in_track(
  p_membership_id uuid,
  p_cohort_track_id uuid,
  p_reason text,
  p_readiness_summary text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_membership public.cohort_memberships;
  v_cohort_track public.cohort_tracks;
  v_current public.track_placements;
  v_actor uuid;
  v_active_count integer;
  v_day integer;
  v_id uuid;
begin
  -- 1. Validate decision reason input
  if p_reason is null or char_length(trim(p_reason)) = 0 or char_length(p_reason) > 2000 then
    raise exception 'A valid placement decision reason between 1 and 2000 characters is required';
  end if;

  -- 2. Acquire row locks to prevent race conditions during concurrent placements
  select * into v_membership from public.cohort_memberships where id = p_membership_id for update;
  select * into v_cohort_track from public.cohort_tracks where id = p_cohort_track_id for update;

  if v_membership.id is null or v_cohort_track.id is null then
    raise exception 'Membership or cohort track not found';
  end if;

  -- 3. Cohort boundary isolation
  if v_membership.cohort_id <> v_cohort_track.cohort_id then
    raise exception 'The track offering belongs to a different cohort';
  end if;

  -- 4. Status invariant: only active members can be placed
  if v_membership.status <> 'active' then
    raise exception 'Only active members can be placed';
  end if;

  -- 5. Role and staff scope authorization
  v_actor := private.require_role(
    array['platform_admin', 'governance', 'curriculum_lead', 'track_lead']::public.app_role[],
    v_cohort_track.cohort_id, v_cohort_track.track_id, v_cohort_track.id
  );

  -- 6. Separation of duties: staff cannot place themselves
  if v_membership.user_id = v_actor then
    raise exception 'Separation of duties: staff members cannot place themselves into a track'
      using errcode = '42501';
  end if;

  -- 7. Track offering status validation
  if v_cohort_track.status <> 'open' then
    raise exception 'Track offering is %; choose an alternative or bridge plan', v_cohort_track.status;
  end if;

  -- 8. Check existing placement for duplicate placement attempts
  v_current := private.active_placement(p_membership_id);

  if v_current.id is not null and v_current.cohort_track_id = p_cohort_track_id then
    raise exception 'Member is already placed in this track';
  end if;

  -- 9. Atomic capacity check under row lock
  select count(*) into v_active_count
  from public.track_placements
  where cohort_track_id = p_cohort_track_id and status = 'active';

  if v_cohort_track.capacity is not null and v_active_count >= v_cohort_track.capacity then
    raise exception 'Track offering is full; choose an alternative or bridge plan';
  end if;

  -- 10. Transfer workflow: enforce Day 49 cutoff and end previous placement & pod membership
  if v_current.id is not null then
    v_day := private.programme_day(v_membership.cohort_id);
    if v_day is not null and v_day > 49
       and not private.has_role(array['governance', 'platform_admin']::public.app_role[], v_membership.cohort_id) then
      raise exception 'The supported transfer window closed on day 49; governance approval is required';
    end if;

    -- End previous track placement
    update public.track_placements
    set status = 'ended', ended_at = now(), end_reason = trim(p_reason)
    where id = v_current.id;

    -- Downstream pod-formation integration: end active pod membership upon transfer
    update public.pod_memberships
    set status = 'ended',
        ended_at = now(),
        end_reason = 'Transferred to new track: ' || trim(p_reason)
    where membership_id = p_membership_id and status = 'active';
  end if;

  -- 11. Record new placement
  insert into public.track_placements (
    membership_id, cohort_id, cohort_track_id, readiness_summary, decision_reason,
    decided_by, previous_placement_id
  )
  values (
    p_membership_id, v_membership.cohort_id, p_cohort_track_id, p_readiness_summary, trim(p_reason),
    v_actor, v_current.id
  )
  returning id into v_id;

  -- 12. Audit trail
  perform private.record_audit(
    case when v_current.id is null then 'placement.track.assigned' else 'placement.track.transferred' end,
    'track_placements', v_id, v_membership.cohort_id, trim(p_reason)
  );

  return v_id;
end;
$$;

revoke all on function public.place_in_track(uuid, uuid, text, text) from public;
grant execute on function public.place_in_track(uuid, uuid, text, text) to authenticated;
