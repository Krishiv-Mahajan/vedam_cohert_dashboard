-- Records the programme council's decisions of 14 December 2026 as draft policy
-- versions, and nothing else.
--
-- No approval happens in this migration. Approving a version is a governance
-- action that belongs to a signed-in governance user through the audited
-- workflow (public.approve_policy_version, the policy screen), which stamps the
-- approver, the time and the audit event. A migration cannot do that safely: a
-- clean database has no profiles, no session identity and no approver, so
-- approving here either fails the reset or records an approval nobody made.
--
-- On a clean reset this migration writes nothing: it needs one profile id to
-- attribute the drafts to, and without it it skips with a notice instead of
-- failing. Supply it in the session that applies it:
--
--   set vedam.decisions_drafted_by = '<profile uuid>';
--
-- The drafts then wait for the governance screen. D01, D06, D07 and D12 are
-- fully settled and carry complete configs, so a governance user can approve
-- them as they are. D02, D05, D08 and D11 are keyed with the names the guards
-- read and are approved once the association migration is in. D03, D04, D09 and
-- D10 keep provisional keys and stay unapprovable because their answers defer
-- the substance.
--
-- The awards draft carries the whole approved tier table forward and changes
-- only B1 XP. Approving a partial table would leave tiers.B1.vc unset, and the
-- award command reads XP and VC together, so B1 issuance would stay blocked.

do $$
declare
  v_drafter uuid := nullif(current_setting('vedam.decisions_drafted_by', true), '')::uuid;
  v_awards uuid;
  v_consent uuid;
  v_graduate uuid;
  v_existing jsonb;
  v_tiers jsonb;
  v_config jsonb;
begin
  if v_drafter is null then
    raise notice 'Skipped the 14 December decisions: set vedam.decisions_drafted_by to a profile id to record them.';
    return;
  end if;

  if not exists (select 1 from public.profiles where id = v_drafter) then
    raise notice 'Skipped the 14 December decisions: profile % does not exist.', v_drafter;
    return;
  end if;

  -- ---------------------------------------------------------------- D01 + D06
  select v.config into v_existing
  from public.policy_versions v
  join public.policies p on p.id = v.policy_id
  where p.key = 'contribution_awards' and v.status = 'approved'
  order by v.approved_at desc nulls last
  limit 1;

  v_tiers := coalesce(v_existing -> 'tiers', '{}'::jsonb);
  v_tiers := jsonb_set(
    v_tiers,
    '{B1}',
    coalesce(v_tiers -> 'B1', '{}'::jsonb) || jsonb_build_object('xp', 150),
    true
  );

  v_config := coalesce(v_existing, '{}'::jsonb)
    || jsonb_build_object('decided_on', '2026-12-14', 'decided_by', 'Krishiv Mahajan')
    || jsonb_build_object('tiers', v_tiers)
    || jsonb_build_object(
      'first_merge_bonus',
      coalesce(v_existing -> 'first_merge_bonus', '{}'::jsonb) || jsonb_build_object(
        'vc', coalesce((v_existing #>> '{first_merge_bonus,vc}')::integer, 50),
        'once_per_member', true,
        'primary_author_only', true,
        'coauthors_eligible', false
      )
    )
    || jsonb_build_object(
      'decision_text',
      'Set B1 at 150 XP from the approved policy''s effective date. Preserve awards already issued. Award 50 VC once per member on their first qualifying PR as primary author. Coauthors can share the underlying award and still qualify for their own first-merge bonus later.'
    );

  if (v_config #>> '{tiers,B1,vc}') is null then
    raise notice 'The awards draft carries no B1 VC value: B1 issuance stays blocked until the tier table supplies it.';
  end if;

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
    (select coalesce(max(version_number), 0) + 1 from public.policy_versions where policy_id = v_awards),
    'draft',
    v_config,
    'B1 at 150 XP; 50 VC first-merge bonus once per member as primary author, coauthors not eligible for the bonus.',
    v_drafter
  );

  -- --------------------------------------------------------------------- D07
  insert into public.policies (key, title, description, created_by)
  values ('consent', 'Consent and data retention', 'Public consent, retention and confidential case access.', v_drafter)
  on conflict (key) do update set title = excluded.title
  returning id into v_consent;

  insert into public.policy_versions (policy_id, version_number, status, config, public_summary, drafted_by)
  values (
    v_consent,
    (select coalesce(max(version_number), 0) + 1 from public.policy_versions where policy_id = v_consent),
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
  );

  -- --------------------------------------------------------------------- D12
  insert into public.policies (key, title, description, created_by)
  values ('graduate_terms', 'Graduate and exit terms', 'Benefit eligibility and redemption windows after graduation or early exit.', v_drafter)
  on conflict (key) do update set title = excluded.title
  returning id into v_graduate;

  insert into public.policy_versions (policy_id, version_number, status, config, public_summary, drafted_by)
  values (
    v_graduate,
    (select coalesce(max(version_number), 0) + 1 from public.policy_versions where policy_id = v_graduate),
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
  );

  -- ------------------------------------- recorded, but not approvable today
  -- The four that are fully settled (D02, D05, D08, D11) are keyed with the
  -- names the guards read, so the follow-up that adds the associations can
  -- approve these same drafts without a rename. The four still partly open keep
  -- provisional keys: nothing reads them, and they must not be approvable yet.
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
  select p.id,
    (select coalesce(max(version_number), 0) + 1 from public.policy_versions where policy_id = p.id),
    'draft',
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
  join public.policies p on p.key = d.key;
end $$;
