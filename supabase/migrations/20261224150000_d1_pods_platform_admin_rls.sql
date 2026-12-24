-- Fix D1: Include platform_admin in pods RLS policies and private.can_staff_pod
-- so platform_admin (authorized by canManagePlacements) can create, read, and update pods.

create or replace function private.can_staff_pod(p_pod_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.pods p
    join public.cohort_tracks ct on ct.id = p.cohort_track_id
    where p.id = p_pod_id
      and (
        private.has_role(array['mentor']::public.app_role[], null, null, null, p.id)
        or private.has_role(array['track_lead']::public.app_role[], ct.cohort_id, ct.track_id, ct.id)
        or private.has_role(array['platform_admin', 'governance', 'curriculum_lead']::public.app_role[], ct.cohort_id)
      )
  );
$$;

drop policy if exists "pods: track leads manage pods" on public.pods;
create policy "pods: track leads manage pods"
on public.pods for insert to authenticated
with check (
  exists (
    select 1 from public.cohort_tracks ct
    where ct.id = cohort_track_id
      and private.has_role(
        array['platform_admin', 'governance', 'curriculum_lead', 'track_lead']::public.app_role[],
        ct.cohort_id, ct.track_id, ct.id
      )
  )
);

drop policy if exists "pods: track leads update pods" on public.pods;
create policy "pods: track leads update pods"
on public.pods for update to authenticated
using (
  exists (
    select 1 from public.cohort_tracks ct
    where ct.id = cohort_track_id
      and private.has_role(
        array['platform_admin', 'governance', 'curriculum_lead', 'track_lead']::public.app_role[],
        ct.cohort_id, ct.track_id, ct.id
      )
  )
)
with check (
  exists (
    select 1 from public.cohort_tracks ct
    where ct.id = cohort_track_id
      and private.has_role(
        array['platform_admin', 'governance', 'curriculum_lead', 'track_lead']::public.app_role[],
        ct.cohort_id, ct.track_id, ct.id
      )
  )
);
