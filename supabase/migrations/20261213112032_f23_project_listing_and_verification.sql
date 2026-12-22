-- Student submissions do not reserve a repository or change its eligibility.
-- The independent panel is the only route to an authoritative project link.
drop index public.projects_repository_idx;
create unique index projects_verified_repository_idx on public.projects (repository_id)
  where verified_at is not null;
create index projects_repository_lookup_idx on public.projects (repository_id)
  where repository_id is not null;

alter table public.projects add column verification_round integer not null default 0;

create function private.advance_project_version()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := greatest(clock_timestamp(), old.updated_at + interval '1 microsecond');
  return new;
end;
$$;

drop trigger projects_set_updated_at on public.projects;
create trigger projects_set_updated_at before update on public.projects
for each row execute function private.advance_project_version();
alter table public.project_reviews add column verification_round integer not null default 0;
create unique index project_reviews_round_reviewer_idx
  on public.project_reviews (project_id, verification_round, reviewer_id)
  where verification_round > 0;

revoke insert on public.project_reviews from public, anon, authenticated;
drop policy "project reviews: technical leads review" on public.project_reviews;

create function private.project_panel_member(
  p_project public.projects,
  p_actor uuid,
  p_roles public.app_role[]
)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_actor is not null
    and private.user_has_role(p_actor, p_roles, p_project.cohort_id, null, null, null,
                              p_project.repository_id, p_project.id)
    and not private.is_conflicted(p_actor, p_project.created_by, p_project.repository_id, p_project.id)
    and not exists (
      select 1 from public.project_members m
      where m.project_id = p_project.id and m.user_id = p_actor
    );
$$;

create function private.project_evidence_complete(p_project public.projects)
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(
    p_project.purpose ~ '[^[:space:]]' and p_project.license ~ '[^[:space:]]'
    and p_project.working_example_url ~* '^https?://[[:alnum:]][[:alnum:].-]*(:[0-9]+)?([/?#][^[:space:][:cntrl:]]*)?$'
    and p_project.contributor_docs_url ~* '^https?://[[:alnum:]][[:alnum:].-]*(:[0-9]+)?([/?#][^[:space:][:cntrl:]]*)?$'
    and exists (
      select 1 from public.repositories r
      where r.id = p_project.repository_id and not r.is_archived and not r.is_deleted
    ), false
  );
$$;

create function public.transition_project(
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
    if exists (
      select 1 from public.repository_classifications c
      where c.repository_id = v_project.repository_id and c.category = 'verified' and upper_inf(c.effective_period)
    ) then
      raise exception 'Repository already has a verification or pending classification' using errcode = 'P2307';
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

create or replace function private.guard_project_review()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
begin
  select * into v_project from public.projects where id = new.project_id;
  if new.reviewer_id is distinct from (select auth.uid())
     or not private.project_panel_member(v_project, new.reviewer_id, array['technical_lead']::public.app_role[]) then
    raise exception 'Project requires an independent technical lead' using errcode = '42501';
  end if;
  if v_project.status is distinct from 'verification_requested' or new.verification_round <> v_project.verification_round then
    raise exception 'Project has changed' using errcode = 'P2301';
  end if;
  return new;
end;
$$;

create function public.review_project(
  p_project_id uuid, p_expected_round integer, p_decision public.project_review_decision, p_notes text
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

  insert into public.project_reviews (project_id, reviewer_id, decision, notes, verification_round)
  values (p_project_id, v_actor, p_decision, btrim(p_notes), p_expected_round)
  returning id into v_review_id;

  if p_decision in ('request_changes', 'decline') then
    update public.projects set status = 'incubating', listed_at = null where id = p_project_id;
  end if;
  perform private.record_audit('project.review.recorded', 'projects', p_project_id, v_project.cohort_id, null, null,
    jsonb_build_object('review_id', v_review_id, 'decision', p_decision, 'round', p_expected_round));
  return v_review_id;
end;
$$;

-- Serialize F11/F23 classification changes through the repository row. F23 owns
-- the eligibility timeline once a project has been independently verified.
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
      and (p.verified_at is not null or (p_category = 'verified' and p.status in ('listed', 'verification_requested')))
  ) then
    raise exception 'Use the student project verification workflow for this repository' using errcode = 'P2307';
  end if;
  return private.apply_repository_classification(
    p_repository_id, p_category, p_reason, p_effective_from, v_actor, p_policy_version_id
  );
end;
$$;

-- Preserve the original command signature. New clients supply the round that
-- the approver actually saw via the four-argument variant.
create function public.approve_project_verification(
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
      and r.decision = 'verify' and r.reviewer_id <> v_actor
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

create or replace function public.verify_project(
  p_project_id uuid, p_reason text, p_effective_from timestamptz default now()
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if p_effective_from is distinct from transaction_timestamp() then
    raise exception 'Project verification takes effect at approval' using errcode = '22023';
  end if;
  -- Previously requested projects have round zero. Later rounds require the explicit round argument.
  return public.approve_project_verification(p_project_id, p_reason, 0);
end;
$$;

create function public.revoke_project(
  p_project_id uuid, p_expected_updated_at timestamptz, p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project public.projects;
  v_actor uuid := (select auth.uid());
  v_revoked_at timestamptz;
  v_replacement_id uuid;
begin
  select * into v_project from public.projects where id = p_project_id for update;
  if not found or not private.project_panel_member(v_project, v_actor,
       array['technical_lead', 'verification_lead']::public.app_role[]) then
    raise exception 'Project is unavailable' using errcode = '42501';
  end if;
  if v_project.status <> 'verified' or p_expected_updated_at is distinct from v_project.updated_at then
    raise exception 'Project has changed' using errcode = 'P2301';
  end if;
  if p_reason is null or p_reason !~ '[^[:space:]]' or char_length(btrim(p_reason)) > 2000 then
    raise exception 'Revocation reason is required' using errcode = '22023';
  end if;

  perform 1 from public.repositories where id = v_project.repository_id for update;
  v_revoked_at := clock_timestamp();
  if not exists (
    select 1 from public.repository_classifications c where c.repository_id = v_project.repository_id
      and c.category = 'verified' and upper_inf(c.effective_period) and lower(c.effective_period) = v_project.verified_at
      and lower(c.effective_period) < v_revoked_at
  ) then
    raise exception 'A matching active verification is required' using errcode = 'P2307';
  end if;

  v_replacement_id := private.apply_repository_classification(
    v_project.repository_id, 'listed', btrim(p_reason), v_revoked_at, v_actor
  );
  update public.projects set status = 'revoked', revoked_at = v_revoked_at where id = p_project_id;
  perform private.record_audit('project.revoked', 'projects', p_project_id, v_project.cohort_id, btrim(p_reason), null,
    jsonb_build_object('repository_classification_id', v_replacement_id));
  return v_replacement_id;
end;
$$;

create function public.get_project_review_queue()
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
        and r.decision = 'verify' and r.reviewer_id <> (select auth.uid())
        and private.project_panel_member(p, r.reviewer_id, array['technical_lead']::public.app_role[])
    )
  from public.projects p
  left join public.repositories repo on repo.id = p.repository_id
  where p.status in ('verification_requested', 'verified')
    and private.project_panel_member(p, (select auth.uid()), array['technical_lead', 'verification_lead']::public.app_role[])
  order by (p.status = 'verification_requested') desc, p.updated_at desc, p.id;
$$;

-- An unverified submission naming a repository should not affect scoring
-- permissions. Keep the conflict for the approved project, including history.
create or replace function private.is_conflicted_for_claim(p_claim_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_claim_party(p_claim_id, p_user_id)
    or exists (
      select 1
      from public.contribution_claims c
      join public.pull_requests pr on pr.id = c.pull_request_id
      where c.id = p_claim_id
        and (
          private.is_conflicted(p_user_id, null, pr.repository_id, null)
          or exists (
            select 1 from public.contribution_claim_authors a
            where a.claim_id = c.id and private.is_conflicted(p_user_id, a.user_id, null, null)
          )
          or exists (
            select 1 from public.projects p
            where p.repository_id = pr.repository_id and p.verified_at is not null
              and (p.created_by = p_user_id or private.is_project_member(p.id, p_user_id))
          )
        )
    );
$$;

revoke all on function private.project_panel_member(public.projects, uuid, public.app_role[]),
  private.project_evidence_complete(public.projects) from public, anon, authenticated;
revoke all on function public.transition_project(uuid, text, timestamptz),
  public.review_project(uuid, integer, public.project_review_decision, text),
  public.approve_project_verification(uuid, text, integer),
  public.verify_project(uuid, text, timestamptz),
  public.revoke_project(uuid, timestamptz, text),
  public.get_project_review_queue() from public, anon, authenticated;
grant execute on function public.transition_project(uuid, text, timestamptz),
  public.review_project(uuid, integer, public.project_review_decision, text),
  public.approve_project_verification(uuid, text, integer),
  public.verify_project(uuid, text, timestamptz),
  public.revoke_project(uuid, timestamptz, text),
  public.get_project_review_queue() to authenticated;
