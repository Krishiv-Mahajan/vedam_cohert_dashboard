-- A per-member reservation for the shared GitHub quota.
--
-- The route used to count the member's contribution claims, but this endpoint
-- records evidence and creates no claim, so the count never moved and the limit
-- never fired. A slot is now reserved before the GitHub request, in shared
-- storage, and released by nothing: the reservation is the spend.

create table if not exists public.github_ingestion_requests (
  user_id uuid not null references public.profiles (id) on delete cascade,
  window_start timestamptz not null,
  requests integer not null default 0 check (requests >= 0),
  primary key (user_id, window_start)
);

comment on table public.github_ingestion_requests is
  'One row per member per quota window. Reserved before a GitHub request so a repeated ingestion cannot spend the shared quota without limit.';

alter table public.github_ingestion_requests enable row level security;

create function public.reserve_github_ingestion_slot(
  p_actor uuid,
  p_limit integer default 10,
  p_window_minutes integer default 60
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_window timestamptz;
  v_requests integer;
begin
  if p_limit is null or p_limit < 1 or p_window_minutes is null or p_window_minutes < 1 then
    raise exception 'A limit and a window of at least one are required'
      using errcode = '22023';
  end if;

  perform private.assert_evidence_recording_authority(p_actor);

  v_window := to_timestamp(
    floor(extract(epoch from now()) / (p_window_minutes * 60)) * p_window_minutes * 60
  );

  insert into public.github_ingestion_requests (user_id, window_start, requests)
  values (p_actor, v_window, 1)
  on conflict (user_id, window_start) do update
    set requests = public.github_ingestion_requests.requests + 1
    where public.github_ingestion_requests.requests < p_limit
  returning requests into v_requests;

  return v_requests is not null;
end;
$$;

comment on function public.reserve_github_ingestion_slot(uuid, integer, integer) is
  'Atomically reserves one GitHub ingestion slot for a member. False means the window is full.';

revoke all on function public.reserve_github_ingestion_slot(uuid, integer, integer) from public;
revoke all on function public.reserve_github_ingestion_slot(uuid, integer, integer) from anon;
revoke all on function public.reserve_github_ingestion_slot(uuid, integer, integer) from authenticated;
grant execute on function public.reserve_github_ingestion_slot(uuid, integer, integer) to service_role;
