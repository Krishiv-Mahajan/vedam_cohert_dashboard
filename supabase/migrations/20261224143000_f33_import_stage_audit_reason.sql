-- F33/F34: Record a descriptive audit reason when staging a programme import job.

create or replace function public.stage_programme_import(
  p_cohort_id uuid,
  p_import_type public.import_type,
  p_source_reference text,
  p_source_checksum text,
  p_rows jsonb,
  p_preview jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid;
  v_job uuid;
  v_row jsonb;
  v_payload jsonb;
  v_key text;
  v_keys text[] := '{}';
  v_allowed text[];
  v_count integer;
  v_index integer := 0;
  v_variant uuid;
  v_session_id uuid;
  v_speaker_name text;
begin
  if p_import_type = 'admissions_roster' then
    v_actor := private.require_role(array['governance']::public.app_role[]);
  elsif p_import_type = 'inventory_plan' then
    v_actor := private.require_role(array['governance','rewards_custodian','finance_lead']::public.app_role[], p_cohort_id);
  elsif p_import_type in ('cohort_days','phases','sessions','missions','speakers') then
    v_actor := private.require_role(array['governance','curriculum_lead']::public.app_role[], p_cohort_id);
  else
    raise exception 'Import type requires an approved planning contract' using errcode = '55000';
  end if;

  if p_cohort_id is null
     or not exists(select 1 from public.cohorts where id = p_cohort_id)
     or p_source_reference is null
     or char_length(btrim(p_source_reference)) not between 1 and 300
     or p_source_checksum is null
     or p_source_checksum !~ '^[0-9a-f]{64}$'
     or jsonb_typeof(p_rows) is distinct from 'array' then
    raise exception 'Invalid import input' using errcode = '22023';
  end if;

  v_count := jsonb_array_length(p_rows);
  if v_count not between 1 and 1000 or octet_length(p_rows::text) > 4000000 then
    raise exception 'Import size outside allowed limits' using errcode = '22023';
  end if;

  -- The server constructs preview metadata; no source text can set job actors/status.
  insert into public.import_jobs(import_type, source_reference, source_checksum, cohort_id, requested_by, status, preview)
  values(p_import_type, btrim(p_source_reference), p_source_checksum, p_cohort_id, v_actor, 'draft', p_preview)
  returning id into v_job;

  for v_row in select * from jsonb_array_elements(p_rows) loop
    v_index := v_index + 1;
    v_payload := v_row -> 'payload';
    if jsonb_typeof(v_row) is distinct from 'object'
       or v_row - array['source_key','action','payload'] <> '{}'::jsonb
       or jsonb_typeof(v_payload) is distinct from 'object'
       or coalesce(v_row ->> 'action', '') not in ('create', 'update') then
      raise exception 'Invalid staged row' using errcode = '22023';
    end if;

    if p_import_type = 'admissions_roster' then
      v_allowed := array['email','academic_year'];
      v_key := lower(btrim(coalesce(v_payload ->> 'email', '')));
      if char_length(v_key) not between 3 and 320
         or v_key !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'
         or not exists(
           select 1 from public.cohorts
           where id = p_cohort_id
             and (v_payload ->> 'academic_year')::smallint = any(eligible_academic_years)
         ) then
        raise exception 'Invalid roster email or ineligible academic year' using errcode = '22023';
      end if;
      if exists(
        select 1 from public.allowed_students
        where email operator(extensions.=) v_key::extensions.citext
          and (
            cohort_id is distinct from p_cohort_id
            or academic_year is distinct from (v_payload ->> 'academic_year')::smallint
            or not is_active
          )
      ) then
        raise exception 'Existing roster entry requires individual reconciliation' using errcode = '22023';
      end if;
      v_payload := jsonb_set(v_payload, '{email}', to_jsonb(v_key));

    elsif p_import_type = 'cohort_days' then
      v_allowed := array['day_number','phase_sequence','title','planned_minutes','notes'];
      if (v_payload ->> 'day_number')::integer not between 1 and 180
         or v_payload ->> 'day_number' is null
         or char_length(btrim(coalesce(v_payload ->> 'title', ''))) not between 1 and 300
         or coalesce((v_payload ->> 'planned_minutes')::integer, 120) not between 0 and 1440 then
        raise exception 'Invalid cohort day' using errcode = '22023';
      end if;
      if v_payload ->> 'phase_sequence' is not null and not exists(
        select 1 from public.cohort_phases
        where cohort_id = p_cohort_id and sequence = (v_payload ->> 'phase_sequence')::integer
      ) then
        raise exception 'Unknown cohort phase' using errcode = '22023';
      end if;
      v_key := ((v_payload ->> 'day_number')::integer)::text;

    elsif p_import_type = 'phases' then
      v_allowed := array['sequence','name','summary','start_day','end_day'];
      if coalesce((v_payload ->> 'sequence')::integer, 0) <= 0
         or char_length(btrim(coalesce(v_payload ->> 'name', ''))) not between 1 and 200
         or coalesce((v_payload ->> 'start_day')::integer, 0) not between 1 and 180
         or coalesce((v_payload ->> 'end_day')::integer, 0) not between (v_payload ->> 'start_day')::integer and 180 then
        raise exception 'Invalid cohort phase' using errcode = '22023';
      end if;
      if exists(
        select 1 from public.cohort_phases
        where cohort_id = p_cohort_id
          and sequence <> (v_payload ->> 'sequence')::integer
          and int4range(start_day, end_day, '[]') && int4range((v_payload ->> 'start_day')::integer, (v_payload ->> 'end_day')::integer, '[]')
      ) or exists(
        select 1 from public.import_job_rows
        where job_id = v_job
          and int4range((payload ->> 'start_day')::integer, (payload ->> 'end_day')::integer, '[]') && int4range((v_payload ->> 'start_day')::integer, (v_payload ->> 'end_day')::integer, '[]')
      ) then
        raise exception 'Overlapping phase ranges require reconciliation' using errcode = '22023';
      end if;
      v_key := ((v_payload ->> 'sequence')::integer)::text;

    elsif p_import_type = 'sessions' then
      v_allowed := array['code','sequence','day_number','track_code','title','objectives','audience','status'];
      if coalesce(v_payload ->> 'code', '') !~ '^S[0-9]{2,3}$'
         or coalesce((v_payload ->> 'sequence')::integer, 0) <= 0
         or char_length(btrim(coalesce(v_payload ->> 'title', ''))) not between 1 and 300
         or coalesce(v_payload ->> 'status', 'draft') <> 'draft'
         or coalesce(v_payload ->> 'audience', 'cohort') not in ('cohort','public','track') then
        raise exception 'Imported sessions must be valid drafts' using errcode = '22023';
      end if;
      if not exists(
        select 1 from public.cohort_days
        where cohort_id = p_cohort_id and day_number = (v_payload ->> 'day_number')::integer
      ) then
        raise exception 'Unknown cohort day' using errcode = '22023';
      end if;
      if v_payload ->> 'track_code' is not null and not exists(
        select 1 from public.cohort_tracks ct
        join public.tracks t on t.id = ct.track_id
        where ct.cohort_id = p_cohort_id and t.code = v_payload ->> 'track_code'
      ) then
        raise exception 'Unknown cohort track' using errcode = '22023';
      end if;
      if v_payload ->> 'audience' = 'track' and v_payload ->> 'track_code' is null then
        raise exception 'Track session requires a track' using errcode = '22023';
      end if;
      if exists(
        select 1 from public.sessions
        where cohort_id = p_cohort_id and code = v_payload ->> 'code' and status <> 'draft'
      ) then
        raise exception 'Published sessions require the session revision workflow' using errcode = '55000';
      end if;
      if exists(
        select 1 from public.sessions
        where cohort_id = p_cohort_id and sequence = (v_payload ->> 'sequence')::integer and code <> v_payload ->> 'code'
      ) or exists(
        select 1 from public.import_job_rows
        where job_id = v_job and (payload ->> 'sequence')::integer = (v_payload ->> 'sequence')::integer
      ) then
        raise exception 'Duplicate session sequence requires reconciliation' using errcode = '22023';
      end if;
      v_payload := jsonb_set(v_payload, '{status}', '"draft"');
      v_key := v_payload ->> 'code';

    elsif p_import_type = 'missions' then
      v_allowed := array['code','day_number','track_code','session_code','kind','title','objective','evidence_requirements','difficulty','estimated_minutes','due_day_number'];
      if coalesce(v_payload ->> 'code', '') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$'
         or v_payload ->> 'day_number' is null
         or (v_payload ->> 'day_number')::integer not between 1 and 180
         or char_length(btrim(coalesce(v_payload ->> 'title', ''))) not between 1 and 300
         or coalesce(v_payload ->> 'kind', 'required') not in ('required','elective','catch_up')
         or coalesce(v_payload ->> 'difficulty', 'standard') not in ('foundation','standard','stretch')
         or (v_payload ->> 'estimated_minutes' is not null and (v_payload ->> 'estimated_minutes')::integer not between 0 and 1440)
         or (v_payload ->> 'due_day_number' is not null and (v_payload ->> 'due_day_number')::integer not between 1 and 180)
         or char_length(coalesce(v_payload ->> 'objective', '')) > 4000
         or char_length(coalesce(v_payload ->> 'evidence_requirements', '')) > 4000 then
        raise exception 'Invalid mission import row' using errcode = '22023';
      end if;
      if not exists(
        select 1 from public.cohort_days
        where cohort_id = p_cohort_id and day_number = (v_payload ->> 'day_number')::integer
      ) then
        raise exception 'Unknown cohort day for mission' using errcode = '22023';
      end if;
      if v_payload ->> 'track_code' is not null and not exists(
        select 1 from public.cohort_tracks ct
        join public.tracks t on t.id = ct.track_id
        where ct.cohort_id = p_cohort_id and t.code = v_payload ->> 'track_code'
      ) then
        raise exception 'Unknown cohort track for mission' using errcode = '22023';
      end if;
      if v_payload ->> 'session_code' is not null and not exists(
        select 1 from public.sessions
        where cohort_id = p_cohort_id and code = v_payload ->> 'session_code'
      ) then
        raise exception 'Unknown cohort session for mission' using errcode = '22023';
      end if;
      if exists(
        select 1 from public.missions m
        join public.mission_versions mv on mv.mission_id = m.id
        where m.cohort_id = p_cohort_id and m.code = v_payload ->> 'code' and mv.status = 'published'
      ) then
        raise exception 'Published missions require a new draft revision via the curriculum workflow' using errcode = '55000';
      end if;
      v_payload := jsonb_set(v_payload, '{kind}', to_jsonb(coalesce(v_payload ->> 'kind', 'required')));
      v_payload := jsonb_set(v_payload, '{difficulty}', to_jsonb(coalesce(v_payload ->> 'difficulty', 'standard')));
      v_key := v_payload ->> 'code';

    elsif p_import_type = 'speakers' then
      v_allowed := array['session_code','display_name','kind','status','public_bio','is_backup'];
      v_speaker_name := btrim(coalesce(v_payload ->> 'display_name', ''));
      if coalesce(v_payload ->> 'session_code', '') !~ '^S[0-9]{2,3}$'
         or char_length(v_speaker_name) not between 1 and 200
         or coalesce(v_payload ->> 'kind', '') not in ('internal','external')
         or coalesce(v_payload ->> 'status', 'proposed') <> 'proposed'
         or char_length(coalesce(v_payload ->> 'public_bio', '')) > 2000 then
        raise exception 'Imported speakers must be valid proposed entries' using errcode = '22023';
      end if;
      select id into v_session_id from public.sessions
      where cohort_id = p_cohort_id and code = v_payload ->> 'session_code';
      if v_session_id is null then
        raise exception 'Unknown cohort session for speaker' using errcode = '22023';
      end if;
      if exists(
        select 1 from public.session_speakers ss
        where ss.session_id = v_session_id
          and lower(btrim(ss.display_name)) = lower(v_speaker_name)
          and ss.status = 'confirmed'
      ) then
        raise exception 'Confirmed speakers require explicit session ops workflow' using errcode = '55000';
      end if;
      v_payload := jsonb_set(v_payload, '{display_name}', to_jsonb(v_speaker_name));
      v_payload := jsonb_set(v_payload, '{status}', '"proposed"');
      v_payload := jsonb_set(v_payload, '{is_backup}', to_jsonb(coalesce((v_payload ->> 'is_backup')::boolean, false)));
      v_key := (v_payload ->> 'session_code') || ':' || lower(v_speaker_name);

    else
      v_allowed := array['sku','proposed_quantity','proposed_unit_cost','notes','variant_id'];
      if char_length(coalesce(v_payload ->> 'sku', '')) not between 1 and 64
         or coalesce((v_payload ->> 'proposed_quantity')::integer, -1) < 0
         or coalesce((v_payload ->> 'proposed_unit_cost')::numeric, 0) < 0 then
        raise exception 'Invalid inventory proposal' using errcode = '22023';
      end if;
      select id into v_variant from public.reward_variants where sku = v_payload ->> 'sku';
      if v_variant is null or (v_payload ->> 'variant_id' is not null and (v_payload ->> 'variant_id')::uuid <> v_variant) then
        raise exception 'Reward variant identity mismatch' using errcode = '22023';
      end if;
      v_key := v_payload ->> 'sku';
    end if;

    if v_payload - v_allowed <> '{}'::jsonb
       or char_length(coalesce(v_payload ->> 'notes', '')) > 2000
       or char_length(coalesce(v_payload ->> 'summary', '')) > 2000
       or char_length(coalesce(v_payload ->> 'objectives', '')) > 2000
       or (v_row ->> 'source_key') is distinct from v_key
       or v_key = any(v_keys) then
      raise exception 'Unknown fields, duplicate or mismatched source key' using errcode = '22023';
    end if;

    v_keys := array_append(v_keys, v_key);
    insert into public.import_job_rows(job_id, row_number, source_key, action, payload)
    values(v_job, v_index, v_key, (v_row ->> 'action')::public.import_row_action, v_payload);
  end loop;

  update public.import_jobs set status = 'validated' where id = v_job;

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
