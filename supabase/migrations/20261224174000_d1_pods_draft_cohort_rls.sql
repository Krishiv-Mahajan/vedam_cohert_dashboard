-- Fix D1: Allow platform_admin to manage pods even in draft cohorts by
-- evaluating cohort_tracks membership inside a SECURITY DEFINER helper
-- and allowing platform_admin to read scoped cohort_tracks.

create or replace function private.can_manage_cohort_track_pods(p_cohort_track_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.cohort_tracks ct
    where ct.id = p_cohort_track_id
      and private.has_role(
        array['platform_admin', 'governance', 'curriculum_lead', 'track_lead']::public.app_role[],
        ct.cohort_id, ct.track_id, ct.id
      )
  );
$$;

revoke all on function private.can_manage_cohort_track_pods(uuid) from public, anon;
grant execute on function private.can_manage_cohort_track_pods(uuid) to authenticated, service_role;

drop policy if exists "cohort tracks: programme staff read scoped" on public.cohort_tracks;
create policy "cohort tracks: programme staff read scoped"
on public.cohort_tracks for select to authenticated
using (
  private.has_role(
    array['platform_admin', 'governance', 'curriculum_lead', 'track_lead']::public.app_role[],
    cohort_id, track_id, id
  )
);

drop policy if exists "pods: track leads manage pods" on public.pods;
create policy "pods: track leads manage pods"
on public.pods for insert to authenticated
with check (private.can_manage_cohort_track_pods(cohort_track_id));

drop policy if exists "pods: track leads update pods" on public.pods;
create policy "pods: track leads update pods"
on public.pods for update to authenticated
using (private.can_manage_cohort_track_pods(cohort_track_id))
with check (private.can_manage_cohort_track_pods(cohort_track_id));
