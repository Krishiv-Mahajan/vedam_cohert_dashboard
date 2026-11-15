# Team development

Four developers share one repo and one schema. Own your feature folder and primary migrations; coordinate anything that crosses wallets, grants, policies, or shared UI.

---

## Ownership boundaries

### Krishiv — Identity, Applications, Onboarding, Programme Administration, Governance, Reporting and Audit

| Feature IDs | Name                                                                        |
| ----------- | --------------------------------------------------------------------------- |
| F02         | Sign in and link an identity                                                |
| F03         | Apply and manage admission                                                  |
| F04         | Complete onboarding and diagnostics                                         |
| F29         | Report programme health                                                     |
| F30         | Configure and run a cohort                                                  |
| F31         | Grant scoped roles and access                                               |
| F32         | Version policies and approvals                                              |
| F33         | Import and reconcile source data _(programme / sheet imports)_              |
| F34         | Inspect the audit trail                                                     |
| F36         | Manage personal and system settings _(system settings + own profile shell)_ |
| F38         | Resolve operational approvals _(governance / cross-cutting approval desk)_  |

| `src/features/`                | Primary DB domains / migrations                                                                                                                                                                                                                                         |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `identity/`, `administration/` | `foundation`, `identity_and_admissions`, `memberships_and_placements` (membership lifecycle), `cohorts_and_tracks` (cohort/calendar), `operations` (`report_exports`, `system_settings`, `approval_*`, programme `import_jobs`), `security_private_execute` stewardship |

Also owns wiring **`src/proxy.ts`** (session refresh) and auth route group `(auth)/`.

---

### Arya — Public Website, Learning, Tracks, Pods, Mentorship, Support and Notifications

| Feature IDs | Name                                |
| ----------- | ----------------------------------- |
| F01         | Explore the programme               |
| F05         | Follow the roadmap and sessions     |
| F06         | Publish clear daily missions        |
| F07         | Submit and review learning evidence |
| F08         | Choose a track and form a pod       |
| F09         | Work with the pod                   |
| F10         | Request help and accommodations     |
| F22         | Run sessions and speaker logistics  |
| F27         | Receive useful notifications        |
| F28         | Publish public and cohort content   |

| `src/features/`            | Primary DB domains / migrations                                                                                                                                                                                                                                                         |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `learning/`, `mentorship/` | `learning`, `pods_mentorship_support`, `cohorts_and_tracks` (tracks/phases UX), `memberships_and_placements` (trials/preferences/placement UX for F08), `operations` (`notifications*`, `content_*`), storage buckets `learning-evidence`, `content-attachments`, `support-attachments` |
| `app/(public)/`            | Public pages for F01 / F28                                                                                                                                                                                                                                                              |

---

### Dev — GitHub Integration, Open Source Contributions, Verification, Scoring, Appeals and Recognition

| Feature IDs | Name                                    |
| ----------- | --------------------------------------- |
| F11         | Find suitable issues                    |
| F12         | Track GitHub contributions              |
| F13         | Run the contribution verification queue |
| F14         | Score quality and approve a tier        |
| F15         | Issue and correct contribution awards   |
| F16         | Appeal a contribution decision          |
| F26         | Recognize verified contributions        |

| `src/features/`  | Primary DB domains / migrations                                                                                                                                                                                                                                                                |
| ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contributions/` | `github_contributions`, `verification_scoring_appeals`, award **issuance/correction RPCs** in `wallets_rewards_inventory` (`finalize_contribution_claim`, `correct_contribution_award`, …), recognition tables in `portfolio_recognition_alumni` (`recognition_*`), storage/webhooks as needed |

---

### Anuruddha — Wallets, Rewards, Inventory, Procurement, Projects, Assessments and Graduation

| Feature IDs | Name                                 |
| ----------- | ------------------------------------ |
| F17         | Understand the wallet                |
| F18         | Browse confirmed rewards             |
| F19         | Reserve and fulfill a reward         |
| F20         | Receive and reconcile inventory      |
| F21         | Manage budgets and procurement       |
| F23         | Incubate and verify student projects |
| F24         | Assess milestones and capstones      |
| F25         | Build a private and public portfolio |
| F35         | Continue after graduation            |
| F37         | Activate future benefits             |

| `src/features/`                                                | Primary DB domains / migrations                                                                                                                                                                                                             |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rewards/`, `projects/`, `portfolio/` _(pending confirmation)_ | `wallets_rewards_inventory` (wallet UX, catalogue, stock, reservations), `projects_assessments_graduation`, `operations` (`budget_lines`, `quotes`, `expenditures`), `portfolio_recognition_alumni` (portfolios / alumni), graduation ↔ D12 |

---

## Shared dependencies

| Shared asset                            | Why it is shared                            | Who leads changes                                                    |
| --------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------- |
| `role_grants`, `policies`, D01–D12      | Every privileged feature depends on them    | Krishiv                                                              |
| `cohort_memberships` / placements       | Learning, pods, claims, graduation          | Krishiv schema; Arya F08 UX; others read                             |
| `contribution_awards` → XP/VC           | Dev issues; Anuruddha owns wallet/redeem UX | Dual — RPC ownership Dev, ledger UX Anuruddha                        |
| `operations.approval_*`                 | Governance + procurement + offer terms      | Krishiv desk; Anuruddha finance flows                                |
| `notifications`                         | Emitted by many domains                     | Arya owns inbox/preferences; emitters coordinate payload shape       |
| `src/components/ui`, `layout`, `shared` | Cross-app UI                                | Propose in PR; no silent drive-by refactors                          |
| `src/lib/supabase/*`, `config/env.ts`   | All modules                                 | Krishiv / pair review                                                |
| Storage buckets                         | Evidence, avatars, support, content         | Domain owner of the feature; path conventions in `storage` migration |
| Generated `src/types/database.ts`       | Regenerated after migrations                | Author of the migration runs `npm run db:types`                      |

---

## Decisions that require confirmation

Do **not** assume these are settled:

1. **`src/features/portfolio/`** — F25 (Anuruddha) vs F26 recognition (Dev). Propose: Anuruddha owns portfolio CRUD/publication UX; Dev owns recognition periods/leaderboard and write APIs that only attach **verified** contribution artifacts.
2. **F04 diagnostics** — Krishiv onboarding vs Arya learning (`diagnostic_attempts`, `pathway_assignments`). Propose: Krishiv owns onboarding flow; Arya owns diagnostic content/rubric aligned with missions.
3. **F08 vs programme admin** — Who may call `place_in_track` / `assign_pod` from the UI (curriculum lead tooling under Krishiv vs mentor tooling under Arya)?
4. **F33 imports** — Programme sheet imports (Krishiv) vs GitHub reconcile (Dev). Keep separate `import_jobs` kinds and owners.
5. **F36** — Personal settings (every feature’s small surfaces) vs `system_settings` (Krishiv only).
6. **F38 vs F21** — Shared approval inbox (Krishiv) vs procurement-specific queues (Anuruddha).
7. **Validation library** — Zod (or other) for API/actions — team pick before the first large form lands.
8. **Local Supabase vs shared remote for day-to-day** — Onboarding doc assumes **local** `supabase start`. Confirm whether a shared non-production project is used for integration demos only.

---

## Git branch and PR workflow

1. `git checkout main && git pull`
2. Branch: `feature/<module>-<short-description>` or `fix/...`  
   Examples: `feature/learning-mission-submit`, `fix/contributions-claim-rls`
3. Keep commits focused; one migration concern per PR when possible.
4. Before push: `npm run check` and `npm run build`. If SQL changed: `npm run db:reset && npm run db:test && npm run db:types`.
5. Open PR → `main`; request **at least one** review (prefer a different owner for shared/schema PRs).
6. Never commit `.env.local`, keys, or production dumps.

---

## Migration coordination

- Announce in the team channel before starting a migration that touches **foundation**, **memberships**, **wallets**, or **operations**.
- Rebase / order migrations by timestamp; if two land the same day, talk before both push.
- After merge of a schema PR, every developer runs `npm run db:reset && npm run db:types` locally.
- **Forbidden:** `grant execute on all functions in schema private to authenticated` (see [`DATABASE_GUIDE.md`](DATABASE_GUIDE.md)).
- Remote apply (`supabase db push`) only with team agreement; use `--dry-run` first.

---

## Shared component conventions

- Add shadcn primitives with `npx shadcn@latest add <component>` into `src/components/ui/`.
- App chrome (nav, shell) → `components/layout`.
- Cross-feature widgets → `components/shared` only after a short design note in the PR.
- Feature-specific UI stays under `src/features/<module>/components`.
- Use `cn()` from `@/lib/utils`. Follow existing Tailwind tokens in `globals.css`.

---

## Code review expectations

Reviewers check:

- [ ] Changes stay in the owner’s module unless the PR description lists shared touch points
- [ ] No service-role use without a justified integration path
- [ ] Privileged writes go through RPCs; no “act as” user ids
- [ ] New/changed SQL includes pgTAP coverage for deny + allow paths
- [ ] `npm run check` / DB tests reported as actually run
- [ ] Types regenerated if schema changed
- [ ] No secrets; no production credentials in docs or scripts
- [ ] Unresolved Dxx not hard-coded around

Authors: keep PRs reviewable; link Feature IDs (Fxx) and decision IDs (Dxx) in the description.

---

## Integration and conflict resolution

| Conflict                           | Resolution path                                                                                                                               |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Two migrations edit the same table | Stop; merge intent into one migration PR owned by the table’s primary owner                                                                   |
| Award RPC vs wallet UX             | Dev owns issuance SQL; Anuruddha consumes ledger reads / redemption; joint review                                                             |
| Notification spam / shape          | Arya defines recipient + template contract; emitters open a small PR to mentorship/notifications helpers                                      |
| RLS recursion / policy fight       | Pair with Krishiv; add a `private.*` predicate + test; never disable RLS                                                                      |
| Product ambiguity                  | Re-read Feature Book; if still unclear, log under “Decisions that require confirmation” and ask programme owner — do not invent policy values |

Release order from the Feature Book still applies: identity/roles/policies → learning/support → contributions/wallets → redemption → projects/graduation.
