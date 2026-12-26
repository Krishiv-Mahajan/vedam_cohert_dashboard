-- Register parent policy key 'issue_claims' required by F11 public.claim_issue(...).
-- Intentionally does NOT create or approve any live policy_versions row or
-- hardcode claim_days: governance must draft and approve a value through F32
-- before live claiming is enabled (see GitHub issue #10).
insert into public.policies (key, title, description)
values (
  'issue_claims',
  'Issue Claims Policy',
  'Governs open-source issue claim duration (config.claim_days, positive integer) for F11 local work intent.'
)
on conflict (key) do nothing;
