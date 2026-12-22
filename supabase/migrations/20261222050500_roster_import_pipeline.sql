-- Roster imports contain private institutional email addresses; only global
-- governance can inspect them and only the audited RPCs may write their jobs.
create policy "roster import jobs: private reads" on public.import_jobs as restrictive for select to authenticated
using (import_type <> 'admissions_roster' or private.has_role(array['governance']::public.app_role[]));
create policy "roster import jobs: command inserts" on public.import_jobs as restrictive for insert to authenticated
with check (import_type <> 'admissions_roster');
create policy "roster import jobs: command updates" on public.import_jobs as restrictive for update to authenticated
using (import_type <> 'admissions_roster') with check (import_type <> 'admissions_roster');
create policy "roster import rows: command inserts" on public.import_job_rows as restrictive for insert to authenticated
with check (exists(select 1 from public.import_jobs where id=job_id and import_type <> 'admissions_roster'));
create policy "roster import rows: command updates" on public.import_job_rows as restrictive for update to authenticated
using (exists(select 1 from public.import_jobs where id=job_id and import_type <> 'admissions_roster'))
with check (exists(select 1 from public.import_jobs where id=job_id and import_type <> 'admissions_roster'));
create policy "roster import rows: command deletes" on public.import_job_rows as restrictive for delete to authenticated
using (exists(select 1 from public.import_jobs where id=job_id and import_type <> 'admissions_roster'));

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

  if v_job.import_type = 'admissions_roster' then
    v_actor := private.require_role(array['governance']::public.app_role[]);
  else
    v_actor := private.require_role(
      array['governance', 'curriculum_lead', 'rewards_custodian', 'finance_lead']::public.app_role[],
      v_job.cohort_id
    );
  end if;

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


create or replace function public.cancel_import_job(p_job_id uuid, p_reason text default null)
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

  if v_job.import_type = 'admissions_roster' then
    perform private.require_role(array['governance']::public.app_role[]);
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


-- Staging either persists the entire validated job or nothing. Execution remains
-- separately approved and resumable; staging cannot post stock, awards or grants.
create or replace function public.stage_programme_import(
 p_cohort_id uuid, p_import_type public.import_type, p_source_reference text,
 p_source_checksum text, p_rows jsonb, p_preview jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
 v_actor uuid; v_job uuid; v_row jsonb; v_payload jsonb; v_key text;
 v_keys text[] := '{}'; v_allowed text[]; v_count integer; v_index integer := 0;
 v_variant uuid;
begin
 if p_import_type = 'admissions_roster' then
   v_actor := private.require_role(array['governance']::public.app_role[]);
 elsif p_import_type = 'inventory_plan' then
   v_actor := private.require_role(array['governance','rewards_custodian','finance_lead']::public.app_role[],p_cohort_id);
 elsif p_import_type in ('cohort_days','phases','sessions') then
   v_actor := private.require_role(array['governance','curriculum_lead']::public.app_role[],p_cohort_id);
 else raise exception 'Import type requires an approved planning contract' using errcode='55000'; end if;
 if p_cohort_id is null or not exists(select 1 from public.cohorts where id=p_cohort_id)
    or p_source_reference is null or char_length(btrim(p_source_reference)) not between 1 and 300
    or p_source_checksum is null or p_source_checksum !~ '^[0-9a-f]{64}$'
    or jsonb_typeof(p_rows) is distinct from 'array' then
   raise exception 'Invalid import input' using errcode='22023';
 end if;
 v_count := jsonb_array_length(p_rows);
 if v_count not between 1 and 1000 or octet_length(p_rows::text)>4000000 then
   raise exception 'Import size outside allowed limits' using errcode='22023';
 end if;
 -- The server constructs preview metadata; no source text can set job actors/status.
 insert into public.import_jobs(import_type,source_reference,source_checksum,cohort_id,requested_by,status,preview)
 values(p_import_type,btrim(p_source_reference),p_source_checksum,p_cohort_id,v_actor,'draft',p_preview)
 returning id into v_job;
 for v_row in select * from jsonb_array_elements(p_rows) loop
   v_index := v_index+1;
   v_payload := v_row->'payload';
   if jsonb_typeof(v_row) is distinct from 'object' or v_row - array['source_key','action','payload'] <> '{}'::jsonb
      or jsonb_typeof(v_payload) is distinct from 'object' or coalesce(v_row->>'action','') not in ('create','update') then
     raise exception 'Invalid staged row' using errcode='22023';
   end if;
   if p_import_type='admissions_roster' then
     v_allowed := array['email','academic_year'];
     v_key := lower(btrim(coalesce(v_payload->>'email','')));
     if char_length(v_key) not between 3 and 320 or v_key !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
       or not exists(select 1 from public.cohorts where id=p_cohort_id
         and (v_payload->>'academic_year')::smallint = any(eligible_academic_years))
       then raise exception 'Invalid roster email or ineligible academic year' using errcode='22023'; end if;
     if exists(select 1 from public.allowed_students where email operator(extensions.=) v_key::extensions.citext
       and (cohort_id is distinct from p_cohort_id or academic_year is distinct from (v_payload->>'academic_year')::smallint or not is_active))
       then raise exception 'Existing roster entry requires individual reconciliation' using errcode='22023'; end if;
     v_payload := jsonb_set(v_payload,'{email}',to_jsonb(v_key));
   elsif p_import_type='cohort_days' then
     v_allowed := array['day_number','phase_sequence','title','planned_minutes','notes'];
     if (v_payload->>'day_number')::integer not between 1 and 180 or v_payload->>'day_number' is null
       or char_length(btrim(coalesce(v_payload->>'title',''))) not between 1 and 300
       or coalesce((v_payload->>'planned_minutes')::integer,120) not between 0 and 1440 then
       raise exception 'Invalid cohort day' using errcode='22023';
     end if;
     if v_payload->>'phase_sequence' is not null and not exists(select 1 from public.cohort_phases where cohort_id=p_cohort_id and sequence=(v_payload->>'phase_sequence')::integer) then
       raise exception 'Unknown cohort phase' using errcode='22023';
     end if;
     v_key := ((v_payload->>'day_number')::integer)::text;
   elsif p_import_type='phases' then
     v_allowed := array['sequence','name','summary','start_day','end_day'];
     if coalesce((v_payload->>'sequence')::integer,0)<=0 or char_length(btrim(coalesce(v_payload->>'name',''))) not between 1 and 200
       or coalesce((v_payload->>'start_day')::integer,0) not between 1 and 180
       or coalesce((v_payload->>'end_day')::integer,0) not between (v_payload->>'start_day')::integer and 180 then
       raise exception 'Invalid cohort phase' using errcode='22023';
     end if;
     if exists(select 1 from public.cohort_phases where cohort_id=p_cohort_id and sequence<>(v_payload->>'sequence')::integer
       and int4range(start_day,end_day,'[]') && int4range((v_payload->>'start_day')::integer,(v_payload->>'end_day')::integer,'[]'))
       or exists(select 1 from public.import_job_rows where job_id=v_job
       and int4range((payload->>'start_day')::integer,(payload->>'end_day')::integer,'[]') && int4range((v_payload->>'start_day')::integer,(v_payload->>'end_day')::integer,'[]')) then
       raise exception 'Overlapping phase ranges require reconciliation' using errcode='22023';
     end if;
     v_key := ((v_payload->>'sequence')::integer)::text;
   elsif p_import_type='sessions' then
     v_allowed := array['code','sequence','day_number','track_code','title','objectives','audience','status'];
     if coalesce(v_payload->>'code','') !~ '^S[0-9]{2,3}$' or coalesce((v_payload->>'sequence')::integer,0)<=0
       or char_length(btrim(coalesce(v_payload->>'title',''))) not between 1 and 300
       or coalesce(v_payload->>'status','draft') <> 'draft'
       or coalesce(v_payload->>'audience','cohort') not in ('cohort','public','track') then
       raise exception 'Imported sessions must be valid drafts' using errcode='22023';
     end if;
     if not exists(select 1 from public.cohort_days where cohort_id=p_cohort_id and day_number=(v_payload->>'day_number')::integer) then
       raise exception 'Unknown cohort day' using errcode='22023';
     end if;
     if v_payload->>'track_code' is not null and not exists(select 1 from public.cohort_tracks ct join public.tracks t on t.id=ct.track_id where ct.cohort_id=p_cohort_id and t.code=v_payload->>'track_code') then
       raise exception 'Unknown cohort track' using errcode='22023';
     end if;
     if v_payload->>'audience'='track' and v_payload->>'track_code' is null then
       raise exception 'Track session requires a track' using errcode='22023';
     end if;
     if exists(select 1 from public.sessions where cohort_id=p_cohort_id and code=v_payload->>'code' and status<>'draft') then
       raise exception 'Published sessions require the session revision workflow' using errcode='55000';
     end if;
     if exists(select 1 from public.sessions where cohort_id=p_cohort_id and sequence=(v_payload->>'sequence')::integer and code<>v_payload->>'code')
       or exists(select 1 from public.import_job_rows where job_id=v_job and (payload->>'sequence')::integer=(v_payload->>'sequence')::integer) then
       raise exception 'Duplicate session sequence requires reconciliation' using errcode='22023';
     end if;
     v_payload := jsonb_set(v_payload,'{status}','"draft"');
     v_key := v_payload->>'code';
   else
     v_allowed := array['sku','proposed_quantity','proposed_unit_cost','notes','variant_id'];
     if char_length(coalesce(v_payload->>'sku','')) not between 1 and 64
       or coalesce((v_payload->>'proposed_quantity')::integer,-1)<0
       or coalesce((v_payload->>'proposed_unit_cost')::numeric,0)<0 then
       raise exception 'Invalid inventory proposal' using errcode='22023';
     end if;
     select id into v_variant from public.reward_variants where sku=v_payload->>'sku';
     if v_variant is null or (v_payload->>'variant_id' is not null and (v_payload->>'variant_id')::uuid<>v_variant) then
       raise exception 'Reward variant identity mismatch' using errcode='22023';
     end if;
     v_key := v_payload->>'sku';
   end if;
   if v_payload-v_allowed<>'{}'::jsonb or char_length(coalesce(v_payload->>'notes',''))>2000
      or char_length(coalesce(v_payload->>'summary',''))>2000 or char_length(coalesce(v_payload->>'objectives',''))>2000
      or (v_row->>'source_key') is distinct from v_key or v_key=any(v_keys) then
     raise exception 'Unknown fields, duplicate or mismatched source key' using errcode='22023';
   end if;
   v_keys := array_append(v_keys,v_key);
   insert into public.import_job_rows(job_id,row_number,source_key,action,payload)
   values(v_job,v_index,v_key,(v_row->>'action')::public.import_row_action,v_payload);
 end loop;
 update public.import_jobs set status='validated' where id=v_job;
 perform private.record_audit('import.staged','import_jobs',v_job,p_cohort_id,null,null,jsonb_build_object('row_count',v_count));
 return v_job;
end;
$$;
revoke all on function public.stage_programme_import(uuid,public.import_type,text,text,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.stage_programme_import(uuid,public.import_type,text,text,jsonb,jsonb) to authenticated;

-- Recheck session publication at execution time to close the staging/approval race.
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
  if v_job.import_type = 'admissions_roster' then
    v_actor := private.require_role(array['governance']::public.app_role[]);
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
      -- Case A: cohort_days
      -- ---------------------------------------------------------------------
      if v_job.import_type = 'admissions_roster' then
        -- Serialize with the existing unique email and preserve existing roster status/provenance.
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
