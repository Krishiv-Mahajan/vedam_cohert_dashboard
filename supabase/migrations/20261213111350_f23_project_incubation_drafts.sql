-- F23 private incubation. Route draft mutations through a single audited command.
revoke insert, update on public.projects from public, anon, authenticated;
drop policy "projects: cohort members create" on public.projects;
drop policy "projects: owners update" on public.projects;

create function public.save_project_draft(
  p_id uuid,
  p_cohort_id uuid,
  p_name text,
  p_route public.project_route,
  p_purpose text default null,
  p_license text default null,
  p_working_example_url text default null,
  p_contributor_docs_url text default null,
  p_expected_updated_at timestamptz default null,
  p_repository_name text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_project public.projects;
  v_repository_id uuid;
  v_repository_count bigint;
  v_http_url constant text := '^https?://[[:alnum:]][[:alnum:].-]*(:[0-9]+)?([/?#][^[:space:][:cntrl:]]*)?$';
begin
  if v_actor is null or not private.is_cohort_member(p_cohort_id) then
    raise exception 'Project is unavailable' using errcode = '42501';
  end if;

  p_name := nullif(btrim(p_name), '');
  p_purpose := nullif(btrim(p_purpose), '');
  p_license := nullif(btrim(p_license), '');
  p_working_example_url := nullif(btrim(p_working_example_url), '');
  p_contributor_docs_url := nullif(btrim(p_contributor_docs_url), '');
  p_repository_name := nullif(btrim(p_repository_name), '');

  if p_id is null or p_name is null or p_name ~ '^[[:space:]]*$' or p_route is null
     or char_length(p_name) > 200 or char_length(p_purpose) > 4000
     or char_length(p_license) > 100
     or char_length(p_working_example_url) > 2048
     or char_length(p_contributor_docs_url) > 2048
     or p_working_example_url !~* v_http_url
     or p_contributor_docs_url !~* v_http_url then
    raise exception 'Invalid draft fields' using errcode = '22023';
  end if;

  if p_repository_name is not null then
    if p_repository_name !~ '^[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9_.-]+$'
       or char_length(p_repository_name) > 140 then
      raise exception 'Invalid repository name' using errcode = '22023';
    end if;

    select count(*), min(r.id::text)::uuid into v_repository_count, v_repository_id
    from public.repositories r
    where lower(r.full_name) = lower(p_repository_name)
      and not r.is_archived and not r.is_deleted;

    if v_repository_count <> 1 then
      raise exception 'Repository is unavailable' using errcode = 'P2302';
    end if;
  end if;

  -- Serialise a first submission and its retries before there is a row to lock.
  perform pg_advisory_xact_lock(hashtextextended('f23-project-draft:' || p_id::text, 0));

  select p.* into v_project
  from public.projects p
  where p.id = p_id and p.cohort_id = p_cohort_id
    and exists (
      select 1 from public.project_members pm
      where pm.project_id = p.id and pm.user_id = v_actor
        and pm.role = 'owner' and pm.left_at is null
    )
  for update of p;

  if not found then
    if p_expected_updated_at is not null then
      raise exception 'Project is unavailable' using errcode = '42501';
    end if;

    insert into public.projects (
      id, cohort_id, name, route, purpose, license, working_example_url,
      contributor_docs_url, repository_id, created_by
    )
    values (
      p_id, p_cohort_id, p_name, p_route, p_purpose, p_license, p_working_example_url,
      p_contributor_docs_url, v_repository_id, v_actor
    )
    on conflict (id) do nothing;

    if not found then
      raise exception 'Project is unavailable' using errcode = '42501';
    end if;

    perform private.record_audit('project.draft.created', 'projects', p_id, p_cohort_id);
    return p_id;
  end if;

  if v_project.status <> 'incubating' then
    raise exception 'Project is unavailable' using errcode = '42501';
  end if;

  if p_expected_updated_at is null
     and (v_project.name, v_project.route, v_project.purpose, v_project.license,
          v_project.working_example_url, v_project.contributor_docs_url, v_project.repository_id)
         is not distinct from
         (p_name, p_route, p_purpose, p_license, p_working_example_url, p_contributor_docs_url, v_repository_id) then
    return p_id;
  end if;

  if p_expected_updated_at is null or v_project.updated_at <> p_expected_updated_at then
    raise exception 'Project draft has changed' using errcode = 'P2301';
  end if;

  update public.projects
  set name = p_name, route = p_route, purpose = p_purpose, license = p_license,
      working_example_url = p_working_example_url, contributor_docs_url = p_contributor_docs_url,
      repository_id = v_repository_id
  where id = p_id;

  perform private.record_audit('project.draft.updated', 'projects', p_id, p_cohort_id);
  return p_id;
end;
$$;

revoke all on function public.save_project_draft(uuid, uuid, text, public.project_route, text, text, text, text, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.save_project_draft(uuid, uuid, text, public.project_route, text, text, text, text, timestamptz, text)
  to authenticated;
