-- F33/F21: Enable budget-sheet planning import staging, approval, and
-- resumable execution per docs/engineering/F21_F33_BUDGET_IMPORT_CONTRACT.md.
--
-- Safety invariants:
-- 1. Draft proposals only: calls public.save_procurement_proposal('budget', ..., 'save', ...).
--    Never sets approved_amount, status='approved'|'closed', quotes, expenditures,
--    commitment_requests, or vc_holds.
-- 2. Scoped authorization: stage, approve, and execute for import_type='budget'
--    require finance_lead or governance scoped to cohort_id.
-- 3. Separation of duties: requester cannot approve their own import job.
-- 4. Race protection: execution re-validates status, cohort_id, session_id,
--    approval_request_id, and quoted currency before calling the F21 RPC.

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
  elsif v_job.import_type = 'budget' then
    v_actor := private.require_role(array['governance', 'finance_lead']::public.app_role[], v_job.cohort_id);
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

  perform private.record_audit(
    'import.approved',
    'import_jobs',
    p_job_id,
    v_job.cohort_id,
    'Approved ' || v_job.import_type::text || ' import (' || coalesce(nullif(btrim(v_job.source_reference), ''), p_job_id::text) || ')'
  );
end;
$$;
revoke all on function public.approve_import_job(uuid) from public, anon, authenticated, service_role;
grant execute on function public.approve_import_job(uuid) to authenticated;

create or replace function public.stage_programme_import(
 p_cohort_id uuid, p_import_type public.import_type, p_source_reference text,
 p_source_checksum text, p_rows jsonb, p_preview jsonb
)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
 v_actor uuid; v_job uuid; v_row jsonb; v_payload jsonb; v_key text;
 v_keys text[] := '{}'; v_allowed text[]; v_count integer; v_index integer := 0;
 v_variant uuid; v_session_id uuid; v_speaker_name text;
 v_cohort_code text; v_line_key text; v_category text; v_currency text;
 v_description text; v_amount numeric(12, 2); v_budget_id uuid;
 v_planned_qty integer; v_existing_budget public.budget_lines;
begin
 if p_import_type = 'admissions_roster' then
   v_actor := private.require_role(array['governance']::public.app_role[]);
 elsif p_import_type = 'budget' then
   v_actor := private.require_role(array['governance','finance_lead']::public.app_role[],p_cohort_id);
 elsif p_import_type = 'inventory_plan' then
   v_actor := private.require_role(array['governance','rewards_custodian','finance_lead']::public.app_role[],p_cohort_id);
 elsif p_import_type in ('cohort_days','phases','sessions','missions','speakers') then
   v_actor := private.require_role(array['governance','curriculum_lead']::public.app_role[],p_cohort_id);
 else raise exception 'Import type requires an approved planning contract' using errcode='55000'; end if;
 if p_cohort_id is null then
   raise exception 'Invalid import input' using errcode='22023';
 end if;
 select upper(btrim(code)) into v_cohort_code from public.cohorts where id = p_cohort_id;
 if v_cohort_code is null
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
   elsif p_import_type='missions' then
     v_allowed := array['code','day_number','track_code','session_code','kind','title','objective','evidence_requirements','difficulty','estimated_minutes','due_day_number'];
     if coalesce(v_payload->>'code','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$'
       or v_payload->>'day_number' is null
       or (v_payload->>'day_number')::integer not between 1 and 180
       or char_length(btrim(coalesce(v_payload->>'title',''))) not between 1 and 300
       or coalesce(v_payload->>'kind','required') not in ('required','elective','catch_up')
       or coalesce(v_payload->>'difficulty','standard') not in ('foundation','standard','stretch')
       or (v_payload->>'estimated_minutes' is not null and (v_payload->>'estimated_minutes')::integer not between 0 and 1440)
       or (v_payload->>'due_day_number' is not null and (v_payload->>'due_day_number')::integer not between 1 and 180)
       or char_length(coalesce(v_payload->>'objective',''))>4000
       or char_length(coalesce(v_payload->>'evidence_requirements',''))>4000 then
       raise exception 'Invalid mission import row' using errcode='22023';
     end if;
     if not exists(select 1 from public.cohort_days where cohort_id=p_cohort_id and day_number=(v_payload->>'day_number')::integer) then
       raise exception 'Unknown cohort day for mission' using errcode='22023';
     end if;
     if v_payload->>'track_code' is not null and not exists(
       select 1 from public.cohort_tracks ct join public.tracks t on t.id=ct.track_id
       where ct.cohort_id=p_cohort_id and t.code=v_payload->>'track_code'
     ) then
       raise exception 'Unknown cohort track for mission' using errcode='22023';
     end if;
     if v_payload->>'session_code' is not null and not exists(
       select 1 from public.sessions where cohort_id=p_cohort_id and code=v_payload->>'session_code'
     ) then
       raise exception 'Unknown cohort session for mission' using errcode='22023';
     end if;
     if exists(
       select 1 from public.missions m
       join public.mission_versions mv on mv.mission_id=m.id
       where m.cohort_id=p_cohort_id and m.code=v_payload->>'code' and mv.status='published'
     ) then
       raise exception 'Published missions require a new draft revision via the curriculum workflow' using errcode='55000';
     end if;
     v_payload := jsonb_set(v_payload,'{kind}',to_jsonb(coalesce(v_payload->>'kind','required')));
     v_payload := jsonb_set(v_payload,'{difficulty}',to_jsonb(coalesce(v_payload->>'difficulty','standard')));
     v_key := v_payload->>'code';
   elsif p_import_type='speakers' then
     v_allowed := array['session_code','display_name','kind','status','public_bio','is_backup'];
     v_speaker_name := btrim(coalesce(v_payload->>'display_name',''));
     if coalesce(v_payload->>'session_code','') !~ '^S[0-9]{2,3}$'
       or char_length(v_speaker_name) not between 1 and 200
       or coalesce(v_payload->>'kind','') not in ('internal','external')
       or coalesce(v_payload->>'status','proposed') <> 'proposed'
       or char_length(coalesce(v_payload->>'public_bio',''))>2000 then
       raise exception 'Imported speakers must be valid proposed entries' using errcode='22023';
     end if;
     select id into v_session_id from public.sessions
     where cohort_id=p_cohort_id and code=v_payload->>'session_code';
     if v_session_id is null then
       raise exception 'Unknown cohort session for speaker' using errcode='22023';
     end if;
     if exists(
       select 1 from public.session_speakers ss
       where ss.session_id=v_session_id
         and lower(btrim(ss.display_name))=lower(v_speaker_name)
         and ss.status='confirmed'
     ) then
       raise exception 'Confirmed speakers require explicit session ops workflow' using errcode='55000';
     end if;
     v_payload := jsonb_set(v_payload,'{display_name}',to_jsonb(v_speaker_name));
     v_payload := jsonb_set(v_payload,'{status}','"proposed"');
     v_payload := jsonb_set(v_payload,'{is_backup}',to_jsonb(coalesce((v_payload->>'is_backup')::boolean,false)));
     v_key := (v_payload->>'session_code') || ':' || lower(v_speaker_name);
   elsif p_import_type='budget' then
     v_allowed := array['line_key','category','description','currency','proposed_amount','budget_id','planned_quantity','notes'];
     v_line_key := upper(btrim(coalesce(v_payload->>'line_key','')));
     v_category := btrim(coalesce(v_payload->>'category',''));
     v_description := btrim(coalesce(v_payload->>'description',''));
     v_currency := upper(btrim(coalesce(v_payload->>'currency','')));
     if v_line_key !~ '^[A-Z0-9][A-Z0-9_-]{1,63}$'
       or v_category not in ('speakers','merchandise','events','operations','benefits','other')
       or char_length(v_description) not between 1 and 1000
       or v_currency !~ '^[A-Z]{3}$' then
       raise exception 'Invalid budget import row' using errcode='22023';
     end if;
     -- Reuses private.procurement_money: strictly decimal string, no float/negative/symbols.
     v_amount := private.procurement_money(v_payload->'proposed_amount');
     if v_payload->>'planned_quantity' is not null then
       v_planned_qty := (v_payload->>'planned_quantity')::integer;
       if v_planned_qty not between 1 and 999999 then
         raise exception 'Invalid planned_quantity' using errcode='22023';
       end if;
     end if;
     v_budget_id := null;
     if v_payload->>'budget_id' is not null then
       v_budget_id := (v_payload->>'budget_id')::uuid;
       select * into v_existing_budget from public.budget_lines where id = v_budget_id;
       if v_existing_budget.id is not null then
         if v_existing_budget.cohort_id is distinct from p_cohort_id then
           raise exception 'Budget line belongs to a different cohort' using errcode='22023';
         end if;
         if v_existing_budget.status <> 'proposed' then
           raise exception 'Approved or closed budgets cannot be modified by import' using errcode='55000';
         end if;
         if v_existing_budget.session_id is not null then
           raise exception 'Session-linked legacy budget lines are read-only' using errcode='55000';
         end if;
         if v_existing_budget.approval_request_id is not null then
           raise exception 'Budget line is under F38 approval review' using errcode='55000';
         end if;
         if btrim(v_existing_budget.currency) <> v_currency
           and exists(select 1 from public.quotes where budget_line_id = v_budget_id) then
           raise exception 'Currency cannot change once quotes exist' using errcode='22023';
         end if;
       end if;
     end if;
     v_payload := jsonb_set(v_payload,'{line_key}',to_jsonb(v_line_key));
     v_payload := jsonb_set(v_payload,'{description}',to_jsonb(v_description));
     v_payload := jsonb_set(v_payload,'{currency}',to_jsonb(v_currency));
     v_payload := jsonb_set(v_payload,'{proposed_amount}',to_jsonb(v_payload->>'proposed_amount'));
     v_key := v_cohort_code || ':' || v_line_key;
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
 perform private.record_audit(
   'import.staged',
   'import_jobs',
   v_job,
   p_cohort_id,
   'Staged ' || p_import_type::text || ' import (' || btrim(p_source_reference) || ')',
   null,
   jsonb_build_object('row_count', v_count)
 );
 return v_job;
end;
$$;
revoke all on function public.stage_programme_import(uuid,public.import_type,text,text,jsonb,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.stage_programme_import(uuid,public.import_type,text,text,jsonb,jsonb) to authenticated;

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
revoke all on function public.execute_import_job(uuid) from public, anon, authenticated, service_role;
grant execute on function public.execute_import_job(uuid) to authenticated;
