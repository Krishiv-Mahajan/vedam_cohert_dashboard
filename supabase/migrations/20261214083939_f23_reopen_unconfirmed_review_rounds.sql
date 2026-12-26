-- Preserve legacy recommendations and give the same reviewer a fresh round
-- in which to explicitly confirm the project-to-repository association.
create function private.reopen_unconfirmed_project_review_rounds()
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_project_id uuid;
  v_project public.projects;
begin
  for v_project_id in
    select p.id from public.projects p
    where p.status = 'verification_requested'
      and exists (
        select 1 from public.project_reviews r
        where r.project_id = p.id and r.verification_round = p.verification_round
          and r.decision = 'verify' and not r.repository_confirmed
      )
    order by p.id
  loop
    -- Review and approval lock this same row. Recheck the current round after
    -- obtaining the lock so an in-flight confirmation can finish safely.
    perform 1 from public.projects where id = v_project_id for update;

    update public.projects p
      set verification_round = p.verification_round + 1
      where p.id = v_project_id and p.status = 'verification_requested'
        and exists (
          select 1 from public.project_reviews r
          where r.project_id = p.id and r.verification_round = p.verification_round
            and r.decision = 'verify' and not r.repository_confirmed
        )
        and not exists (
          select 1 from public.project_reviews r
          where r.project_id = p.id and r.verification_round = p.verification_round
            and r.decision = 'verify' and r.repository_confirmed
        )
      returning p.* into v_project;

    if found then
      perform private.record_audit(
        'project.verification.round_reopened', 'projects', v_project.id, v_project.cohort_id,
        'Legacy recommendation requires explicit repository confirmation', null,
        jsonb_build_object('previous_round', v_project.verification_round - 1,
                           'round', v_project.verification_round)
      );
    end if;
  end loop;
end;
$$;

revoke all on function private.reopen_unconfirmed_project_review_rounds()
  from public, anon, authenticated, service_role;

select private.reopen_unconfirmed_project_review_rounds();
