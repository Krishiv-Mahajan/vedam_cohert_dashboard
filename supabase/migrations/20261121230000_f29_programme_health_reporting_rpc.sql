-- Migration: 20261121230000_f29_programme_health_reporting_rpc.sql
-- Feature: F29 Programme Health Reporting
-- Purpose: Hardened, secure database aggregation RPC that calculates strictly scoped
--          reporting aggregates (mentor load, contribution queue backlog, active track
--          placements, and programme day) with database-level privacy suppression and
--          strict track-level data isolation.

create or replace function public.get_programme_health_reporting_data(
  p_cohort_id uuid,
  p_track_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_caller_id uuid;
  v_is_authorized boolean := false;
  v_programme_day integer;
  v_scoped_population integer := 0;
  v_has_small_complementary_track boolean := false;
  v_is_differencing_risk boolean := false;
  v_is_privacy_suppressed boolean := false;
  v_track_placements jsonb;
  v_contribution_queue jsonb;
  v_mentor_load jsonb;
  v_active_mentors_count integer := 0;
  v_total_active_pods integer := 0;
  v_unassigned_learners_count integer := 0;
  v_mentor_workloads jsonb := '[]'::jsonb;
begin
  -- 1. Authentication check (fail closed immediately)
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Unauthorized: Authentication required to query programme health reporting data.';
  end if;

  -- 2. Scoped authorization verification
  -- Global Platform Admin or Governance
  if private.user_has_role(v_caller_id, array['platform_admin', 'governance']::public.app_role[]) then
    v_is_authorized := true;
  -- Cohort Scoped Governance or Curriculum Lead
  elsif private.user_has_role(v_caller_id, array['governance', 'curriculum_lead']::public.app_role[], p_cohort_id) then
    v_is_authorized := true;
  -- Track Lead: Strictly restricted to their explicitly supplied, designated track
  -- Track Leads are NEVER authorized for cohort-wide reporting (p_track_id is null)
  elsif p_track_id is not null then
    select exists (
      select 1
      from public.role_grants g
      where g.user_id = v_caller_id
        and g.role = 'track_lead'
        and g.status = 'active'
        and g.valid_from <= now()
        and (g.valid_until is null or g.valid_until > now())
        and (
          (g.scope_type = 'track' and g.scope_id = p_track_id)
          or (g.scope_type = 'cohort_track' and exists (
            select 1 from public.cohort_tracks ct
            where ct.id = g.scope_id
              and ct.cohort_id = p_cohort_id
              and ct.track_id = p_track_id
          ))
          or g.scope_type = 'global'
        )
    ) into v_is_authorized;
  end if;

  if not v_is_authorized then
    raise exception 'Unauthorized: Caller does not hold programme reporting authority for cohort % (track: %)', p_cohort_id, coalesce(p_track_id::text, 'cohort-wide');
  end if;

  -- 3. Calculate Scoped Population & Database-level Small Group Privacy Threshold
  select count(*) into v_scoped_population
  from public.cohort_memberships cm
  where cm.cohort_id = p_cohort_id
    and cm.status = 'active'
    and (
      p_track_id is null
      or exists (
        select 1 from public.track_placements tp
        join public.cohort_tracks ct on ct.id = tp.cohort_track_id
        where tp.membership_id = cm.id
          and ct.track_id = p_track_id
          and tp.status = 'active'
      )
    );

  -- Differencing Attack Defense:
  -- Detect if cohort contains any small track (0 < population < 5)
  -- or unplaced active group (0 < unplaced < 5) that would be vulnerable
  -- to subtraction/reconstruction if cohort-wide metrics were revealed.
  select exists (
    select 1
    from (
      select count(*) as track_pop
      from public.track_placements tp
      join public.cohort_tracks ct on ct.id = tp.cohort_track_id
      where ct.cohort_id = p_cohort_id
        and tp.status = 'active'
      group by ct.track_id
    ) track_counts
    where track_counts.track_pop > 0 and track_counts.track_pop < 5
  ) into v_has_small_complementary_track;

  if not v_has_small_complementary_track then
    select exists (
      select 1
      from (
        select count(*) as unplaced_pop
        from public.cohort_memberships cm
        where cm.cohort_id = p_cohort_id
          and cm.status = 'active'
          and not exists (
            select 1 from public.track_placements tp
            join public.cohort_tracks ct on ct.id = tp.cohort_track_id
            where tp.membership_id = cm.id
              and ct.cohort_id = p_cohort_id
              and tp.status = 'active'
          )
      ) unplaced_counts
      where unplaced_counts.unplaced_pop > 0 and unplaced_counts.unplaced_pop < 5
    ) into v_has_small_complementary_track;
  end if;

  v_is_differencing_risk := (p_track_id is null and v_has_small_complementary_track);

  -- Enforce database-level suppression for small groups or cohort-wide differencing risks
  v_is_privacy_suppressed := (
    (v_scoped_population > 0 and v_scoped_population < 5)
    or v_is_differencing_risk
  );

  -- 4. Derive Programme Day via existing calendar helper
  v_programme_day := private.programme_day(p_cohort_id);

  -- 5. Active Track Placements in this cohort (filtered by p_track_id if supplied)
  select coalesce(jsonb_agg(jsonb_build_object(
    'membership_id', tp.membership_id,
    'track_id', ct.track_id
  )), '[]'::jsonb) into v_track_placements
  from public.track_placements tp
  join public.cohort_tracks ct on ct.id = tp.cohort_track_id
  where ct.cohort_id = p_cohort_id
    and tp.status = 'active'
    and (p_track_id is null or ct.track_id = p_track_id);

  -- 6. Contribution Review Queue Aggregates (filtered to claimants in track if supplied)
  select jsonb_build_object(
    'pending_count', count(*),
    'submitted_count', count(*) filter (where cc.status = 'submitted'),
    'evidence_checks_count', count(*) filter (where cc.status = 'evidence_checks'),
    'in_review_count', count(*) filter (where cc.status = 'in_review'),
    'awaiting_signoff_count', count(*) filter (where cc.status = 'awaiting_signoff'),
    'pending_timestamps', coalesce(jsonb_agg(coalesce(cc.submitted_at, cc.created_at)) filter (where cc.status in ('submitted', 'evidence_checks', 'in_review', 'awaiting_signoff')), '[]'::jsonb)
  ) into v_contribution_queue
  from public.contribution_claims cc
  where cc.cohort_id = p_cohort_id
    and cc.status in ('submitted', 'evidence_checks', 'in_review', 'awaiting_signoff')
    and (
      p_track_id is null
      or exists (
        select 1 from public.track_placements tp
        join public.cohort_tracks ct on ct.id = tp.cohort_track_id
        where tp.membership_id = cc.claimant_membership_id
          and ct.track_id = p_track_id
          and tp.status = 'active'
      )
    );

  if v_is_privacy_suppressed then
    v_contribution_queue := jsonb_build_object(
      'pending_count', coalesce((v_contribution_queue->>'pending_count')::int, 0),
      'submitted_count', null,
      'evidence_checks_count', null,
      'in_review_count', null,
      'awaiting_signoff_count', null,
      'pending_timestamps', null
    );
  elsif v_contribution_queue is null then
    v_contribution_queue := jsonb_build_object(
      'pending_count', null,
      'submitted_count', null,
      'evidence_checks_count', null,
      'in_review_count', null,
      'awaiting_signoff_count', null,
      'pending_timestamps', null
    );
  end if;

  -- 7. Mentor Load & Workload Aggregates (Strictly scoped to pods in p_track_id if supplied)
  -- Count total active forming/active pods in requested scope
  select count(*) into v_total_active_pods
  from public.pods p
  join public.cohort_tracks ct on ct.id = p.cohort_track_id
  where p.cohort_id = p_cohort_id
    and p.status in ('forming', 'active')
    and (p_track_id is null or ct.track_id = p_track_id);

  -- Count unassigned active learners in requested scope
  select count(*) into v_unassigned_learners_count
  from public.cohort_memberships cm
  where cm.cohort_id = p_cohort_id
    and cm.status = 'active'
    and (
      p_track_id is null
      or exists (
        select 1 from public.track_placements tp
        join public.cohort_tracks ct on ct.id = tp.cohort_track_id
        where tp.membership_id = cm.id
          and ct.track_id = p_track_id
          and tp.status = 'active'
      )
    )
    and not exists (
      select 1
      from public.pod_memberships pm
      join public.pods p on p.id = pm.pod_id
      join public.cohort_tracks ct on ct.id = p.cohort_track_id
      where pm.membership_id = cm.id
        and pm.status = 'active'
        and p.cohort_id = p_cohort_id
        and p.status in ('forming', 'active')
        and (p_track_id is null or ct.track_id = p_track_id)
    );

  -- Determine distinct active mentors with scope matching pods in this scope
  with scoped_pods as (
    select p.id as pod_id
    from public.pods p
    join public.cohort_tracks ct on ct.id = p.cohort_track_id
    where p.cohort_id = p_cohort_id
      and p.status in ('forming', 'active')
      and (p_track_id is null or ct.track_id = p_track_id)
  ),
  cohort_mentors as (
    select distinct rg.user_id, prof.display_name, prof.full_name
    from public.role_grants rg
    join public.profiles prof on prof.id = rg.user_id
    where rg.role = 'mentor'
      and rg.status = 'active'
      and rg.valid_from <= now()
      and (rg.valid_until is null or rg.valid_until > now())
      and (
        (rg.scope_type = 'pod' and rg.scope_id in (select pod_id from scoped_pods))
        or (rg.scope_type = 'cohort' and rg.scope_id = p_cohort_id and exists (select 1 from scoped_pods))
        or (rg.scope_type = 'global' and exists (select 1 from scoped_pods))
      )
  ),
  mentor_assigned_pods as (
    select
      cm.user_id,
      cm.display_name,
      cm.full_name,
      array_agg(distinct sp.pod_id) filter (where sp.pod_id is not null) as pod_ids
    from cohort_mentors cm
    left join public.role_grants rg on rg.user_id = cm.user_id and rg.status = 'active' and (rg.valid_until is null or rg.valid_until > now())
    left join scoped_pods sp on (
      (rg.scope_type = 'pod' and rg.scope_id = sp.pod_id)
      or (rg.scope_type = 'cohort' and rg.scope_id = p_cohort_id)
      or rg.scope_type = 'global'
    )
    group by cm.user_id, cm.display_name, cm.full_name
  ),
  mentor_workload_calc as (
    select
      map.user_id as mentor_id,
      coalesce(map.display_name, map.full_name, 'Mentor') as mentor_name,
      coalesce(cardinality(map.pod_ids), 0) as assigned_pods_count,
      (
        select count(distinct pm.membership_id)
        from public.pod_memberships pm
        join public.cohort_memberships m on m.id = pm.membership_id
        where pm.pod_id = any(map.pod_ids)
          and pm.status = 'active'
          and m.status = 'active'
      ) as active_learners_count
    from mentor_assigned_pods map
    where cardinality(map.pod_ids) > 0
  )
  select
    coalesce(count(*), 0),
    case
      -- Database-level privacy enforcement: suppress granular distribution if small group or differencing risk
      when v_is_privacy_suppressed then null
      else coalesce(jsonb_agg(jsonb_build_object(
        'mentor_id', mwc.mentor_id,
        'mentor_name', mwc.mentor_name,
        'assigned_pods_count', mwc.assigned_pods_count,
        'active_learners_count', mwc.active_learners_count
      )), '[]'::jsonb)
    end
  into v_active_mentors_count, v_mentor_workloads
  from mentor_workload_calc mwc;

  v_mentor_load := jsonb_build_object(
    'active_mentors_count', coalesce(v_active_mentors_count, 0),
    'total_active_pods', coalesce(v_total_active_pods, 0),
    'unassigned_learners_count', case when v_is_privacy_suppressed then null else coalesce(v_unassigned_learners_count, 0) end,
    'workload_distribution', case when v_is_privacy_suppressed then null else coalesce(v_mentor_workloads, '[]'::jsonb) end,
    'is_privacy_suppressed', v_is_privacy_suppressed
  );

  -- 8. Return combined report dataset with explicit scoping and privacy provenance
  return jsonb_build_object(
    'programme_day', v_programme_day,
    'track_placements', v_track_placements,
    'contribution_queue', v_contribution_queue,
    'mentor_load', v_mentor_load,
    'scoped_population', v_scoped_population,
    'is_small_group_suppressed', (v_scoped_population > 0 and v_scoped_population < 5),
    'is_differencing_protected', v_is_differencing_risk
  );
end;
$$;

comment on function public.get_programme_health_reporting_data(uuid, uuid) is
  'F29: Secure database aggregation RPC that computes reporting aggregates with database-level privacy suppression and strict track-level data isolation.';

revoke all on function public.get_programme_health_reporting_data(uuid, uuid) from public;
grant execute on function public.get_programme_health_reporting_data(uuid, uuid) to authenticated;
