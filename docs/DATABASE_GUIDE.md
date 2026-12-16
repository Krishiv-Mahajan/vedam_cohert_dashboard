# Database guide

Schema lives in `supabase/migrations/` (14 files). Requirements and decision IDs come from [`featureBook.md`](featureBook.md). Do not edit a migration after it has been applied locally or remotely; add a new migration instead.

Local stack: Postgres 17, API on `127.0.0.1:54321`, DB on `127.0.0.1:54322` (`supabase/config.toml`). Data API schemas: **`public`**, **`graphql_public`** only — `private` is not exposed.

---

## Domain overview

| Migration file                          | Domain                                                                        | Primary owners                            |
| --------------------------------------- | ----------------------------------------------------------------------------- | ----------------------------------------- |
| `…_foundation.sql`                      | Profiles, `role_grants`, conflicts, policies, D01–D12, `audit_events`         | Krishiv                                   |
| `…_cohorts_and_tracks.sql`              | Cohorts, calendars, phases, days, tracks                                      | Krishiv (cohort) + Arya (tracks UX)       |
| `…_identity_and_admissions.sql`         | Institutional identities, applications                                        | Krishiv                                   |
| `…_memberships_and_placements.sql`      | Memberships, trials, preferences, placements                                  | Krishiv + Arya (F08)                      |
| `…_pods_mentorship_support.sql`         | Pods, office hours, blockers, support cases                                   | Arya                                      |
| `…_learning.sql`                        | Sessions, missions, submissions, diagnostics, pathways                        | Arya                                      |
| `…_github_contributions.sql`            | GitHub accounts, repos, issues, PRs, claims                                   | Dev                                       |
| `…_verification_scoring_appeals.sql`    | Evidence checks, reviews, decisions, appeals                                  | Dev                                       |
| `…_wallets_rewards_inventory.sql`       | Wallets, XP/VC, awards, rewards, stock, reservations                          | Anuruddha (+ Dev for award issuance RPCs) |
| `…_projects_assessments_graduation.sql` | Projects, assessments, graduation                                             | Anuruddha                                 |
| `…_portfolio_recognition_alumni.sql`    | Portfolios, recognition, alumni                                               | Dev (Module 8 — F25, F26, F35)            |
| `…_operations.sql`                      | Notifications, content, settings, approvals, budgets, imports, reports        | Split — see TEAM_DEVELOPMENT.md           |
| `…_storage.sql`                         | Buckets: avatars, learning-evidence, content-attachments, support-attachments | Shared                                    |
| `…_security_private_execute.sql`        | Hardens `private` EXECUTE grants                                              | All (do not regress)                      |

There are **116** public tables with RLS enabled, **260** policies (`public` + `storage`), and pgTAP under `supabase/tests/database/`.

---

## Important tables and relationships

### Identity and access

- `profiles` ← `auth.users`; display fields only
- `profile_contact_details`, `institutional_identities`
- `role_grants` — capability + scope; active only after independent approval
- `conflict_declarations` — recusal for scoring / appeals
- `policies` → `policy_versions` → resolved via `approve_policy_version`
- `policy_decisions` — D01–D12 register
- `audit_events` — append-only business log

### Programme structure

- `cohorts` → `cohort_calendar_versions`, `cohort_phases`, `cohort_days`
- `tracks` → `cohort_tracks`
- `cohort_memberships` → `track_placements`, `pathway_assignments`, `membership_status_events`

### Learning and mentorship

- `sessions` (+ speakers, logistics, resources, attendance)
- `missions` → `mission_versions`, prerequisites, `deadline_extensions`
- `learning_submissions` → versions → `learning_reviews`
- `pods` → `pod_memberships`; `blockers`, `office_hours`, `support_cases` (+ details/notes/assignments)

### Contributions

- `github_accounts`, `repositories` → `repository_classifications`
- `curated_issues` → `issue_claims`
- `pull_requests` → `contribution_claims` → authors, status events
- Verification: `claim_evidence_checks`, `claim_reviews` / scores, `claim_decisions`, `appeals`

### Wallets and rewards

- `wallets` (one per user for life)
- `contribution_awards` + `contribution_award_shares` → `xp_transactions` / `vc_transactions`
- `vc_holds`, `reward_*`, `inventory_*`, `stock_*`, `reward_reservations`
- View: `wallet_balances` (`security_invoker = true`)

### Projects and graduation

- `projects` → members, reviews
- `assessment_*`, `graduation_records`
- `portfolios` → items → `portfolio_publications`; `recognition_*`; `alumni_memberships`

### Operations

- `notifications` (+ recipients, deliveries, preferences)
- `content_items` / `content_versions`
- `system_settings` (rejects secret-like keys)
- `approval_requests` / `approval_decisions`
- `budget_lines`, `quotes`, `expenditures`
- `import_jobs`, `integration_sync_states`, `report_exports`

**Learning evidence never writes wallet awards.** Contribution awards are a separate path (Feature Book product model).

---

## RLS and authorization conventions

1. **Deny by default** — every public table has RLS; anon only sees explicitly granted published data.
2. **Capability = grant + scope** — helpers like `private.has_role(...)`, `private.owns_membership(...)`, `private.can_staff_claim(...)`.
3. **Read through RLS** with the user session client.
4. **Write privileged state through `public.*` RPCs** (`supabase.rpc`). Commands use `auth.uid()`; never pass an “act as” user id from the client.
5. **Separation of duties** — e.g. claim authors cannot finalize their own claims; grant requesters cannot approve their own grants; original decision makers recuse from appeals.
6. **Multiple permissive policies OR together** — audience-split SELECT policies are intentional; do not “fix” advisor warnings by accidentally widening access.

Service-role tables with no client policies (workers only): `github_webhook_deliveries`, `notification_deliveries`.

---

## Migration workflow

```bash
# Create (never edit applied migrations)
supabase migration new <short_snake_name>

# Apply locally (destroys local data; reloads seed.sql)
npm run db:reset

# Validate
npm run db:test
supabase db lint --schema public,private
supabase db advisors

# Regenerate TypeScript types from LOCAL schema
npm run db:types

# Preview remote apply only when the team agrees (does not apply by itself)
supabase db push --remote --dry-run
```

**Rules**

- One concern per migration; name it after the domain.
- Coordinate overlapping domains in the same week (see [`TEAM_DEVELOPMENT.md`](TEAM_DEVELOPMENT.md)).
- Do **not** use production DB passwords or service-role keys as your day-to-day local target. Develop against `supabase start` and keys from `supabase status`.
- Remote `db push` is a deliberate team action, not part of normal feature work.

### Module 7 rollout on an existing database

A database at the pre-Module 7 `development` head already has migration `20261213171258`. The pending F23 migrations `20261213111350` and `20261213112032` have earlier versions. The default upgrade stops at that history gap. Use `--include-all` to include both pending versions and apply the remaining Module 7 migrations in version order.

From the Module 7 checkout, rehearse against a local database initialized from the prior `development` schema.

```bash
supabase migration list --local
supabase migration up --local --include-all
npm run db:test
```

For a team-approved rollout, inspect the linked target’s migration history and dry-run the push with the same flag.

```bash
supabase migration list --remote
supabase db push --remote --dry-run --include-all
```

On a database at the tested baseline, the dry run should list all 11 Module 7 migrations, beginning with the two F23 versions above and ending with `20261216120000`. If the target has a different migration history, review the pending list against that target before applying. Once the team approves the apply, use `supabase db push --remote --include-all` and confirm the expected versions are recorded with `supabase migration list --remote`.

---

## Database testing and types

| Command            | Purpose                                                     |
| ------------------ | ----------------------------------------------------------- |
| `npm run db:test`  | Runs `supabase/tests/database/*.test.sql` (pgTAP)           |
| `npm run db:types` | Writes `src/types/database.ts` from local `--schema public` |
| `npm run db:reset` | Recreate DB from all migrations + `supabase/seed.sql`       |

Current tests:

- `01_access_control.test.sql` — RLS, grants, mentor/student scope, D07 blocks
- `02_contributions_wallets_rewards.test.sql` — claims, awards, wallets, SoD
- `03_security_hardening.test.sql` — private EXECUTE lockdown, ledger/profile probes

Add tests for every new privileged RPC or sensitive RLS change. Prefer live role probes (`set local role authenticated` + JWT claims), not policy text alone.

---

## Append-only ledger and audit requirements

| Kind           | Examples                                                    | Rule                                                                             |
| -------------- | ----------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Ledgers        | `xp_transactions`, `vc_transactions`, `vc_holds`            | No UPDATE/DELETE; corrections = linked reversals                                 |
| Awards         | `contribution_awards`, shares, `award_corrections`          | One award per PR; corrections via `correct_contribution_award`                   |
| Decisions      | `claim_decisions`, `appeal_decisions`, `approval_decisions` | Supersede, do not rewrite                                                        |
| Status history | `*_status_events`, claim/application/membership events      | Append only                                                                      |
| Audit          | `audit_events`                                              | Written by trusted DEFINER paths (`private.record_audit`); clients cannot INSERT |

XP is never spent. Available VC = posted VC − active holds. Reservation holds VC and stock together; VC debit posts only on confirmed fulfillment.

---

## Security hardening — private schema EXECUTE

Migration `20261115120000_security_private_execute.sql` **revokes** broad execute on `private` from `authenticated`/`anon` and re-grants only:

- Trigger functions and INVOKER helpers
- RLS predicate helpers (`has_role`, `owns_wallet`, `can_staff_claim`, …)
- A small set of DEFINER helpers that INVOKER triggers call (`validate_new_claim`, `assert_decision_resolved`, …)
- For `anon`: `path_uuid`, `is_item_published`, `has_published_items`

**Mutators must stay non-executable for `authenticated`**, including:

- `private.ensure_wallet`
- `private.record_audit`
- `private.apply_repository_classification`
- `private.require_role` (call only from DEFINER public RPCs)

### Mandatory rule for new migrations

```sql
-- FORBIDDEN (re-opens High severity holes):
grant execute on all functions in schema private to authenticated, service_role;

-- REQUIRED pattern:
grant execute on function private.<rls_or_trigger_helper>(...) to authenticated;
-- Mutators: no grant to authenticated; public SECURITY DEFINER RPCs (owner postgres) call them.
grant execute on all functions in schema private to service_role;  -- workers only, if needed
```

If you add a new RLS helper, grant it explicitly and extend `03_security_hardening.test.sql` if it is a mutator boundary.

Full findings: [`database-security-audit.md`](database-security-audit.md).

---

## Unresolved policy decisions (D01–D12)

| Code | Blocks                                           |
| ---- | ------------------------------------------------ |
| D01  | B1 XP amount / issuance                          |
| D02  | Reservations against proposed (unreceived) stock |
| D03  | Cohort calendar launch (start + timezone)        |
| D04  | Privileged actions without named approver roster |
| D05  | Reward offer publication without terms           |
| D06  | Ambiguous coauthor first-merge bonus             |
| D07  | Pilot data collection (consent / retention)      |
| D08  | Auth + GitHub integration build choices          |
| D09  | External notification channels                   |
| D10  | Pilot scale targets (guidance)                   |
| D11  | Post-revocation contribution eligibility         |
| D12  | First graduation / benefit terms                 |

Resolve by approving a `policy_versions` row with `approve_policy_version(..., p_resolves_decisions => array['Dxx'])`. Never hard-code contested values in app code.
