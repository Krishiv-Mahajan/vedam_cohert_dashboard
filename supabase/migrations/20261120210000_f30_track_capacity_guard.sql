-- F30: Cohort Track Capacity Integrity Guard
-- Ensures that track capacity cannot be reduced below the count of students already placed in that track.
-- Concurrency safe: acquires row-level lock on cohort_tracks to prevent race conditions with place_student_in_track.

create or replace function private.guard_cohort_track_capacity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_placed_count integer;
begin
  -- Only validate when capacity is being set or reduced
  if new.capacity is not null and (old.capacity is null or new.capacity < old.capacity) then
    select count(*) into v_placed_count
    from public.track_placements
    where cohort_track_id = new.id and status = 'active';

    if new.capacity < v_placed_count then
      raise exception 'Cannot reduce track capacity to %: % students are already placed in this track. Reassign placed students before reducing capacity.',
        new.capacity, v_placed_count;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists cohort_tracks_capacity_guard on public.cohort_tracks;
create trigger cohort_tracks_capacity_guard
before update of capacity on public.cohort_tracks
for each row execute function private.guard_cohort_track_capacity();

-- ---------------------------------------------------------------------------
-- Command: update_cohort_track_capacity
-- ---------------------------------------------------------------------------

create or replace function public.update_cohort_track_capacity(
  p_cohort_track_id uuid,
  p_cohort_id uuid,
  p_capacity integer,
  p_status public.cohort_track_status
)
returns public.cohort_tracks
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_track public.cohort_tracks;
  v_placed_count integer;
begin
  -- 1. Authorization: governance or curriculum_lead required
  v_actor := private.require_role(
    array['governance', 'curriculum_lead']::public.app_role[],
    p_cohort_id
  );

  -- 2. Lock track row for update to serialize against concurrent place_student_in_track calls
  select * into v_track
  from public.cohort_tracks
  where id = p_cohort_track_id and cohort_id = p_cohort_id
  for update;

  if v_track.id is null then
    raise exception 'Cohort track not found';
  end if;

  -- 3. Invariant check: capacity cannot be less than active placed students
  if p_capacity is not null then
    if p_capacity <= 0 then
      raise exception 'Track capacity must be positive';
    end if;

    select count(*) into v_placed_count
    from public.track_placements
    where cohort_track_id = p_cohort_track_id and status = 'active';

    if p_capacity < v_placed_count then
      raise exception 'Cannot reduce track capacity to %: % students are already placed in this track. Reassign placed students before reducing capacity.',
        p_capacity, v_placed_count;
    end if;
  end if;

  -- 4. Apply update
  update public.cohort_tracks
  set capacity = p_capacity,
      status = p_status,
      updated_at = now()
  where id = p_cohort_track_id and cohort_id = p_cohort_id
  returning * into v_track;

  -- 5. Record audit event
  perform private.record_audit(
    'cohort_tracks',
    v_track.id,
    p_cohort_id,
    'Updated track capacity to ' || coalesce(p_capacity::text, 'unlimited') || ' and status to ' || p_status::text
  );

  return v_track;
end;
$$;

revoke all on function public.update_cohort_track_capacity(uuid, uuid, integer, public.cohort_track_status) from public;
grant execute on function public.update_cohort_track_capacity(uuid, uuid, integer, public.cohort_track_status) to authenticated;
