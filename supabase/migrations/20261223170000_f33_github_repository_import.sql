-- F33, the GitHub slice: import the repositories a cohort's contributions are
-- read from.
--
-- The import pipeline already stages rows, previews conflicts, requires a second
-- person to approve, and executes with a resumable row record. What it did not
-- have was a GitHub kind, so repositories were entered one at a time or not at
-- all. This adds the kind, the command that applies it, and an allowance of its
-- own so a bulk import cannot spend the budget members use to record their own
-- pull requests.
--
-- The row payload carries the GitHub facts (numeric id, full name, url, archived
-- flag) because the command cannot call GitHub: the app resolves each repository
-- through the App installation first, and the database applies what was resolved.
-- Pull requests are the next job and get their own import type; this one is
-- shaped so that adding them needs no change here.

-- A bulk import spends its own allowance, per cohort and window. Members keep
-- the ingestion budget in github_ingestion_requests; nothing here touches it.
create table public.github_import_requests (
  cohort_id uuid not null references public.cohorts (id),
  window_start timestamptz not null,
  requests integer not null default 0 check (requests >= 0),
  primary key (cohort_id, window_start)
);

comment on table public.github_import_requests is
  'One row per cohort per import window. Reserved before each GitHub read so a bulk import has its own allowance and cannot spend the member ingestion budget.';

alter table public.github_import_requests enable row level security;

create function public.reserve_github_import_slot(
  p_cohort_id uuid,
  p_limit integer default 200,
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

  perform private.require_role(
    array['verification_lead']::public.app_role[],
    p_cohort_id
  );

  v_window := to_timestamp(
    floor(extract(epoch from now()) / (p_window_minutes * 60)) * p_window_minutes * 60
  );

  insert into public.github_import_requests (cohort_id, window_start, requests)
  values (p_cohort_id, v_window, 1)
  on conflict (cohort_id, window_start) do update
    set requests = public.github_import_requests.requests + 1
    where public.github_import_requests.requests < p_limit
  returning requests into v_requests;

  return v_requests is not null;
end;
$$;

comment on function public.reserve_github_import_slot(uuid, integer, integer) is
  'Atomically reserves one GitHub read for a cohort import. False means the import allowance for this window is spent.';

revoke all on function public.reserve_github_import_slot(uuid, integer, integer) from public;
revoke all on function public.reserve_github_import_slot(uuid, integer, integer) from anon;
grant execute on function public.reserve_github_import_slot(uuid, integer, integer) to authenticated;

create function public.execute_github_repository_import(p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.import_jobs;
  v_actor uuid;
  v_row record;
  v_repo_id uuid;
  v_applied integer := 0;
  v_failed integer := 0;
  v_skipped integer := 0;
  v_github_id bigint;
  v_full_name text;
  v_html_url text;
begin
  select * into v_job from public.import_jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Import job % not found', p_job_id;
  end if;

  if v_job.import_type <> 'github_repositories' then
    raise exception 'Import job % is not a GitHub repository import', p_job_id;
  end if;

  -- A finished job can be run again: rows that already applied are skipped, and a
  -- row that failed is retried. That is the resumable record the feature book
  -- asks for, and it is why a re-run never duplicates a repository.
  if v_job.status not in ('approved', 'running', 'completed', 'partially_failed', 'failed') then
    raise exception 'Import job % must be approved before execution (current status: %)', p_job_id, v_job.status;
  end if;

  -- The gate is widened for this kind only: a verification lead runs the GitHub
  -- import, and every other import type keeps the governance and curriculum gate
  -- in execute_import_job. Governance approves but does not run, so the person who
  -- approves is not the person who applies.
  v_actor := private.require_role(
    array['verification_lead']::public.app_role[],
    v_job.cohort_id
  );

  update public.import_jobs
  set status = 'running',
      started_at = coalesce(started_at, now()),
      updated_at = now()
  where id = p_job_id;

  for v_row in
    select * from public.import_job_rows
    where job_id = p_job_id and status in ('pending', 'failed')
    order by row_number asc
  loop
    begin
      if v_row.action in ('skip', 'conflict') then
        update public.import_job_rows
        set status = 'skipped', error = coalesce(error, 'Not imported')
        where id = v_row.id;
        v_skipped := v_skipped + 1;
        continue;
      end if;

      v_github_id := (v_row.payload->>'github_repo_id')::bigint;
      v_full_name := v_row.payload->>'full_name';
      v_html_url := v_row.payload->>'html_url';

      if v_github_id is null or v_github_id <= 0 or v_full_name is null or v_html_url is null then
        raise exception 'Row % has no resolved repository identity', v_row.row_number;
      end if;

      insert into public.repositories (
        github_repo_id, full_name, html_url, is_archived, is_deleted, sync_status, last_synced_at
      )
      values (
        v_github_id,
        v_full_name,
        v_html_url,
        coalesce((v_row.payload->>'is_archived')::boolean, false),
        false,
        'ok',
        now()
      )
      on conflict (github_repo_id) do update
        set full_name = excluded.full_name,
            html_url = excluded.html_url,
            is_archived = excluded.is_archived,
            is_deleted = false,
            sync_status = 'ok',
            last_synced_at = excluded.last_synced_at,
            last_sync_error = null
      returning id into v_repo_id;

      update public.import_job_rows
      set status = 'applied', target_table = 'repositories', target_id = v_repo_id, error = null
      where id = v_row.id;

      v_applied := v_applied + 1;
    exception
      when others then
        update public.import_job_rows
        set status = 'failed', error = left(sqlerrm, 500)
        where id = v_row.id;
        v_failed := v_failed + 1;
    end;
  end loop;

  -- The checkpoint is a running total, not this run's slice: a no-op re-run must
  -- not report zero applied when two rows applied earlier, and a retry must not
  -- forget the row that already landed.
  update public.import_jobs
  set status = (case
        when v_failed > 0 and v_applied > 0 then 'partially_failed'
        when v_failed > 0 then 'failed'
        else 'completed'
      end)::public.import_status,
      finished_at = now(),
      error_summary = case when v_failed > 0 then v_failed || ' row(s) failed' else null end,
      checkpoint = jsonb_build_object(
        'applied',
        coalesce((v_job.checkpoint->>'applied')::integer, 0) + v_applied,
        'failed',
        coalesce((v_job.checkpoint->>'failed')::integer, 0) + v_failed,
        'skipped',
        coalesce((v_job.checkpoint->>'skipped')::integer, 0) + v_skipped
      ),
      updated_at = now()
  where id = p_job_id;

  perform private.record_audit(
    'import.github_repositories.executed', 'import_jobs', p_job_id, v_job.cohort_id,
    null, null,
    jsonb_build_object('applied', v_applied, 'failed', v_failed, 'skipped', v_skipped)
  );

  return jsonb_build_object(
    'applied', v_applied,
    'failed', v_failed,
    'skipped', v_skipped
  );
end;
$$;

comment on function public.execute_github_repository_import(uuid) is
  'Applies a GitHub repository import job, one staged row at a time, so a partial failure resumes instead of half-applying. Re-running does not duplicate a repository.';

revoke all on function public.execute_github_repository_import(uuid) from public;
revoke all on function public.execute_github_repository_import(uuid) from anon;
grant execute on function public.execute_github_repository_import(uuid) to authenticated;

-- The import pipeline's policies name governance, curriculum and the integration
-- worker. A GitHub repository import is run by a verification lead, so this kind
-- gets its own policies, scoped to this import type only. Nothing here widens any
-- other kind: every policy below requires import_type = 'github_repositories'.
create policy "import jobs: verification leads read github imports"
on public.import_jobs for select to authenticated
using (
  import_type = 'github_repositories'
  and private.has_role(array['verification_lead']::public.app_role[], cohort_id)
);

create policy "import jobs: verification leads draft github imports"
on public.import_jobs for insert to authenticated
with check (
  import_type = 'github_repositories'
  and requested_by = (select auth.uid())
  and status = 'draft'
  and private.has_role(array['verification_lead']::public.app_role[], cohort_id)
);

create policy "import jobs: verification leads update their github drafts"
on public.import_jobs for update to authenticated
using (
  import_type = 'github_repositories'
  and status in ('draft', 'validated')
  and requested_by = (select auth.uid())
  and private.has_role(array['verification_lead']::public.app_role[], cohort_id)
)
with check (
  import_type = 'github_repositories'
  and status in ('draft', 'validated', 'cancelled')
  and private.has_role(array['verification_lead']::public.app_role[], cohort_id)
);

create policy "import job rows: verification leads stage github rows"
on public.import_job_rows for insert to authenticated
with check (
  exists (
    select 1 from public.import_jobs j
    where j.id = job_id
      and j.import_type = 'github_repositories'
      and j.status in ('draft', 'validated')
      and j.requested_by = (select auth.uid())
      and private.has_role(array['verification_lead']::public.app_role[], j.cohort_id)
  )
);

-- Staging a GitHub import is a verification lead's job. The pipeline's own
-- policies let governance and curriculum leads draft any import type, so this
-- kind gets a restrictive policy on top: it can only narrow what those allow,
-- and it leaves every other import type untouched.
create policy "import jobs: only a verification lead stages github imports"
on public.import_jobs as restrictive for insert to authenticated
with check (
  import_type <> 'github_repositories'
  or private.has_role(array['verification_lead']::public.app_role[], cohort_id)
);

create policy "import job rows: only a verification lead stages github rows"
on public.import_job_rows as restrictive for insert to authenticated
with check (
  not exists (
    select 1 from public.import_jobs j
    where j.id = job_id and j.import_type = 'github_repositories'
  )
  or exists (
    select 1 from public.import_jobs j
    where j.id = job_id
      and j.requested_by = (select auth.uid())
      and private.has_role(array['verification_lead']::public.app_role[], j.cohort_id)
  )
);
