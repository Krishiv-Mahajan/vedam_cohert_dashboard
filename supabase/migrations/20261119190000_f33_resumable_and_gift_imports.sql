-- 20261119190000_f33_resumable_and_gift_imports.sql
-- F33 Acceptance Criteria Gap Closure:
-- 1. Resumable partial-failure execution for import jobs.
-- 2. Gift / merchandise proposal ingestion (inventory_plan) with zero live stock impact.
-- 3. Staged payload tamper guard (protect approved jobs and auto-reset validated jobs to draft on mutation).
-- 4. Audit trail provenance and idempotent re-execution.

-- ---------------------------------------------------------------------------
-- 1. Unique index on inventory_plans for idempotent import runs
-- ---------------------------------------------------------------------------
create unique index if not exists inventory_plans_job_variant_idx
on public.inventory_plans (source_import_job_id, variant_id);

-- ---------------------------------------------------------------------------
-- 2. Staged Row Tamper Guard Trigger
-- Prevents modifying payload of approved/executing/completed jobs.
-- Reverts validated jobs back to draft if staged rows are mutated before approval.
-- Allows execution status updates (status, target_table, target_id, error) during 'running'.
-- ---------------------------------------------------------------------------
create or replace function private.guard_import_job_rows_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job_id uuid;
  v_job_status public.import_status;
  v_is_payload_tamper boolean := false;
begin
  v_job_id := coalesce(new.job_id, old.job_id);

  select status into v_job_status
  from public.import_jobs
  where id = v_job_id;

  if v_job_status is null then
    return coalesce(new, old);
  end if;

  if TG_OP in ('INSERT', 'DELETE') then
    v_is_payload_tamper := true;
  elsif TG_OP = 'UPDATE' then
    if (old.payload is distinct from new.payload)
       or (old.source_key is distinct from new.source_key)
       or (old.row_number <> new.row_number)
       or (old.action <> new.action)
       or (old.job_id <> new.job_id) then
      v_is_payload_tamper := true;
    end if;
  end if;

  -- Block any payload / structure changes once job is approved, running, or completed
  if v_is_payload_tamper and v_job_status in ('approved', 'running', 'completed') then
    raise exception 'Cannot modify staged payload of an import job in status % (job %)', v_job_status, v_job_id
      using errcode = '42501';
  end if;

  -- If job was validated, mutating staged payload drops it back to draft for re-validation
  if v_is_payload_tamper and v_job_status = 'validated' then
    update public.import_jobs
    set status = 'draft',
        updated_at = now()
    where id = v_job_id;
  end if;

  -- Block execution status updates if job is completed or cancelled
  if not v_is_payload_tamper and v_job_status in ('completed', 'cancelled') then
    raise exception 'Cannot update execution status of an import job in status %', v_job_status
      using errcode = '42501';
  end if;

  return coalesce(new, old);
end;
$$;

drop trigger if exists import_job_rows_guard_mutation on public.import_job_rows;
create trigger import_job_rows_guard_mutation
before insert or update or delete on public.import_job_rows
for each row execute function private.guard_import_job_rows_mutation();

-- ---------------------------------------------------------------------------
-- 3. Hardened approve_import_job
-- Requires non-empty staged rows and zero unresolved conflicts.
-- ---------------------------------------------------------------------------
create or replace function public.approve_import_job(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.import_jobs;
  v_actor uuid;
  v_conflict_count integer;
  v_row_count integer;
begin
  select * into v_job from public.import_jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Import job % not found', p_job_id;
  end if;

  if v_job.status <> 'validated' then
    raise exception 'Import job % must be validated before approval (current status: %)', p_job_id, v_job.status;
  end if;

  v_actor := private.require_role(
    array['governance', 'curriculum_lead', 'rewards_custodian', 'finance_lead']::public.app_role[],
    v_job.cohort_id
  );

  if v_actor = v_job.requested_by then
    raise exception 'Separation of duties: the requester cannot approve their own import' using errcode = '42501';
  end if;

  -- Ensure rows exist
  select count(*) into v_row_count from public.import_job_rows where job_id = p_job_id;
  if v_row_count = 0 then
    raise exception 'Cannot approve an import job with no staged rows';
  end if;

  -- Block approval if any unresolved conflicts exist
  select count(*) into v_conflict_count
  from public.import_job_rows
  where job_id = p_job_id and action = 'conflict';

  if v_conflict_count > 0 then
    raise exception 'Cannot approve import job with % unresolved conflict(s)', v_conflict_count
      using errcode = '42501';
  end if;

  update public.import_jobs
  set status = 'approved',
      approved_by = v_actor,
      approved_at = now(),
      updated_at = now()
  where id = p_job_id;

  perform private.record_audit('import.approved', 'import_jobs', p_job_id, v_job.cohort_id);
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Hardened, Resumable execute_import_job
-- Supports both 'approved' and 'partially_failed' resumption.
-- Handles 'inventory_plan' planning data import with zero live stock changes.
-- Records real-time row checkpoints and atomic upserts.
-- ---------------------------------------------------------------------------
create or replace function public.execute_import_job(p_job_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.import_jobs;
  v_actor uuid;
  v_row record;
  v_previously_applied integer := 0;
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
  -- Gift & inventory plan variables
  v_sku text;
  v_variant_id uuid;
  v_proposed_qty integer;
  v_proposed_unit_cost numeric(12, 2);
begin
  -- Acquire exclusive lock on the import job row to prevent concurrent double-execution
  select * into v_job from public.import_jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Import job % not found', p_job_id;
  end if;

  -- Concurrency check: raise distinct error if another process is actively running
  if v_job.status = 'running' then
    raise exception 'Import job % is currently running', p_job_id;
  end if;

  if v_job.status = 'completed' then
    raise exception 'Import job % has already completed', p_job_id;
  end if;

  if v_job.status = 'cancelled' then
    raise exception 'Import job % has been cancelled', p_job_id;
  end if;

  -- Allow execution from 'approved' OR resumption from 'partially_failed'
  if v_job.status not in ('approved', 'partially_failed') then
    raise exception 'Import job % must be approved before execution (current status: %)', p_job_id, v_job.status;
  end if;

  -- Role authorization check
  if v_job.import_type = 'inventory_plan' then
    v_actor := private.require_role(
      array['governance', 'rewards_custodian', 'finance_lead']::public.app_role[],
      v_job.cohort_id
    );
  else
    v_actor := private.require_role(
      array['governance', 'curriculum_lead']::public.app_role[],
      v_job.cohort_id
    );
  end if;

  -- Count rows previously applied in earlier attempts
  select count(*) into v_previously_applied
  from public.import_job_rows
  where job_id = p_job_id and status = 'applied';

  -- Transition status to running
  update public.import_jobs
  set status = 'running',
      started_at = coalesce(v_job.started_at, now()),
      updated_at = now()
  where id = p_job_id;

  -- Process only rows that are pending or previously failed (resumable loop)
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

      -- ---------------------------------------------------------------------
      -- Case A: cohort_days
      -- ---------------------------------------------------------------------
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

      -- ---------------------------------------------------------------------
      -- Case B: phases
      -- ---------------------------------------------------------------------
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

      -- ---------------------------------------------------------------------
      -- Case C: sessions
      -- ---------------------------------------------------------------------
      elsif v_job.import_type = 'sessions' then
        v_code := v_row.payload->>'code';
        v_seq := (v_row.payload->>'sequence')::integer;
        v_day_num := (v_row.payload->>'day_number')::integer;
        v_title := v_row.payload->>'title';
        v_objectives := v_row.payload->>'objectives';
        v_audience := coalesce(v_row.payload->>'audience', 'cohort');
        v_session_status := coalesce(v_row.payload->>'status', 'scheduled');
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

      -- ---------------------------------------------------------------------
      -- Case D: inventory_plan (Planning data only - NEVER creates live stock)
      -- ---------------------------------------------------------------------
      elsif v_job.import_type = 'inventory_plan' then
        v_sku := v_row.payload->>'sku';
        v_variant_id := (v_row.payload->>'variant_id')::uuid;

        -- Resolve variant_id from SKU if not provided as UUID
        if v_variant_id is null and v_sku is not null then
          select id into v_variant_id from public.reward_variants where sku = v_sku;
        end if;

        if v_variant_id is null then
          raise exception 'Reward variant not found for SKU: %', coalesce(v_sku, 'unspecified');
        end if;

        v_proposed_qty := (v_row.payload->>'proposed_quantity')::integer;
        if v_proposed_qty is null or v_proposed_qty < 0 then
          raise exception 'Proposed quantity must be non-negative integer (row %)', v_row.row_number;
        end if;

        v_proposed_unit_cost := (v_row.payload->>'proposed_unit_cost')::numeric(12, 2);
        v_notes := v_row.payload->>'notes';

        -- Insert into inventory_plans (draft proposals only; zero live stock or reservation effect)
        insert into public.inventory_plans (
          variant_id, proposed_quantity, proposed_unit_cost, source_import_job_id, notes, created_by
        )
        values (
          v_variant_id, v_proposed_qty, v_proposed_unit_cost, p_job_id, v_notes, v_actor
        )
        on conflict (source_import_job_id, variant_id) do update set
          proposed_quantity = excluded.proposed_quantity,
          proposed_unit_cost = excluded.proposed_unit_cost,
          notes = coalesce(excluded.notes, public.inventory_plans.notes),
          created_by = excluded.created_by
        returning id into v_target_id;

        update public.import_job_rows
        set status = 'applied', target_table = 'inventory_plans', target_id = v_target_id, error = null
        where id = v_row.id;

        v_applied := v_applied + 1;

      else
        raise exception 'Unsupported import type %', v_job.import_type;
      end if;

      -- Persist incremental progress checkpoint after each processed row
      update public.import_jobs
      set checkpoint = jsonb_build_object(
        'last_row_number', v_row.row_number,
        'batch_applied', v_applied,
        'batch_failed', v_failed,
        'batch_skipped', v_skipped,
        'previously_applied', v_previously_applied,
        'checkpoint_at', now()
      )
      where id = p_job_id;

    exception when others then
      update public.import_job_rows
      set status = 'failed', error = sqlerrm
      where id = v_row.id;
      v_failed := v_failed + 1;

      update public.import_jobs
      set checkpoint = jsonb_build_object(
        'last_row_number', v_row.row_number,
        'batch_applied', v_applied,
        'batch_failed', v_failed,
        'batch_skipped', v_skipped,
        'previously_applied', v_previously_applied,
        'checkpoint_at', now()
      )
      where id = p_job_id;
    end;
  end loop;

  -- Finalize overall job status
  if v_failed > 0 then
    update public.import_jobs
    set status = 'partially_failed',
        finished_at = now(),
        error_summary = format('%s row(s) failed during execution', v_failed),
        checkpoint = jsonb_build_object(
          'last_row_number', coalesce((select max(row_number) from public.import_job_rows where job_id = p_job_id), 0),
          'batch_applied', v_applied,
          'batch_failed', v_failed,
          'batch_skipped', v_skipped,
          'previously_applied', v_previously_applied,
          'checkpoint_at', now()
        ),
        updated_at = now()
    where id = p_job_id;
  else
    update public.import_jobs
    set status = 'completed',
        finished_at = now(),
        error_summary = null,
        checkpoint = jsonb_build_object(
          'last_row_number', coalesce((select max(row_number) from public.import_job_rows where job_id = p_job_id), 0),
          'batch_applied', v_applied,
          'batch_failed', v_failed,
          'batch_skipped', v_skipped,
          'previously_applied', v_previously_applied,
          'checkpoint_at', now()
        ),
        updated_at = now()
    where id = p_job_id;
  end if;

  perform private.record_audit(
    'import.executed', 'import_jobs', p_job_id, v_job.cohort_id,
    format(
      'Applied: %s, Previously Applied: %s, Skipped: %s, Failed: %s',
      v_applied, v_previously_applied, v_skipped, v_failed
    )
  );

  return jsonb_build_object(
    'applied', v_applied,
    'previously_applied', v_previously_applied,
    'total_applied', v_applied + v_previously_applied,
    'skipped', v_skipped,
    'failed', v_failed,
    'status', case when v_failed > 0 then 'partially_failed' else 'completed' end
  );
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Scope-Expanded RLS Policies for Import Jobs & Resumable Rows
-- ---------------------------------------------------------------------------

drop policy if exists "import jobs: importers read and draft" on public.import_jobs;
create policy "import jobs: importers read and draft"
on public.import_jobs for select to authenticated
using (private.has_role(array['governance', 'curriculum_lead', 'integration_worker', 'rewards_custodian', 'finance_lead']::public.app_role[], cohort_id));

drop policy if exists "import jobs: importers create drafts" on public.import_jobs;
create policy "import jobs: importers create drafts"
on public.import_jobs for insert to authenticated
with check (
  requested_by = (select auth.uid())
  and status = 'draft'
  and private.has_role(array['governance', 'curriculum_lead', 'integration_worker', 'rewards_custodian', 'finance_lead']::public.app_role[], cohort_id)
);

drop policy if exists "import jobs: importers update drafts" on public.import_jobs;
create policy "import jobs: importers update drafts"
on public.import_jobs for update to authenticated
using (
  status in ('draft', 'validated')
  and (
    requested_by = (select auth.uid())
    or private.has_role(array['governance', 'rewards_custodian', 'finance_lead']::public.app_role[])
  )
  and private.has_role(array['governance', 'curriculum_lead', 'integration_worker', 'rewards_custodian', 'finance_lead']::public.app_role[], cohort_id)
)
with check (
  status in ('draft', 'validated', 'cancelled')
  and private.has_role(array['governance', 'curriculum_lead', 'integration_worker', 'rewards_custodian', 'finance_lead']::public.app_role[], cohort_id)
);

drop policy if exists "import job rows: importers insert rows" on public.import_job_rows;
create policy "import job rows: importers insert rows"
on public.import_job_rows for insert to authenticated
with check (
  exists (
    select 1 from public.import_jobs j
    where j.id = job_id
      and j.status in ('draft', 'validated')
      and (
        j.requested_by = (select auth.uid())
        or private.has_role(array['governance', 'rewards_custodian', 'finance_lead']::public.app_role[])
      )
      and private.has_role(array['governance', 'curriculum_lead', 'integration_worker', 'rewards_custodian', 'finance_lead']::public.app_role[], j.cohort_id)
  )
);

drop policy if exists "import job rows: importers update rows" on public.import_job_rows;
create policy "import job rows: importers update rows"
on public.import_job_rows for update to authenticated
using (
  exists (
    select 1 from public.import_jobs j
    where j.id = job_id
      and j.status in ('draft', 'validated', 'partially_failed')
      and (
        j.requested_by = (select auth.uid())
        or private.has_role(array['governance', 'rewards_custodian', 'finance_lead']::public.app_role[])
      )
      and private.has_role(array['governance', 'curriculum_lead', 'integration_worker', 'rewards_custodian', 'finance_lead']::public.app_role[], j.cohort_id)
  )
)
with check (
  exists (
    select 1 from public.import_jobs j
    where j.id = job_id
      and j.status in ('draft', 'validated', 'partially_failed')
      and (
        j.requested_by = (select auth.uid())
        or private.has_role(array['governance', 'rewards_custodian', 'finance_lead']::public.app_role[])
      )
      and private.has_role(array['governance', 'curriculum_lead', 'integration_worker', 'rewards_custodian', 'finance_lead']::public.app_role[], j.cohort_id)
  )
);
