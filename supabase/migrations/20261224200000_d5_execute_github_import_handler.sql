-- Fix D5: Allow platform_admin to execute GitHub repository imports and
-- delegate github_repositories in public.execute_import_job to
-- public.execute_github_repository_import.

create or replace function public.execute_github_repository_import(p_job_id uuid)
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
  v_previously_applied integer := 0;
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

  if v_job.status not in ('approved', 'running', 'completed', 'partially_failed', 'failed') then
    raise exception 'Import job % must be approved before execution (current status: %)', p_job_id, v_job.status;
  end if;

  v_actor := private.require_role(
    array['verification_lead', 'platform_admin']::public.app_role[],
    v_job.cohort_id
  );

  select count(*) into v_previously_applied
  from public.import_job_rows
  where job_id = p_job_id and status = 'applied';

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
    'Executed GitHub repository import', null,
    jsonb_build_object('applied', v_applied, 'failed', v_failed, 'skipped', v_skipped)
  );

  return jsonb_build_object(
    'applied', v_applied,
    'previously_applied', v_previously_applied,
    'total_applied', v_applied + v_previously_applied,
    'failed', v_failed,
    'skipped', v_skipped,
    'status', case
      when v_failed > 0 and v_applied > 0 then 'partially_failed'
      when v_failed > 0 then 'failed'
      else 'completed'
    end
  );
end;
$$;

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
  v_session_id uuid;
  v_day_num integer;
  v_seq integer;
  v_start_day integer;
  v_end_day integer;
  v_minutes integer;
  v_due_day integer;
  v_code text;
  v_title text;
  v_summary text;
  v_notes text;
  v_objectives text;
  v_evidence text;
  v_audience text;
  v_session_status text;
  v_phase_seq integer;
  v_track_code text;
  v_session_code text;
  v_mission_kind text;
  v_difficulty text;
  v_draft_version_id uuid;
  v_next_version integer;
  -- Speaker variables
  v_speaker_name text;
  v_speaker_kind text;
  v_speaker_status text;
  v_public_bio text;
  v_is_backup boolean;
  v_existing_speaker_status public.speaker_status;
  -- Gift & inventory plan variables
  v_sku text;
  v_variant_id uuid;
  v_proposed_qty integer;
  v_proposed_unit_cost numeric(12, 2);
  -- Budget proposal variables
  v_budget_id uuid;
  v_budget_category text;
  v_budget_description text;
  v_budget_currency text;
  v_budget_amount_text text;
  v_budget_amount numeric(12, 2);
  v_existing_budget public.budget_lines;
  v_expected_revision integer;
begin
  -- Acquire exclusive lock on the import job row to prevent concurrent double-execution
  select * into v_job from public.import_jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Import job % not found', p_job_id;
  end if;

  if v_job.import_type = 'github_repositories' then
    return public.execute_github_repository_import(p_job_id);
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
  if v_job.import_type = 'admissions_roster' then
    v_actor := private.require_role(array['governance']::public.app_role[]);
  elsif v_job.import_type = 'budget' then
    v_actor := private.require_role(
      array['governance', 'finance_lead']::public.app_role[],
      v_job.cohort_id
    );
  elsif v_job.import_type = 'inventory_plan' then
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
      -- Case 0: admissions_roster
      -- ---------------------------------------------------------------------
      if v_job.import_type = 'admissions_roster' then
        if not exists(select 1 from public.cohorts where id=v_job.cohort_id
          and (v_row.payload->>'academic_year')::smallint = any(eligible_academic_years)) then
          raise exception 'Roster academic year is no longer eligible';
        end if;
        insert into public.allowed_students(email, academic_year, cohort_id)
        values (v_row.payload->>'email', (v_row.payload->>'academic_year')::smallint, v_job.cohort_id)
        on conflict (email) do nothing returning id into v_target_id;
        if v_target_id is null then
          select id into v_target_id from public.allowed_students
          where email operator(extensions.=) (v_row.payload->>'email')::extensions.citext
            and cohort_id=v_job.cohort_id and academic_year=(v_row.payload->>'academic_year')::smallint and is_active;
          if v_target_id is null then raise exception 'Existing roster entry requires individual reconciliation'; end if;
        else
          perform private.record_audit('allowed_student.upserted','allowed_students',v_target_id,v_job.cohort_id,
            null,null,jsonb_build_object('academic_year',(v_row.payload->>'academic_year')::smallint,'is_active',true));
        end if;
        update public.import_job_rows set status='applied',target_table='allowed_students',target_id=v_target_id,error=null where id=v_row.id;
        v_applied := v_applied + 1;

      -- ---------------------------------------------------------------------
      -- Case A: cohort_days
      -- ---------------------------------------------------------------------
      elsif v_job.import_type = 'cohort_days' then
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
        v_session_status := coalesce(v_row.payload->>'status', 'draft');
        if v_session_status <> 'draft' then
          raise exception 'Imported sessions must remain drafts';
        end if;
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
        where public.sessions.status = 'draft' and public.sessions.published_at is null
        returning id into v_target_id;

        if v_target_id is null then raise exception 'Published sessions require the session revision workflow'; end if;

        update public.import_job_rows
        set status = 'applied', target_table = 'sessions', target_id = v_target_id, error = null
        where id = v_row.id;

        v_applied := v_applied + 1;

      -- ---------------------------------------------------------------------
      -- Case D: missions (Draft versions only - never publishes or grants XP/VC)
      -- ---------------------------------------------------------------------
      elsif v_job.import_type = 'missions' then
        v_code := v_row.payload->>'code';
        v_day_num := (v_row.payload->>'day_number')::integer;
        v_track_code := v_row.payload->>'track_code';
        v_session_code := v_row.payload->>'session_code';
        v_mission_kind := coalesce(v_row.payload->>'kind', 'required');
        v_title := btrim(coalesce(v_row.payload->>'title', ''));
        v_objectives := v_row.payload->>'objective';
        v_evidence := v_row.payload->>'evidence_requirements';
        v_difficulty := coalesce(v_row.payload->>'difficulty', 'standard');
        v_minutes := (v_row.payload->>'estimated_minutes')::integer;
        v_due_day := (v_row.payload->>'due_day_number')::integer;

        v_track_id := null;
        if v_track_code is not null then
          select ct.track_id into v_track_id
          from public.cohort_tracks ct
          join public.tracks t on t.id = ct.track_id
          where ct.cohort_id = v_job.cohort_id and t.code = v_track_code;
          if v_track_id is null then
            raise exception 'Cohort track not found for code: %', v_track_code;
          end if;
        end if;

        v_session_id := null;
        if v_session_code is not null then
          select id into v_session_id
          from public.sessions
          where cohort_id = v_job.cohort_id and code = v_session_code;
          if v_session_id is null then
            raise exception 'Cohort session not found for code: %', v_session_code;
          end if;
        end if;

        insert into public.missions (
          cohort_id, code, day_number, track_id, session_id, kind, created_by
        )
        values (
          v_job.cohort_id, v_code, v_day_num, v_track_id, v_session_id,
          v_mission_kind::public.mission_kind, v_actor
        )
        on conflict (cohort_id, code) do update set
          day_number = excluded.day_number,
          track_id = excluded.track_id,
          session_id = excluded.session_id,
          kind = excluded.kind,
          updated_at = now()
        returning id into v_target_id;

        -- Protect published missions from silent import overwrite
        if exists (
          select 1 from public.mission_versions
          where mission_id = v_target_id and status = 'published'
        ) then
          raise exception 'Published missions require a new draft revision via the curriculum workflow';
        end if;

        select id into v_draft_version_id
        from public.mission_versions
        where mission_id = v_target_id and status = 'draft'
        order by version_number desc
        limit 1;

        if v_draft_version_id is not null then
          update public.mission_versions
          set title = v_title,
              objective = v_objectives,
              evidence_requirements = v_evidence,
              difficulty = v_difficulty::public.mission_difficulty,
              estimated_minutes = v_minutes,
              due_day_number = v_due_day,
              updated_at = now()
          where id = v_draft_version_id;
        else
          select coalesce(max(version_number), 0) + 1 into v_next_version
          from public.mission_versions
          where mission_id = v_target_id;

          insert into public.mission_versions (
            mission_id, version_number, status, title, objective,
            evidence_requirements, difficulty, estimated_minutes,
            due_day_number, drafted_by
          )
          values (
            v_target_id, v_next_version, 'draft', v_title, v_objectives,
            v_evidence, v_difficulty::public.mission_difficulty, v_minutes,
            v_due_day, v_actor
          );
        end if;

        update public.import_job_rows
        set status = 'applied', target_table = 'missions', target_id = v_target_id, error = null
        where id = v_row.id;

        v_applied := v_applied + 1;

      -- ---------------------------------------------------------------------
      -- Case E: speakers (Proposed only - confirmed speakers protected)
      -- ---------------------------------------------------------------------
      elsif v_job.import_type = 'speakers' then
        v_session_code := v_row.payload->>'session_code';
        v_speaker_name := btrim(coalesce(v_row.payload->>'display_name', ''));
        v_speaker_kind := v_row.payload->>'kind';
        v_speaker_status := coalesce(v_row.payload->>'status', 'proposed');
        v_public_bio := v_row.payload->>'public_bio';
        v_is_backup := coalesce((v_row.payload->>'is_backup')::boolean, false);

        if v_speaker_status <> 'proposed' then
          raise exception 'Imported speakers must remain proposed';
        end if;

        select id into v_session_id
        from public.sessions
        where cohort_id = v_job.cohort_id and code = v_session_code;

        if v_session_id is null then
          raise exception 'Cohort session not found for code: %', coalesce(v_session_code, 'unspecified');
        end if;

        select id, status into v_target_id, v_existing_speaker_status
        from public.session_speakers
        where session_id = v_session_id
          and lower(btrim(display_name)) = lower(v_speaker_name)
        limit 1;

        if v_target_id is not null then
          if v_existing_speaker_status = 'confirmed' then
            raise exception 'Confirmed speakers require explicit session ops workflow';
          end if;

          update public.session_speakers
          set display_name = v_speaker_name,
              kind = v_speaker_kind::public.speaker_kind,
              status = 'proposed',
              public_bio = v_public_bio,
              is_backup = v_is_backup,
              updated_at = now()
          where id = v_target_id;
        else
          insert into public.session_speakers (
            session_id, display_name, kind, status, public_bio, is_backup
          )
          values (
            v_session_id, v_speaker_name, v_speaker_kind::public.speaker_kind,
            'proposed', v_public_bio, v_is_backup
          )
          returning id into v_target_id;
        end if;

        update public.import_job_rows
        set status = 'applied', target_table = 'session_speakers', target_id = v_target_id, error = null
        where id = v_row.id;

        v_applied := v_applied + 1;

      -- ---------------------------------------------------------------------
      -- Case F: budget (Draft proposals only via save_procurement_proposal)
      -- ---------------------------------------------------------------------
      elsif v_job.import_type = 'budget' then
        v_budget_category := btrim(coalesce(v_row.payload->>'category', ''));
        v_budget_description := btrim(coalesce(v_row.payload->>'description', ''));
        v_budget_currency := upper(btrim(coalesce(v_row.payload->>'currency', '')));
        v_budget_amount_text := v_row.payload->>'proposed_amount';
        v_budget_amount := private.procurement_money(v_row.payload->'proposed_amount');

        -- Resolve target budget_id from explicit payload or prior applied import row with same cohort + source_key
        v_budget_id := (v_row.payload->>'budget_id')::uuid;
        if v_budget_id is null then
          select r.target_id into v_budget_id
          from public.import_job_rows r
          join public.import_jobs j on j.id = r.job_id
          where j.cohort_id = v_job.cohort_id
            and j.import_type = 'budget'
            and r.source_key = v_row.source_key
            and r.target_table = 'budget_lines'
            and r.status = 'applied'
            and r.target_id is not null
          order by j.created_at desc, r.row_number desc
          limit 1;
        end if;

        if v_budget_id is not null then
          select * into v_existing_budget from public.budget_lines where id = v_budget_id for update;
        else
          v_existing_budget := null;
          v_budget_id := gen_random_uuid();
        end if;

        if v_existing_budget.id is not null then
          if v_existing_budget.cohort_id is distinct from v_job.cohort_id then
            raise exception 'Budget line belongs to a different cohort';
          end if;
          if v_existing_budget.status <> 'proposed' then
            raise exception 'Approved or closed budgets cannot be modified by import';
          end if;
          if v_existing_budget.session_id is not null then
            raise exception 'Session-linked legacy budget lines are read-only';
          end if;
          if v_existing_budget.approval_request_id is not null then
            raise exception 'Budget line is under F38 approval review';
          end if;
          if btrim(v_existing_budget.currency) <> v_budget_currency
            and exists(select 1 from public.quotes where budget_line_id = v_budget_id) then
            raise exception 'Currency cannot change once quotes exist';
          end if;

          -- Idempotent skip when existing proposed line already matches incoming values
          if v_existing_budget.category::text = v_budget_category
            and v_existing_budget.description = v_budget_description
            and btrim(v_existing_budget.currency) = v_budget_currency
            and v_existing_budget.proposed_amount = v_budget_amount then
            update public.import_job_rows
            set status = 'skipped', target_table = 'budget_lines', target_id = v_budget_id, error = null
            where id = v_row.id;
            v_skipped := v_skipped + 1;
            continue;
          end if;
          v_expected_revision := coalesce(v_existing_budget.proposal_revision, 0);
        else
          v_expected_revision := 0;
        end if;

        v_target_id := public.save_procurement_proposal(
          'budget',
          v_budget_id,
          null,
          v_expected_revision,
          'save',
          jsonb_build_object(
            'cohortId', v_job.cohort_id,
            'category', v_budget_category,
            'description', v_budget_description,
            'currency', v_budget_currency,
            'amount', v_budget_amount_text
          )
        );

        update public.import_job_rows
        set status = 'applied', target_table = 'budget_lines', target_id = v_target_id, error = null
        where id = v_row.id;

        v_applied := v_applied + 1;

      -- ---------------------------------------------------------------------
      -- Case G: inventory_plan (Planning data only - NEVER creates live stock)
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
