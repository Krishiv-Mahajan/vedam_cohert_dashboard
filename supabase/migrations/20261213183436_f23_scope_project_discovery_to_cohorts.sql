-- The cohort discovery policy is separate from project-member and scoped staff reads.
alter policy "projects: members see listed and verified projects"
on public.projects
using (
  status in ('listed', 'verification_requested', 'verified')
  and private.is_cohort_member(cohort_id)
);

comment on function public.verify_project(uuid, text, timestamptz) is
  'Compatibility entry point for round-zero requests. Delegates authorization, independence and eligibility checks to approve_project_verification. Activation is recorded at approval.';
