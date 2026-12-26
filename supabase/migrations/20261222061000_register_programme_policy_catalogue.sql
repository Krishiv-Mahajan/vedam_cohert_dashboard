-- Register only established policy keys. A catalogue entry contains no rule
-- values, effective dates, approvals or decision resolutions.
create function public.register_programme_policy_catalogue()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := private.require_role(array['governance']::public.app_role[]);
  v_policy record;
  v_count integer := 0;
begin
  for v_policy in
    insert into public.policies(key, title, description, created_by)
    values
      ('contribution_awards', 'Contribution awards', 'XP, VC and first-merge bonus terms.', v_actor),
      ('consent', 'Consent and data retention', 'Portfolio consent, retention and confidential case access.', v_actor),
      ('graduate_terms', 'Graduate and exit terms', 'Benefit eligibility and redemption after membership ends.', v_actor),
      ('inventory_planning', 'Opening merchandise quantities', 'Planning stock and independent receiving quality checks.', v_actor),
      ('reservation_terms', 'Reservation expiry and collection', 'Collection windows, cancellation and fulfillment.', v_actor),
      ('github_access', 'Authentication and GitHub access', 'GitHub account connection and token handling.', v_actor),
      ('repository_eligibility', 'Repository eligibility revocation', 'Eligibility at the contribution merge date.', v_actor),
      ('quality_rubric', 'Contribution quality rubric', 'Review criteria and pass threshold.', v_actor),
      ('issue_claims', 'Issue claims policy', 'Duration of learner local work intent.', v_actor)
    on conflict (key) do nothing
    returning id, key
  loop
    perform private.record_audit('policy.catalogue_registered', 'policies', v_policy.id, null, null, null,
      jsonb_build_object('key', v_policy.key));
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;
revoke all on function public.register_programme_policy_catalogue() from public, anon, authenticated, service_role;
grant execute on function public.register_programme_policy_catalogue() to authenticated;
