-- Evidence URLs share the same narrow HTTP(S) rules as the draft and evidence view.
create function private.is_project_evidence_url(p_url text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_match text[];
  v_labels text[];
  v_label text;
begin
  if p_url is null or char_length(p_url) > 2048 or position(chr(92) in p_url) > 0 then
    return false;
  end if;

  v_match := regexp_match(p_url collate "C",
    '^https?://([a-z0-9][a-z0-9.-]*)(?::([0-9]{1,5}))?(?:[/?#][!-~]*)?$', 'i');
  if v_match is null or char_length(v_match[1]) > 253 or v_match[2]::integer > 65535 then
    return false;
  end if;

  v_labels := string_to_array(lower(v_match[1] collate "C"), '.');
  if v_labels[cardinality(v_labels)] ~ '^[a-z]' then
    foreach v_label in array v_labels loop
      if v_label !~ '^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$' or v_label ~ '^xn--' then
        return false;
      end if;
    end loop;
    return true;
  end if;

  if cardinality(v_labels) <> 4 then
    return false;
  end if;
  foreach v_label in array v_labels loop
    if v_label !~ '^(?:0|[1-9][0-9]{0,2})$' then
      return false;
    end if;
    if v_label::integer > 255 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;
revoke all on function private.is_project_evidence_url(text) from public, anon, authenticated;

alter table public.project_reviews
  add column repository_confirmed boolean not null default false,
  add constraint project_reviews_repository_confirmation_check
    check (not repository_confirmed or decision = 'verify');

comment on column public.project_reviews.repository_confirmed is
  'Independent technical lead explicitly confirmed the project-to-repository association for this review round.';

create or replace function public.save_project_draft(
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
     or (p_working_example_url is not null and not private.is_project_evidence_url(p_working_example_url))
     or (p_contributor_docs_url is not null and not private.is_project_evidence_url(p_contributor_docs_url)) then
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

create or replace function private.project_evidence_complete(p_project public.projects)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    p_project.purpose ~ '[^[:space:]]' and p_project.license ~ '[^[:space:]]'
    and private.is_project_evidence_url(p_project.working_example_url)
    and private.is_project_evidence_url(p_project.contributor_docs_url)
    and exists (
      select 1 from public.repositories r
      where r.id = p_project.repository_id and not r.is_archived and not r.is_deleted
    ), false
  );
$$;

create or replace function public.transition_project(
  p_project_id uuid, p_action text, p_expected_updated_at timestamptz
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_project public.projects;
begin
  select p.* into v_project from public.projects p
  where p.id = p_project_id and private.is_cohort_member(p.cohort_id)
    and exists (
      select 1 from public.project_members m where m.project_id = p.id
        and m.user_id = v_actor and m.role = 'owner' and m.left_at is null
    )
  for update of p;

  if not found then
    raise exception 'Project is unavailable' using errcode = '42501';
  end if;
  if p_expected_updated_at is distinct from v_project.updated_at then
    raise exception 'Project has changed' using errcode = 'P2301';
  end if;

  if p_action = 'list' and v_project.status = 'incubating' then
    if coalesce(private.programme_day(v_project.cohort_id), 0) < 91 then
      raise exception 'Listing opens on programme day 91' using errcode = 'P2303';
    end if;
    if not private.project_evidence_complete(v_project) then
      raise exception 'Project evidence or repository is incomplete' using errcode = 'P2304';
    end if;
    perform 1 from public.repositories
    where id = v_project.repository_id and not is_archived and not is_deleted for update;
    if not found then
      raise exception 'Project evidence or repository is incomplete' using errcode = 'P2304';
    end if;
    update public.projects set status = 'listed' where id = p_project_id;
    perform private.record_audit('project.listed', 'projects', p_project_id, v_project.cohort_id);
  elsif p_action = 'request' and v_project.status = 'listed' then
    if not private.project_evidence_complete(v_project) then
      raise exception 'Project evidence or repository is incomplete' using errcode = 'P2304';
    end if;
    update public.projects set status = 'verification_requested', verification_round = verification_round + 1
    where id = p_project_id;
    perform private.record_audit('project.verification.requested', 'projects', p_project_id, v_project.cohort_id);
  elsif p_action = 'withdraw' and v_project.status in ('listed', 'verification_requested') then
    update public.projects set status = 'incubating', listed_at = null where id = p_project_id;
    perform private.record_audit('project.withdrawn', 'projects', p_project_id, v_project.cohort_id);
  else
    raise exception 'Project has changed' using errcode = 'P2301';
  end if;

  return p_project_id;
end;
$$;

drop function public.review_project(uuid, integer, public.project_review_decision, text);

create or replace function public.review_project(
  p_project_id uuid, p_expected_round integer, p_decision public.project_review_decision, p_notes text,
  p_repository_confirmed boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := (select auth.uid());
  v_project public.projects;
  v_review_id uuid;
begin
  select * into v_project from public.projects where id = p_project_id for update;
  if not found or not private.project_panel_member(v_project, v_actor, array['technical_lead']::public.app_role[]) then
    raise exception 'Project is unavailable' using errcode = '42501';
  end if;
  if v_project.status <> 'verification_requested' or p_expected_round is distinct from v_project.verification_round then
    raise exception 'Project has changed' using errcode = 'P2301';
  end if;
  if p_decision is null or p_notes is null or p_notes !~ '[^[:space:]]' or char_length(btrim(p_notes)) > 10000 then
    raise exception 'Review notes and decision are required' using errcode = '22023';
  end if;
  if exists (
    select 1 from public.project_reviews r
    where r.project_id = p_project_id and r.verification_round = p_expected_round and r.reviewer_id = v_actor
  ) then
    raise exception 'A review is already recorded for this round' using errcode = 'P2306';
  end if;

  if p_decision = 'verify' then
    if p_repository_confirmed is distinct from true then
      raise exception 'Confirm the project repository association before recommending verification' using errcode = 'P2308';
    end if;
    perform 1 from public.repositories
      where id = v_project.repository_id and not is_archived and not is_deleted for update;
    if not found or not private.project_evidence_complete(v_project) then
      raise exception 'Project evidence or repository is incomplete' using errcode = 'P2304';
    end if;
    if exists (
      select 1 from public.repository_classifications c
      where c.repository_id = v_project.repository_id and c.category = 'verified' and upper_inf(c.effective_period)
    ) or exists (
      select 1 from public.projects p
      where p.repository_id = v_project.repository_id and p.verified_at is not null
    ) then
      raise exception 'Repository already has a verification or pending classification' using errcode = 'P2307';
    end if;
  end if;

  insert into public.project_reviews (project_id, reviewer_id, decision, notes, verification_round, repository_confirmed)
  values (p_project_id, v_actor, p_decision, btrim(p_notes), p_expected_round, p_decision = 'verify')
  returning id into v_review_id;

  if p_decision in ('request_changes', 'decline') then
    update public.projects set status = 'incubating', listed_at = null where id = p_project_id;
  end if;
  perform private.record_audit('project.review.recorded', 'projects', p_project_id, v_project.cohort_id, null, null,
    jsonb_build_object('review_id', v_review_id, 'decision', p_decision, 'round', p_expected_round, 'repository_confirmed', p_decision = 'verify'));
  return v_review_id;
end;
$$;
revoke all on function public.review_project(uuid, integer, public.project_review_decision, text, boolean)
  from public, anon, authenticated;
grant execute on function public.review_project(uuid, integer, public.project_review_decision, text, boolean)
  to authenticated;

create or replace function public.classify_repository(
  p_repository_id uuid, p_category public.repository_category, p_reason text,
  p_effective_from timestamptz default now(), p_policy_version_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(
    array['technical_lead', 'verification_lead']::public.app_role[], null, null, null, null, p_repository_id
  );
begin
  perform 1 from public.repositories where id = p_repository_id for update;
  if exists (
    select 1 from public.projects p where p.repository_id = p_repository_id
      and (
        p.verified_at is not null
        or (p_category = 'verified' and p.status = 'verification_requested' and exists (
          select 1 from public.project_reviews r
          where r.project_id = p.id and r.verification_round = p.verification_round
            and r.repository_confirmed
            and private.project_panel_member(p, r.reviewer_id, array['technical_lead']::public.app_role[])
        ))
      )
  ) then
    raise exception 'Use the student project verification workflow for this repository' using errcode = 'P2307';
  end if;
  return private.apply_repository_classification(
    p_repository_id, p_category, p_reason, p_effective_from, v_actor, p_policy_version_id
  );
end;
$$;

create or replace function public.approve_project_verification(
  p_project_id uuid, p_reason text, p_expected_round integer
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_actor uuid := (select auth.uid());
  v_id uuid;
  v_activated_at timestamptz;
begin
  select * into v_project from public.projects where id = p_project_id for update;
  if not found or not private.project_panel_member(v_project, v_actor,
       array['technical_lead', 'verification_lead']::public.app_role[]) then
    raise exception 'Project is unavailable' using errcode = '42501';
  end if;
  if v_project.status <> 'verification_requested' or p_expected_round is distinct from v_project.verification_round then
    raise exception 'Project has changed' using errcode = 'P2301';
  end if;
  if not exists (
    select 1 from public.project_reviews r
    where r.project_id = p_project_id and r.verification_round = p_expected_round
      and r.decision = 'verify' and r.repository_confirmed and r.reviewer_id <> v_actor
      and private.project_panel_member(v_project, r.reviewer_id, array['technical_lead']::public.app_role[])
  ) then
    raise exception 'Independent technical recommendation required' using errcode = 'P2305';
  end if;
  if p_reason is null or p_reason !~ '[^[:space:]]' or char_length(btrim(p_reason)) > 2000 then
    raise exception 'Verification reason is required' using errcode = '22023';
  end if;

  perform 1 from public.repositories where id = v_project.repository_id and not is_archived and not is_deleted for update;
  if not found or not private.project_evidence_complete(v_project) then
    raise exception 'Project evidence or repository is incomplete' using errcode = 'P2304';
  end if;

  v_activated_at := clock_timestamp();
  if exists (
    select 1 from public.projects p where p.repository_id = v_project.repository_id and p.verified_at is not null
  ) or exists (
    select 1 from public.repository_classifications c where c.repository_id = v_project.repository_id
      and upper_inf(c.effective_period)
      and (c.category = 'verified' or lower(c.effective_period) >= v_activated_at)
  ) then
    raise exception 'Repository already has a verification or pending classification' using errcode = 'P2307';
  end if;

  v_id := private.apply_repository_classification(v_project.repository_id, 'verified', btrim(p_reason), v_activated_at, v_actor);
  update public.projects set status = 'verified', verified_at = v_activated_at where id = p_project_id;
  perform private.record_audit('project.verified', 'projects', p_project_id, v_project.cohort_id, btrim(p_reason), null,
    jsonb_build_object('repository_classification_id', v_id, 'round', p_expected_round));
  return v_id;
end;
$$;

create or replace function public.get_project_review_queue()
returns table (
  id uuid, name text, route public.project_route, status public.project_status, purpose text, license text,
  working_example_url text, contributor_docs_url text, repository_name text,
  verification_round integer, updated_at timestamptz, verified_at timestamptz,
  can_review boolean, can_verify boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.name, p.route, p.status, p.purpose, p.license, p.working_example_url, p.contributor_docs_url,
    repo.full_name, p.verification_round, p.updated_at, p.verified_at,
    p.status = 'verification_requested' and private.project_panel_member(p, (select auth.uid()),
      array['technical_lead']::public.app_role[]) and not exists (
        select 1 from public.project_reviews r where r.project_id = p.id
          and r.verification_round = p.verification_round and r.reviewer_id = (select auth.uid())
      ),
    p.status = 'verification_requested' and exists (
      select 1 from public.project_reviews r
      where r.project_id = p.id and r.verification_round = p.verification_round
        and r.decision = 'verify' and r.repository_confirmed and r.reviewer_id <> (select auth.uid())
        and private.project_panel_member(p, r.reviewer_id, array['technical_lead']::public.app_role[])
    )
  from public.projects p
  left join public.repositories repo on repo.id = p.repository_id
  where p.status in ('verification_requested', 'verified')
    and private.project_panel_member(p, (select auth.uid()), array['technical_lead', 'verification_lead']::public.app_role[])
  order by (p.status = 'verification_requested') desc, p.updated_at desc, p.id;
$$;
