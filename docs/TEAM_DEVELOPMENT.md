# Team development

Four developers share one repo and one schema. Own your feature folders and primary migrations; coordinate anything that crosses wallets, grants, policies, shared UI, or another owner's authoritative data.

Requirements authority: [`featureBook.md`](featureBook.md). Schema authority: `supabase/migrations/`. Setup: [`TEAM_ONBOARDING.md`](TEAM_ONBOARDING.md). Git branching and PRs: [`GIT_WORKFLOW.md`](GIT_WORKFLOW.md).

---

## Module ownership matrix

Do **not** redistribute these modules.

| Module | Name                                                      | Features      | Owner                  | `src/features/` / routes                                         | Primary DB domains                                                                                                                                                                                                                    |
| ------ | --------------------------------------------------------- | ------------- | ---------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1      | Public Website                                            | F01, F28      | **Arya**               | `app/(public)/`, `learning/` (content surfaces as needed)        | `operations` (`content_*`)                                                                                                                                                                                                            |
| 2      | Identity, Applications and Onboarding                     | F02–F04       | **Krishiv**            | `identity/`, `(auth)/`, `src/proxy.ts`                           | `foundation`, `identity_and_admissions`, onboarding parts of `memberships_and_placements` / `learning` (`diagnostic_attempts` for onboarding)                                                                                         |
| 3      | Learning                                                  | F05–F07, F22  | **Arya**               | `learning/`                                                      | `learning` (sessions, missions, submissions, mission diagnostics)                                                                                                                                                                     |
| 4      | Tracks, Pods, Mentorship and Support                      | F08–F10       | **Arya**               | `mentorship/`, learning/placement UX                             | `pods_mentorship_support`, tracks UX in `cohorts_and_tracks`, placement UX over Krishiv-owned membership data                                                                                                                         |
| 5      | Open Source Discovery, Contributions and Verification     | F11–F16       | **Dev**                | `contributions/`                                                 | `github_contributions`, `verification_scoring_appeals`, award issuance/correction RPCs in `wallets_rewards_inventory`                                                                                                                 |
| 6      | Wallets, Rewards, Inventory and Procurement               | F17–F21, F37  | **Anuruddha**          | `rewards/`                                                       | `wallets_rewards_inventory` (wallet UX, catalogue, stock, reservations), `operations` (`budget_lines`, `quotes`, `expenditures`); procurement integrates with Krishiv's approval framework                                            |
| 7      | Projects, Milestones, Capstones and Graduation            | F23–F24       | **Anuruddha**          | `projects/`                                                      | `projects_assessments_graduation` (graduation ↔ D12)                                                                                                                                                                                  |
| 8      | Portfolio, Recognition and Alumni                         | F25, F26, F35 | **Dev**                | `portfolio/`, recognition surfaces in `contributions/` as needed | `portfolio_recognition_alumni` (`portfolios`, `recognition_*`, `alumni_memberships`)                                                                                                                                                  |
| 9      | Notifications and Settings                                | F27, F36      | **Arya** (user-facing) | `mentorship/` / shared notification helpers; settings UI         | `operations` (`notifications*`, preferences); user preference surfaces of F36                                                                                                                                                         |
| 10     | Programme Administration, Governance, Reporting and Audit | F29–F34, F38  | **Krishiv**            | `administration/`                                                | `cohorts_and_tracks` (cohort/calendar), membership lifecycle, `operations` (`report_exports`, `system_settings`, `approval_*`, programme `import_jobs`), `security_private_execute` stewardship; F36 **system / governance** settings |

### Per-owner feature lists

#### Krishiv — Modules 2 and 10

| Feature IDs | Name                                                                           |
| ----------- | ------------------------------------------------------------------------------ |
| F02         | Sign in and link an identity                                                   |
| F03         | Apply and manage admission                                                     |
| F04         | Complete onboarding and diagnostics _(onboarding + initial skill diagnostics)_ |
| F29         | Report programme health                                                        |
| F30         | Configure and run a cohort                                                     |
| F31         | Grant scoped roles and access                                                  |
| F32         | Version policies and approvals                                                 |
| F33         | Import and reconcile source data _(programme / admissions / cohort imports)_   |
| F34         | Inspect the audit trail                                                        |
| F38         | Resolve operational approvals _(shared operational approval framework)_        |
| F36         | _(system and governance settings only — see ownership decisions)_              |

Also owns wiring **`src/proxy.ts`** (session refresh) and auth route group `(auth)/`.

#### Arya — Modules 1, 3, 4 and 9

| Feature IDs | Name                                                                                      |
| ----------- | ----------------------------------------------------------------------------------------- |
| F01         | Explore the programme                                                                     |
| F05         | Follow the roadmap and sessions                                                           |
| F06         | Publish clear daily missions                                                              |
| F07         | Submit and review learning evidence                                                       |
| F08         | Choose a track and form a pod _(pod / mentor interfaces; see placement split)_            |
| F09         | Work with the pod                                                                         |
| F10         | Request help and accommodations                                                           |
| F22         | Run sessions and speaker logistics                                                        |
| F27         | Receive useful notifications                                                              |
| F28         | Publish public and cohort content                                                         |
| F36         | Manage personal and system settings _(user-facing preferences and notification settings)_ |

#### Dev — Modules 5 and 8

| Feature IDs | Name                                                                          |
| ----------- | ----------------------------------------------------------------------------- |
| F11         | Find suitable issues                                                          |
| F12         | Track GitHub contributions                                                    |
| F13         | Run the contribution verification queue                                       |
| F14         | Score quality and approve a tier                                              |
| F15         | Issue and correct contribution awards                                         |
| F16         | Appeal a contribution decision                                                |
| F25         | Build a private and public portfolio                                          |
| F26         | Recognize verified contributions                                              |
| F35         | Continue after graduation                                                     |
| F33         | _(GitHub repository and contribution imports only — see ownership decisions)_ |

#### Anuruddha — Modules 6 and 7

| Feature IDs | Name                                 |
| ----------- | ------------------------------------ |
| F17         | Understand the wallet                |
| F18         | Browse confirmed rewards             |
| F19         | Reserve and fulfill a reward         |
| F20         | Receive and reconcile inventory      |
| F21         | Manage budgets and procurement       |
| F23         | Incubate and verify student projects |
| F24         | Assess milestones and capstones      |
| F37         | Activate future benefits             |

---

## Confirmed ownership decisions

These eight boundaries are **agreed**. Treat them as authoritative when planning work and reviews. Full cross-module operational lifecycles are documented in [`featureBook.md`](featureBook.md#cross-module-critical-workflows); they represent runtime dependency chains and do not alter module ownership.

### 1. F25 Portfolio and F26 Recognition

- **Dev** owns both under Module 8 (`src/features/portfolio/`).
- **Dev** owns authoritative recognition data (`recognition_*` and related write paths).
- Portfolio publication and consent are **Dev's** responsibility.
- Contribution verification (F11–F16) remains the source of verified artifacts that recognition and portfolio may attach; learning evidence never writes wallet awards.

### 2. F04 Diagnostics

- **Krishiv** owns onboarding and **initial skill diagnostics** (admission → onboarding pathway).
- **Arya** owns **learning progress and mission diagnostics** (missions, submissions, ongoing diagnostic content aligned with the roadmap).
- Coordinate schema touch points on shared diagnostic tables before migrating.

### 3. F08 Placement and Pod workflows

- **Krishiv** owns placement **decisions**, track assignment, and transfers (authoritative membership / placement commands such as programme admin tooling).
- **Arya** owns pod **operations**, mentor tooling, and pod interfaces (F08 UX for pods/trials/preferences, F09–F10).
- Arya reads and presents placement state; Krishiv owns who may call privileged placement RPCs from admin surfaces.

### 4. F33 Imports

- **Krishiv** owns programme, admissions, and cohort imports.
- **Dev** owns GitHub repository and contribution imports.
- Keep separate `import_jobs` kinds and owners; do not merge programme sheet reconcile with GitHub sync into one unowned job type.

### 5. F36 Settings

- **Arya** owns user-facing preferences and notification settings.
- **Krishiv** owns system and governance settings (`system_settings`, platform/admin configuration).
- Feature-specific preference keys still coordinate payload shape with Arya when they emit into the notifications preferences model.

### 6. F38 and F21 Approvals

- **Krishiv** owns the **shared operational approval framework** (`approval_requests` / `approval_decisions`, F38 desk).
- **Anuruddha** owns procurement and inventory workflows (F20–F21, related finance tables).
- Procurement **must integrate** with the shared approval framework — do not invent a parallel approval ledger for quotes/expenditures.

### 7. Validation

- Standardize on **Zod** for client and server input validation.
- Server-side validation and authorization remain **mandatory** even when the client already validated.
- Each module owns its own validation schemas (co-located under that feature); share only deliberately via `components/shared` or a future agreed schema package.
- Zod is the agreed library; **installation and first schemas are a separate implementation task** (do not assume the dependency is already in `package.json`).

### 8. Database environments

| Environment                           | Use                                                      |
| ------------------------------------- | -------------------------------------------------------- |
| **Local Supabase** (`supabase start`) | Default for daily development                            |
| **Shared non-production Supabase**    | Integration testing and demos only                       |
| **Production Supabase**               | Must **not** be used for ordinary development or testing |

Never put production credentials in `.env.local` for day-to-day work. See [`TEAM_ONBOARDING.md`](TEAM_ONBOARDING.md).

---

## Shared dependencies and authoritative data flows

| Shared asset                            | Why it is shared                         | Authoritative owner / flow                                                       |
| --------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------------- |
| `role_grants`, `policies`, D01–D12      | Every privileged feature depends on them | **Krishiv** — others consume; never mock grants to unblock UI                    |
| `cohort_memberships` / placements       | Learning, pods, claims, graduation       | **Krishiv** schema + placement decisions; **Arya** pod/placement UX; others read |
| Onboarding vs mission diagnostics       | Shared diagnostic tables / pathways      | **Krishiv** initial skill diagnostics; **Arya** learning/mission diagnostics     |
| `contribution_awards` → XP/VC           | Awards feed the wallet                   | **Dev** issues/corrects via RPCs; **Anuruddha** ledger read + redeem UX          |
| Recognition → portfolio                 | Verified artifacts and public consent    | **Dev** owns recognition data, portfolio CRUD, publication, and consent          |
| `operations.approval_*`                 | Governance + procurement + offer terms   | **Krishiv** shared framework; **Anuruddha** procurement integrates into it       |
| Programme vs GitHub `import_jobs`       | Different source systems                 | **Krishiv** programme/admissions/cohort; **Dev** GitHub/contribution             |
| `notifications` + user preferences      | Emitted by many domains                  | **Arya** inbox + user prefs; emitters coordinate payload shape                   |
| `system_settings`                       | Platform / governance config             | **Krishiv** only                                                                 |
| `src/components/ui`, `layout`, `shared` | Cross-app UI                             | Propose in PR; no silent drive-by refactors                                      |
| `src/lib/supabase/*`, `config/env.ts`   | All modules                              | **Krishiv** / pair review                                                        |
| Storage buckets                         | Evidence, avatars, support, content      | Domain owner of the feature; path conventions in `storage` migration             |
| Generated `src/types/database.ts`       | Regenerated after migrations             | Author of the migration runs `npm run db:types`                                  |
| Zod schemas                             | Client + server input validation         | Each module owns its schemas; server validation always required                  |

Cross-module schema or shared-file changes require **prior coordination** in the team channel before coding.

---

## Cross-module dependency table

| Consumer work                    | Depends on (blocking)                                     | Owner of dependency                                           | Notes                                                                               |
| -------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Any authenticated dashboard UI   | Session refresh + auth foundation (`proxy.ts`, `(auth)/`) | Krishiv                                                       | Do not mock auth or bypass RLS                                                      |
| Any staff / privileged action    | `role_grants` + membership                                | Krishiv                                                       | Real grants only                                                                    |
| Arya learning / pods             | Cohort membership + placement state                       | Krishiv                                                       | Arya owns pod UX; Krishiv owns placement decisions                                  |
| Arya mission diagnostics         | Onboarding diagnostic handoff (if shared tables)          | Krishiv → Arya                                                | Coordinate schema                                                                   |
| Dev claims / verification        | GitHub link (identity) + membership eligibility           | Krishiv (identity) + Dev (GitHub account link UX in Module 5) | F02 institutional identity vs GitHub linking — coordinate                           |
| Anuruddha wallet balances        | `contribution_awards` / XP–VC postings                    | Dev issuance RPCs                                             | Anuruddha does not invent awards                                                    |
| Anuruddha procurement            | Shared approval framework (F38)                           | Krishiv                                                       | Integrate; no parallel approvals                                                    |
| Dev portfolio publication        | Consented recognition / verified contribution artifacts   | Dev (Modules 5 + 8)                                           | Recognition authoritative under Dev                                                 |
| Arya notifications               | Emitters across modules                                   | Arya contract                                                 | Emitters open small PRs for payload shape                                           |
| Public content (F01/F28)         | Reviewed publish pipeline                                 | Arya                                                          | No private roster/wallet leakage                                                    |
| Graduation / alumni (F24 vs F35) | Assessment records vs alumni continuation                 | Anuruddha (F23–F24) / Dev (F35)                               | Coordinate graduation ↔ alumni handoff; D12 still unresolved for live benefit terms |

**Do not** introduce mock authorization, fake role grants, or bypass database security to unblock frontend work. Build against local Supabase with real RLS and RPCs; coordinate with Krishiv when a grant or membership fixture is required.

---

## First development deliverables

Initial task list per developer. Order within each list is preferred; cross-owner blockers are called out.

### Krishiv

1. Supabase session refresh and authentication foundation (`src/proxy.ts`, `(auth)/`).
2. Eligibility and onboarding flow (F03–F04 entry).
3. Student profile foundation.
4. Role and membership authorization (`role_grants`, membership reads used by all modules).

**Unblocks:** every other developer's authenticated UI and privileged actions.

### Arya

1. Public landing page (F01).
2. Learning dashboard and roadmap (F05).
3. Sessions and missions (F05–F06, F22 as needed).
4. Initial pod and mentorship interfaces (F08–F09 surfaces).

**Depends on:** Krishiv auth + membership/placement foundation for dashboard and pod work. Public landing can proceed largely in parallel.

### Dev

1. GitHub account linking (F12 / identity link coordination with Krishiv F02).
2. Repository eligibility workflow (F11).
3. PR discovery and synchronization foundation (F12).
4. Contribution verification interfaces (F13–F14 entry).

**Depends on:** Krishiv auth and membership eligibility. Portfolio/recognition (Module 8) follows once verification paths exist; do not fake verified awards.

### Anuruddha

1. Wallet dashboard (F17).
2. XP and VC balance views (F17).
3. Rewards catalogue (F18).
4. Reservation and redemption interfaces (F19).
5. Initial project and milestone views (F23–F24).

**Depends on:** Krishiv auth; Dev award issuance for real XP/VC postings. Catalogue and empty-wallet UX can start against local schema; do not bypass award RPCs or invent ledger rows in the app layer. Procurement (F21) depends on Krishiv's approval framework when those flows land.

---

## Git branch and PR workflow

**Canonical policy:** [`GIT_WORKFLOW.md`](GIT_WORKFLOW.md). Do not use older “branch from `main` / PR to `main`” shortcuts.

| Rule                   | Detail                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------------- |
| Permanent branches     | `main` = production; `development` = integration. No separate `prod` / `production` branch  |
| Module branches        | `module/<module-name>` created from latest `development` (see mapping in `GIT_WORKFLOW.md`) |
| Task branches          | `feat                                                                                       | fix   | refactor                                                              | docs | test/<name>` created from the owning **module** branch only |
| Repo-wide docs/tooling | Temporary `docs                                                                             | chore | ci/…`from`development`→ PR to`development`only (see`GIT_WORKFLOW.md`) |
| PR hierarchy           | Feature → module → `development` → `main`. Never feature → `main`; never module → `main`    |
| Review                 | At least **one other developer** must review each PR                                        |
| Quality gate           | `npm run check` and `npm run build` must pass before merging                                |
| Database               | Schema changes require **versioned** Supabase migrations                                    |
| Shared / cross-module  | Shared files and cross-module schema changes require **prior coordination** with owners     |
| Secrets                | Never commit secrets or `.env.local`                                                        |

Day-to-day steps (abbreviated; full commands in `GIT_WORKFLOW.md`):

1. Update `development`, then work on your `module/<name>` branch (create it from `development` if missing).
2. From the module branch, create `feat|fix|…/<short-description>`.
3. Keep commits focused; one migration concern per PR when possible.
4. Before push: `npm run check` and `npm run build`. If SQL changed: `npm run db:reset && npm run db:test && npm run db:types`.
5. Open PR → **module** branch; request at least one review (prefer a different module owner for shared/schema PRs).
6. After module testing, PR module → `development`; after full integration, PR `development` → `main`.
7. Merge only after checks and review pass.

---

## Migration coordination

- Announce in the team channel before starting a migration that touches **foundation**, **memberships**, **wallets**, **operations**, or another owner's primary domain.
- Rebase / order migrations by timestamp; if two land the same day, talk before both push.
- After merge of a schema PR, every developer runs `npm run db:reset && npm run db:types` locally.
- **Forbidden:** `grant execute on all functions in schema private to authenticated` (see [`DATABASE_GUIDE.md`](DATABASE_GUIDE.md)).
- Remote apply (`supabase db push`) only with team agreement; use `--dry-run` first.
- Shared non-production remote is for integration/demos — not a substitute for local migration discipline.
- Production must not be the target of ordinary development or testing.

---

## Shared component conventions

- Add shadcn primitives with `npx shadcn@latest add <component>` into `src/components/ui/`.
- App chrome (nav, shell) → `components/layout`.
- Cross-feature widgets → `components/shared` only after a short design note in the PR.
- Feature-specific UI stays under `src/features/<module>/components`.
- Use `cn()` from `@/lib/utils`. Follow existing Tailwind tokens in `globals.css`.
- Validation: Zod schemas live with the owning module (once the dependency is added in a later task).

---

## Code review expectations

Reviewers check:

- [ ] Changes stay in the owner's module unless the PR description lists shared touch points
- [ ] Ownership decisions above are respected (portfolio/recognition, diagnostics, placement, imports, settings, approvals)
- [ ] No service-role use without a justified integration path
- [ ] No mock authorization or RLS bypass to unblock UI
- [ ] Privileged writes go through RPCs; no “act as” user ids
- [ ] New/changed SQL includes pgTAP coverage for deny + allow paths
- [ ] `npm run check` / `npm run build` (and DB tests if SQL changed) reported as actually run
- [ ] Types regenerated if schema changed
- [ ] No secrets; no production credentials in docs or scripts
- [ ] Unresolved Dxx not hard-coded around
- [ ] Zod (when present) used for boundary validation; server validation not skipped

Authors: keep PRs reviewable; link Feature IDs (Fxx) and decision IDs (Dxx) in the description.

---

## Integration and conflict resolution

| Conflict                           | Resolution path                                                                                                            |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| Two migrations edit the same table | Stop; merge intent into one migration PR owned by the table’s primary owner                                                |
| Award RPC vs wallet UX             | Dev owns issuance SQL; Anuruddha consumes ledger reads / redemption; joint review                                          |
| Recognition vs portfolio           | Both under Dev (Module 8); verified contribution path remains Module 5                                                     |
| Notification spam / shape          | Arya defines recipient + template contract; emitters open a small PR to notification helpers                               |
| Procurement vs approvals           | Anuruddha owns finance workflow; Krishiv owns approval framework; integrate, do not fork                                   |
| Placement vs pods                  | Krishiv owns placement decisions; Arya owns pod operations UI                                                              |
| RLS recursion / policy fight       | Pair with Krishiv; add a `private.*` predicate + test; never disable RLS                                                   |
| Product ambiguity                  | Re-read Feature Book; if still unclear, log under “Still unresolved” and ask programme owner — do not invent policy values |

Release order from the Feature Book still applies: identity/roles/policies → learning/support → contributions/wallets → redemption → projects/graduation.

---

## Still unresolved

Keep these **separate** from the confirmed ownership decisions above. Do **not** treat them as settled in app code:

1. **Feature Book policy decisions D01–D12** — contested programme values; resolve via approved `policy_versions`, not hard-coded constants (see [`DATABASE_GUIDE.md`](DATABASE_GUIDE.md)).
2. **D08** — concrete Auth + GitHub integration provider choices for production.
3. **D09** — external notification channels beyond in-app.
4. **D12** — first graduation / benefit terms (affects Anuruddha F24 live completion and Dev F35 / Anuruddha F37 benefit activation).
5. **Exact Zod package layout** — module-local schemas are agreed; shared schema package (if any) is not yet designed. Installation is a separate task.
6. **Shared non-production Supabase project access** — who holds credentials, rotate policy, and when demos may reset data (operational, not ownership).
7. **Graduation → alumni handoff UX** — Anuruddha owns F23–F24 assessment/graduation records; Dev owns F35 continuation; precise page ownership at the seam may need a short design note when those features start.
