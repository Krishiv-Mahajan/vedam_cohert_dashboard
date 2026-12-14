-- Records the programme council's decisions of 14 December 2026.
--
-- Four decisions can be closed through the audited approval path today: the
-- schema only authorises a policy version to resolve D01 and D06 through
-- `contribution_awards`, D07 through `consent`, and D12 through `graduate_terms`
-- (see 20261118190000_policy_versions_hardening.sql). Those four are approved
-- here, through public.approve_policy_version, so the approval is stamped with
-- the approver, the time, and an audit event.
--
-- The other eight decisions have no authoritative policy association in the
-- repository contracts. They are recorded here as draft policy versions carrying
-- the council's words, so nothing is lost, but they stay open: approving them
-- would need a schema change that establishes the association, which is the
-- module owner's decision, not this migration's.
--
-- The approver is Krishiv Mahajan (governance). The drafter must be a different
-- profile. Both ids are supplied by whoever applies this migration, in the same
-- session:
--
--   set vedam.decisions_drafted_by = '<profile uuid>';
--   set vedam.decisions_approved_by = '<krishiv profile uuid>';
--
-- The migration refuses to run without them and never writes an approval
-- itself.

do $$
declare
  v_drafter uuid := nullif(current_setting('vedam.decisions_drafted_by', true), '')::uuid;
  v_approver uuid := nullif(current_setting('vedam.decisions_approved_by', true), '')::uuid;
  v_awards uuid;
  v_consent uuid;
  v_graduate uuid;
  v_version uuid;
begin
  if v_drafter is null or v_approver is null then
    raise exception 'Set vedam.decisions_drafted_by and vedam.decisions_approved_by before applying this migration';
  end if;

  if v_drafter = v_approver then
    raise exception 'The drafter and the approver must be different profiles';
  end if;

  if not exists (
    select 1 from public.role_grants
    where user_id = v_approver and role = 'governance' and status = 'active'
      and scope_type = 'global'
  ) then
    raise exception 'The approver % does not hold an active global governance grant', v_approver;
  end if;

  -- ---------------------------------------------------------------- D01 + D06
  insert into public.policies (key, title, description, created_by)
  values (
    'contribution_awards',
    'Contribution awards',
    'XP and VC awarded for verified contributions, including the first-merge bonus.',
    v_drafter
  )
  on conflict (key) do update set title = excluded.title
  returning id into v_awards;

  insert into public.policy_versions (policy_id, version_number, status, config, public_summary, drafted_by)
  values (
    v_awards,
    1,
    'draft',
    jsonb_build_object(
      'decided_on', '2026-12-14',
      'decided_by', 'Krishiv Mahajan',
      'tiers', jsonb_build_object('B1', jsonb_build_object('xp', 150)),
      'first_merge_bonus', jsonb_build_object(
        'vc', 50,
        'once_per_member', true,
        'primary_author_only', true,
        'coauthors_eligible', false
      ),
      'decision_text', 'Set B1 at 150 XP from the approved policy''s effective date. Preserve awards already issued. Award 50 VC once per member on their first qualifying PR as primary author. Coauthors can share the underlying award and still qualify for their own first-merge bonus later.'
    ),
    'B1 at 150 XP; 50 VC first-merge bonus once per member as primary author, coauthors not eligible for the bonus.',
    v_drafter
  )
  on conflict (policy_id, version_number) do nothing
  returning id into v_version;

  if v_version is not null then
    perform set_config('request.jwt.claim.sub', v_approver::text, true);
    perform public.approve_policy_version(v_version, now(), array['D01', 'D06']);
  end if;

  -- --------------------------------------------------------------------- D07
  insert into public.policies (key, title, description, created_by)
  values ('consent', 'Consent and data retention', 'Public consent, retention and confidential case access.', v_drafter)
  on conflict (key) do update set title = excluded.title
  returning id into v_consent;

  insert into public.policy_versions (policy_id, version_number, status, config, public_summary, drafted_by)
  values (
    v_consent,
    1,
    'draft',
    jsonb_build_object(
      'decided_on', '2026-12-14',
      'decided_by', 'Krishiv Mahajan',
      'consent', jsonb_build_object('mode', 'opt_in_per_item', 'withdrawal', 'removes_public_access'),
      'retention', jsonb_build_object('private_evidence_months_after_programme', 24, 'export_expiry_days', 30),
      'confidential_access', 'authorized staff assigned to the case or its oversight',
      'decision_text', 'Require opt-in per portfolio item and remove public access when consent is withdrawn. Keep private evidence for the programme plus 24 months and expire generated exports 30 days after creation. Limit confidential case access to authorized staff assigned to the case or its oversight.'
    ),
    'Opt-in per item, withdrawal removes public access; evidence kept 24 months past the programme; exports expire after 30 days.',
    v_drafter
  )
  on conflict (policy_id, version_number) do nothing
  returning id into v_version;

  if v_version is not null then
    perform set_config('request.jwt.claim.sub', v_approver::text, true);
    perform public.approve_policy_version(v_version, now(), array['D07']);
  end if;

  -- --------------------------------------------------------------------- D12
  insert into public.policies (key, title, description, created_by)
  values ('graduate_terms', 'Graduate and exit terms', 'Benefit eligibility and redemption windows after graduation or early exit.', v_drafter)
  on conflict (key) do update set title = excluded.title
  returning id into v_graduate;

  insert into public.policy_versions (policy_id, version_number, status, config, public_summary, drafted_by)
  values (
    v_graduate,
    1,
    'draft',
    jsonb_build_object(
      'decided_on', '2026-12-14',
      'decided_by', 'Krishiv Mahajan',
      'benefit_eligibility_months', 12,
      'redemption_window_days', 90,
      'early_exit', jsonb_build_object('end_new_eligibility', true, 'redemption_window_days', 90),
      'directory_opt_in', true,
      'decision_text', 'Give graduates 12 months of benefit eligibility, then 90 days to redeem benefits already earned. For early exits, end new benefit eligibility when membership ends and give the member 90 days to redeem benefits already earned. Keep the alumni directory separately opt-in.'
    ),
    '12 months of eligibility, 90 days to redeem; early exit ends new eligibility with the same 90-day window; directory opt-in is separate.',
    v_drafter
  )
  on conflict (policy_id, version_number) do nothing
  returning id into v_version;

  if v_version is not null then
    perform set_config('request.jwt.claim.sub', v_approver::text, true);
    perform public.approve_policy_version(v_version, now(), array['D12']);
  end if;

  perform set_config('request.jwt.claim.sub', '', true);

  -- ------------------------------------- recorded, but not approvable today
  -- These eight have no policy association in the repository contracts, so a
  -- draft carries the council's words and the decision stays open. The four
  -- that are fully settled (D02, D05, D08, D11) are keyed with the names the
  -- guards read, so the follow-up that adds the associations can approve these
  -- same drafts without a rename. The four still partly open keep provisional
  -- keys: nothing reads them, and they must not be approvable yet.
  insert into public.policies (key, title, description, created_by)
  select key, title, 'Recorded from the programme council decision of 14 December 2026.', v_drafter
  from (values
    ('inventory_planning', 'Opening merchandise quantities'),
    ('d03_cohort_start_timezone', 'Cohort start and timezone'),
    ('d04_approver_roster', 'Approver roster and scope'),
    ('reservation_terms', 'Reservation expiry and collection'),
    ('github_access', 'Authentication and GitHub access'),
    ('d09_notification_channels', 'Notification channels'),
    ('d10_pilot_scale', 'Pilot scale and service targets'),
    ('repository_eligibility', 'Repository eligibility revocation')
  ) as p(key, title)
  on conflict (key) do nothing;

  insert into public.policy_versions (policy_id, version_number, status, config, public_summary, drafted_by)
  select p.id, 1, 'draft',
    jsonb_build_object('decided_on', '2026-12-14', 'decided_by', 'Krishiv Mahajan',
      'decision_text', d.text, 'deferred', d.deferred),
    left(d.text, 200), v_drafter
  from (values
    ('inventory_planning', 'Import proposed quantities as planning stock. Units become redeemable only after physical receipt and independent QC. Use the confirmed quantities.', null),
    ('d03_cohort_start_timezone', 'Use Asia/Kolkata as the programme timezone.', 'Start date to be confirmed separately; calendar publication stays blocked until then.'),
    ('d04_approver_roster', 'Use named, scoped grants for operating owners, independent reviewers, the appeals panel, and grant approvers.', 'Roster and scopes to be confirmed before privileged workflows go live.'),
    ('reservation_terms', 'Give students 7 calendar days to collect a reserved reward. Allow cancellation until collection. Release the stock and VC hold on cancellation or expiry, and debit VC only after confirmed collection. Allow size exchanges at pickup if the replacement size is available.', null),
    ('github_access', 'Keep Google sign-in for approved pilot accounts. Students click Connect GitHub once and authorize Vedam on GitHub. Exchange the code server-side, save their immutable GitHub user ID, and discard the student token after verifying ownership. For F12, read PRs and issues from eligible public repos through GitHub''s API. Students can submit work from new public repos without reconnecting or approving each repo.', 'A private-repo requirement is a separate access decision and stays with the programme owner.'),
    ('d09_notification_channels', 'Use the in-app inbox only for the pilot.', 'External reminders to be decided after seeing how students use the inbox.'),
    ('d10_pilot_scale', 'Test with 100 students, 10 mentors, and 20 concurrently active users.', 'Expected usage and service targets to be confirmed before launch.'),
    ('repository_eligibility', 'Judge eligibility as of the PR''s merge date, even if it''s reviewed after revocation. Preserve existing awards and use the formal correction process when an integrity finding warrants it.', null)
  ) as d(key, text, deferred)
  join public.policies p on p.key = d.key
  on conflict (policy_id, version_number) do nothing;
end $$;
