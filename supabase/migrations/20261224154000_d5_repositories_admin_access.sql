-- Fix D5 (#212): Allow platform_admin and governance to govern repositories
-- (classify_repository and curated_issues management) alongside technical_lead,
-- verification_lead, and track_lead.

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
    array['platform_admin', 'governance', 'technical_lead', 'verification_lead']::public.app_role[],
    null, null, null, null, p_repository_id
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

drop policy if exists "curated issues: curators manage" on public.curated_issues;
create policy "curated issues: curators manage"
on public.curated_issues for all to authenticated
using (
  private.has_role(
    array['platform_admin', 'governance', 'track_lead', 'technical_lead']::public.app_role[],
    null, track_id, null, null, repository_id
  )
)
with check (
  private.has_role(
    array['platform_admin', 'governance', 'track_lead', 'technical_lead']::public.app_role[],
    null, track_id, null, null, repository_id
  )
);
