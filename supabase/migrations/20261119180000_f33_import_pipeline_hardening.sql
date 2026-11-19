-- Migration: 20261119180000_f33_import_pipeline_hardening.sql
-- F33: Programme, Admissions and Cohort Source Data Reconcile and Import Pipeline.
--
-- Adds:
-- 1. RLS update/insert policies on import_jobs and import_job_rows for authorized staff.
-- 2. Command RPC: cancel_import_job(p_job_id, p_reason) for draft and validated jobs.
-- 3. Command RPC: execute_import_job(p_job_id) to atomically apply validated & approved import rows.

-- ---------------------------------------------------------------------------
-- 1. RLS Policies
-- ---------------------------------------------------------------------------

create policy "import jobs: importers update drafts"
on public.import_jobs for update to authenticated
using (
  status in ('draft', 'validated')
  and (
    requested_by = (select auth.uid())
    or private.has_role(array['governance']::public.app_role[])
  )
  and private.has_role(array['governance', 'curriculum_lead', 'integration_worker']::public.app_role[], cohort_id)
)
with check (
  status in ('draft', 'validated', 'cancelled')
  and private.has_role(array['governance', 'curriculum_lead', 'integration_worker']::public.app_role[], cohort_id)
);

create policy "import job rows: importers insert rows"
on public.import_job_rows for insert to authenticated
with check (
  exists (
    select 1 from public.import_jobs j
    where j.id = job_id
      and j.status in ('draft', 'validated')
      and (
        j.requested_by = (select auth.uid())
        or private.has_role(array['governance']::public.app_role[])
      )
      and private.has_role(array['governance', 'curriculum_lead', 'integration_worker']::public.app_role[], j.cohort_id)
  )
);

create policy "import job rows: importers update rows"
on public.import_job_rows for update to authenticated
using (
  exists (
    select 1 from public.import_jobs j
    where j.id = job_id
      and j.status in ('draft', 'validated')
      and (
        j.requested_by = (select auth.uid())
        or private.has_role(array['governance']::public.app_role[])
      )
      and private.has_role(array['governance', 'curriculum_lead', 'integration_worker']::public.app_role[], j.cohort_id)
  )
)
with check (
  exists (
    select 1 from public.import_jobs j
    where j.id = job_id
      and j.status in ('draft', 'validated')
      and (
        j.requested_by = (select auth.uid())
        or private.has_role(array['governance']::public.app_role[])
      )
      and private.has_role(array['governance', 'curriculum_lead', 'integration_worker']::public.app_role[], j.cohort_id)
  )
);

create policy "import job rows: importers delete draft rows"
on public.import_job_rows for delete to authenticated
using (
  exists (
    select 1 from public.import_jobs j
    where j.id = job_id
      and j.status in ('draft', 'validated')
      and (
        j.requested_by = (select auth.uid())
        or private.has_role(array['governance']::public.app_role[])
      )
      and private.has_role(array['governance', 'curriculum_lead', 'integration_worker']::public.app_role[], j.cohort_id)
  )
);

-- ---------------------------------------------------------------------------
-- 2. Command RPC: cancel_import_job
-- ---------------------------------------------------------------------------

create function public.cancel_import_job(p_job_id uuid, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.import_jobs;
  v_actor uuid;
begin
  select * into v_job from public.import_jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Import job % not found', p_job_id;
  end if;

  if v_job.status not in ('draft', 'validated') then
    raise exception 'Only draft or validated import jobs can be cancelled (current status: %)', v_job.status;
  end if;

  v_actor := (select auth.uid());
  if v_actor is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if v_actor <> v_job.requested_by and not private.has_role(array['governance']::public.app_role[]) then
    raise exception 'Unauthorized: only the requester or Governance can cancel this import job' using errcode = '42501';
  end if;

  update public.import_jobs
  set status = 'cancelled',
      error_summary = coalesce(p_reason, 'Cancelled by user'),
      updated_at = now()
  where id = p_job_id;

  perform private.record_audit('import.cancelled', 'import_jobs', p_job_id, v_job.cohort_id, p_reason);
end;
$$;

grant execute on function public.cancel_import_job(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Command RPC: execute_import_job
-- ---------------------------------------------------------------------------

create function public.execute_import_job(p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.import_jobs;
  v_actor uuid;
  v_row record;
  v_applied integer := 0;
  v_failed integer := 0;
  v_skipped integer := 0;
  v_target_id uuid;
  v_phase_id uuid;
  v_track_id uuid;
  v_day_num integer;
  v_seq integer;
  v_start_day integer;
  v_end_day integer;
  v_minutes integer;
  v_code text;
  v_title text;
  v_summary text;
  v_notes text;
  v_objectives text;
  v_audience text;
  v_session_status text;
  v_phase_seq integer;
  v_track_code text;
begin
  select * into v_job from public.import_jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Import job % not found', p_job_id;
  end if;

  if v_job.status <> 'approved' then
    raise exception 'Import job % must be approved before execution (current status: %)', p_job_id, v_job.status;
  end if;

  v_actor := private.require_role(array['governance', 'curriculum_lead']::public.app_role[], v_job.cohort_id);

  update public.import_jobs
  set status = 'running',
      started_at = now(),
      updated_at = now()
  where id = p_job_id;

  for v_row in
    select * from public.import_job_rows
    where job_id = p_job_id and status in ('pending', 'failed')
    order by row_number asc
  loop
    begin
      v_target_id := null;

      if v_row.action = 'skip' then
        update public.import_job_rows set status = 'skipped' where id = v_row.id;
        v_skipped := v_skipped + 1;
        continue;
      end if;

      -- Case A: cohort_days
      if v_job.import_type = 'cohort_days' then
        v_day_num := (v_row.payload->>'day_number')::integer;
        v_title := v_row.payload->>'title';
        v_minutes := coalesce((v_row.payload->>'planned_minutes')::integer, 0);
        v_notes := v_row.payload->>'notes';
        v_phase_seq := (v_row.payload->>'phase_sequence')::integer;

        v_phase_id := null;
        if v_phase_seq is not null and v_job.cohort_id is not null then
          select id into v_phase_id from public.cohort_phases
          where cohort_id = v_job.cohort_id and sequence = v_phase_seq;
        end if;

        insert into public.cohort_days (
          cohort_id, day_number, phase_id, title, planned_minutes, notes, source_import_job_id
        )
        values (
          v_job.cohort_id, v_day_num, v_phase_id, v_title, v_minutes, v_notes, p_job_id
        )
        on conflict (cohort_id, day_number) do update set
          phase_id = coalesce(excluded.phase_id, public.cohort_days.phase_id),
          title = coalesce(excluded.title, public.cohort_days.title),
          planned_minutes = excluded.planned_minutes,
          notes = coalesce(excluded.notes, public.cohort_days.notes),
          source_import_job_id = excluded.source_import_job_id,
          updated_at = now()
        returning id into v_target_id;

        update public.import_job_rows
        set status = 'applied', target_table = 'cohort_days', target_id = v_target_id, error = null
        where id = v_row.id;

        v_applied := v_applied + 1;

      -- Case B: phases
      elsif v_job.import_type = 'phases' then
        v_seq := (v_row.payload->>'sequence')::integer;
        v_title := v_row.payload->>'name';
        v_summary := v_row.payload->>'summary';
        v_start_day := (v_row.payload->>'start_day')::integer;
        v_end_day := (v_row.payload->>'end_day')::integer;

        insert into public.cohort_phases (
          cohort_id, sequence, name, summary, start_day, end_day
        )
        values (
          v_job.cohort_id, v_seq, v_title, v_summary, v_start_day, v_end_day
        )
        on conflict (cohort_id, sequence) do update set
          name = excluded.name,
          summary = excluded.summary,
          start_day = excluded.start_day,
          end_day = excluded.end_day,
          updated_at = now()
        returning id into v_target_id;

        update public.import_job_rows
        set status = 'applied', target_table = 'cohort_phases', target_id = v_target_id, error = null
        where id = v_row.id;

        v_applied := v_applied + 1;

      -- Case C: sessions
      elsif v_job.import_type = 'sessions' then
        v_code := v_row.payload->>'code';
        v_seq := (v_row.payload->>'sequence')::integer;
        v_day_num := (v_row.payload->>'day_number')::integer;
        v_title := v_row.payload->>'title';
        v_objectives := v_row.payload->>'objectives';
        v_audience := coalesce(v_row.payload->>'audience', 'cohort');
        v_session_status := coalesce(v_row.payload->>'status', 'draft');
        v_track_code := v_row.payload->>'track_code';

        v_track_id := null;
        if v_track_code is not null then
          select id into v_track_id from public.tracks where code = v_track_code;
        end if;

        insert into public.sessions (
          cohort_id, code, sequence, day_number, track_id, title, objectives, audience, status
        )
        values (
          v_job.cohort_id, v_code, v_seq, v_day_num, v_track_id, v_title, v_objectives,
          v_audience::public.content_audience, v_session_status::public.session_status
        )
        on conflict (cohort_id, code) do update set
          sequence = excluded.sequence,
          day_number = excluded.day_number,
          track_id = coalesce(excluded.track_id, public.sessions.track_id),
          title = excluded.title,
          objectives = excluded.objectives,
          audience = excluded.audience,
          status = excluded.status,
          updated_at = now()
        returning id into v_target_id;

        update public.import_job_rows
        set status = 'applied', target_table = 'sessions', target_id = v_target_id, error = null
        where id = v_row.id;

        v_applied := v_applied + 1;

      else
        raise exception 'Unsupported import type %', v_job.import_type;
      end if;

    exception when others then
      update public.import_job_rows
      set status = 'failed', error = sqlerrm
      where id = v_row.id;
      v_failed := v_failed + 1;
    end;
  end loop;

  -- Update overall job status
  if v_failed > 0 then
    update public.import_jobs
    set status = 'partially_failed',
        finished_at = now(),
        error_summary = format('%s row(s) failed during execution', v_failed),
        updated_at = now()
    where id = p_job_id;
  else
    update public.import_jobs
    set status = 'completed',
        finished_at = now(),
        error_summary = null,
        updated_at = now()
    where id = p_job_id;
  end if;

  perform private.record_audit(
    'import.executed', 'import_jobs', p_job_id, v_job.cohort_id,
    format('Applied: %s, Skipped: %s, Failed: %s', v_applied, v_skipped, v_failed)
  );

  return jsonb_build_object(
    'applied', v_applied,
    'skipped', v_skipped,
    'failed', v_failed,
    'status', case when v_failed > 0 then 'partially_failed' else 'completed' end
  );
end;
$$;

grant execute on function public.execute_import_job(uuid) to authenticated;
