# Vedam Dashboard — Database Security Audit

**Date:** 2026-11-15  
**Scope:** Local schema from `supabase/migrations/` (14 migrations after hardening), RLS, `SECURITY DEFINER` RPCs, grants, governance bootstrap, client service-role exposure  
**Method:** Policy inventory, OR-semantics review, live role probes, `supabase db lint`, `supabase db advisors`, pgTAP  
**Constraints honored:** No schema redesign; no remote apply; no commit/push/deploy

---

## Executive summary

The database is deny-by-default with RLS on all 116 public tables, append-only ledgers, scoped `role_grants`, and privileged writes routed through `auth.uid()`-bound command RPCs. Most sensitive paths (profiles, memberships, XP/VC ledgers, self-approval, anonymous reads) already blocked unauthorized access in live probes.

**Two concrete privilege-escalation gaps were demonstrated and fixed:** authenticated SQL sessions could call `private.ensure_wallet` (create wallets for arbitrary users) and `private.record_audit` (forge audit events) because every migration granted `EXECUTE` on all `private` functions to `authenticated`. Those mutators are `SECURITY DEFINER` with no caller authorization. A follow-on hardening migration revokes broad private execute rights and re-grants only RLS predicates, INVOKER trigger helpers, and the few DEFINER helpers INVOKER triggers need.

**Verdict after fix:** **Safe for remote deployment of migrations**, provided the documented one-time governance bootstrap is performed carefully with two people, service-role keys stay server-only, and future migrations do not reintroduce `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO authenticated`.

---

## Identified vulnerabilities and severity

| ID  | Finding                                                                                                                                                     | Severity                   | Status                                                                                   |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------- |
| V1  | `private.ensure_wallet(uuid)` executable by `authenticated`; creates wallets for any `user_id` without authz                                                | **High**                   | **Fixed** in `20261115120000_security_private_execute.sql`                               |
| V2  | `private.record_audit(...)` executable by `authenticated`; inserts arbitrary `audit_events` (integrity break)                                               | **High**                   | **Fixed**                                                                                |
| V3  | `private.apply_repository_classification(...)` executable by `authenticated`; mutates classifications with no role check (authz only in public wrapper)     | **High**                   | **Fixed**                                                                                |
| V4  | Blanket `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO authenticated` at end of each domain migration re-exposes mutators if repeated after hardening | **Medium** (process)       | Mitigated by final migration; **remaining process risk**                                 |
| V5  | `private` schema `USAGE` for `authenticated` (and `anon` for portfolio helpers) — correct for RLS, but combined with V1–V3 enabled direct calls             | **Low** (design)           | Acceptable; Data API does not expose `private` (`schemas = ["public","graphql_public"]`) |
| V6  | Table `GRANT`s include INSERT/UPDATE/DELETE on ledgers for `authenticated`; safety depends entirely on absent INSERT policies + forbid triggers             | **Low** (defense in depth) | No change — RLS blocks; monitored                                                        |
| V7  | Governance bootstrap inserts active grants outside `request_role_grant` / `decide_role_grant`                                                               | **Medium** (operational)   | Documented; not removable without chicken-and-egg                                        |
| V8  | 69 `multiple_permissive_policies` advisor warnings                                                                                                          | **Info / performance**     | Reviewed; no unintended OR broaden found on sensitive tables                             |

### What was already solid (probed)

- Anonymous: no table privilege on profiles, wallets, role grants, claims, contacts (permission denied).
- Student: cannot update another profile; cannot INSERT XP/VC/audit/role_grants; cannot `request_role_grant`; cannot read unrelated profiles/wallets/grants.
- Mentors: pod-scoped membership visibility (existing pgTAP).
- Claimants: cannot finalize own claims; separation of duties on assign/finalize/correct (existing pgTAP).
- Platform admin: no implicit grant/policy approval authority (existing pgTAP).
- Append-only: UPDATE/DELETE on ledgers/audit blocked by triggers; direct audit INSERT blocked by RLS.
- Service role: `createAdminClient()` uses `server-only` + non-`NEXT_PUBLIC_` env; `.env.example` correct.

---

## Table-by-table RLS findings

### Policy posture

| Metric                              | Value                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------ |
| Public tables                       | 116                                                                                        |
| RLS enabled                         | 116 / 116                                                                                  |
| Policies (`public` + `storage`)     | 260                                                                                        |
| Tables with RLS and **no** policies | 2 (`github_webhook_deliveries`, `notification_deliveries`) — intentional service-role-only |
| Views                               | `wallet_balances` with `security_invoker = true`                                           |
| Exposed API schemas                 | `public`, `graphql_public` only                                                            |

### Role matrix (sensitive tables)

| Table / area                                      | Anon                          | Student                  | Mentor                                                  | Reviewer / verification       | Programme / curriculum | Finance / inventory | Platform admin / governance                       |
| ------------------------------------------------- | ----------------------------- | ------------------------ | ------------------------------------------------------- | ----------------------------- | ---------------------- | ------------------- | ------------------------------------------------- |
| `profiles`                                        | —                             | own R/W (limited cols)   | peers via `can_see_profile`                             | via staff helpers             | scoped                 | —                   | via grants                                        |
| `profile_contact_details`                         | —                             | own; pod share opt-in    | pod/supervisor if shared                                | —                             | —                      | —                   | —                                                 |
| `institutional_identities`                        | —                             | own                      | —                                                       | —                             | —                      | —                   | governance + platform_admin                       |
| `role_grants`                                     | —                             | own only                 | —                                                       | —                             | —                      | —                   | governance + platform_admin read; mutate via RPC  |
| `cohort_memberships`                              | —                             | own + pod peers          | assigned pod                                            | —                             | programme scoped       | —                   | via grants                                        |
| `contribution_claims`                             | —                             | authors                  | —                                                       | assigned / lead scoped        | —                      | —                   | governance scoped                                 |
| `claim_internal_notes`                            | —                             | —                        | —                                                       | claim staff only              | —                      | —                   | via claim staff                                   |
| `claim_reviews`                                   | —                             | —                        | —                                                       | after own submit / lead/panel | —                      | —                   | lead/governance/panel                             |
| `xp_transactions` / `vc_transactions` / `wallets` | —                             | own read                 | —                                                       | —                             | —                      | finance read        | —                                                 |
| `audit_events`                                    | —                             | —                        | —                                                       | —                             | —                      | —                   | governance read; no client write                  |
| `policy_decisions`                                | read register                 | read                     | read                                                    | read                          | read                   | read                | read                                              |
| `policy_versions`                                 | approved only                 | approved                 | approved                                                | approved                      | approved               | approved            | all + draft                                       |
| Support cases                                     | —                             | own; notes by visibility | technical help in pod; not confidential unless assigned | —                             | —                      | —                   | metadata for routing; content only if responsible |
| Storage (avatars, evidence, support, content)     | published content attachments | path-scoped own uploads  | case/content rules                                      | —                             | content managers       | —                   | —                                                 |

### OR-combination review (sensitive)

Postgres ORs permissive policies for the same role+command. Reviewed high-risk SELECT stacks:

| Table                                             | Policies                                             | Unintended broaden?                                                                           |
| ------------------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `profiles`                                        | own OR `can_see_profile`                             | No — peer visibility is intentional and scoped                                                |
| `contribution_claims`                             | author OR staff OR lead/governance                   | No — audiences disjoint by helper                                                             |
| `claim_reviews`                                   | peer reviewers after submit OR lead/governance/panel | No — authors have no SELECT policy                                                            |
| `support_case_notes`                              | assignee all OR requester visible only               | No — visibility column gates requester                                                        |
| `role_grants`                                     | own OR governance/platform_admin                     | No                                                                                            |
| `xp_transactions` / `vc_transactions` / `wallets` | owner OR finance                                     | No — finance is global by design                                                              |
| `cohort_memberships` (5 policies)                 | own / pod / programme / supervisor / track lead      | No — each helper is scope-checked; OR expands audience intentionally, not “any authenticated” |
| `profile_contact_details`                         | own OR pod/supervisor share                          | No — requires `share_with_pod` + active pod                                                   |

No case found where OR of two narrow predicates produced a third, broader class (e.g. “any authenticated student reads all awards”).

### Tables without client policies

`github_webhook_deliveries`, `notification_deliveries`: RLS on, zero policies → deny for `anon`/`authenticated`; service role bypasses RLS for workers. Acceptable.

---

## Analysis of the 69 multiple-permissive-policy warnings

Supabase advisor lint `0006_multiple_permissive_policies` reports **69 WARN**s (performance / maintainability facing). They are **not** automatic security failures.

- **Cause:** Audience-split SELECT policies (owner vs staff vs public) on the same role+action.
- **SQL inventory:** 48 public table/command groups with ≥2 permissive policies (almost all `SELECT`); advisor count is higher because it expands per-role combinations (e.g. policies granted to `{anon,authenticated}`).
- **Security review:** OR semantics match the Feature Book audiences. Sensitive stacks reviewed above.
- **Performance:** Worst case Postgres evaluates multiple policies per row. Acceptable at current scale; consolidate later only if explain plans show policy cost, without changing who can see what.
- **Recommendation:** Keep split policies for readability unless a specific query is hot. Do **not** “fix” warnings by merging into a single opaque `OR` without tests.

Representative multi-policy tables: `cohort_memberships` (5), `alumni_memberships` (3), `contribution_claims` (3), `cohorts` / `projects` / `content_items` (3), plus many owner+staff pairs (wallets, XP/VC, awards, github accounts, etc.).

---

## RPC / function security findings

### Public command RPCs

- Privileged operations (`finalize_contribution_claim`, `request_role_grant`, `decide_role_grant`, wallet/reservation commands, etc.) are `SECURITY DEFINER` with `search_path = ''`.
- Authorization uses `private.require_role` / separation-of-duties checks against `auth.uid()` — not client-supplied actor ids.
- `EXECUTE` granted to `authenticated` (and selected service_role where workers need it); revoked from `PUBLIC` via default privileges.
- Anon execute on public functions limited to `recognition_leaderboard` (plus none of the mutators).

### Private helpers (pre-fix)

- Every domain migration ended with `grant execute on all functions in schema private to authenticated, service_role`.
- Demonstrated abuse: V1–V3 above.
- PostgREST does not list `private` in `db.schemas`, so browser clients could not call these via REST **today**; any authenticated Postgres session (or future schema exposure) could.

### Private helpers (post-fix)

Migration `20261115120000_security_private_execute.sql`:

1. Revokes execute on all `private` functions from `public`, `anon`, `authenticated`.
2. Grants all private functions to `service_role`.
3. Re-grants to `authenticated` only: trigger functions, INVOKER helpers, RLS predicates, and DEFINER helpers required by INVOKER triggers (e.g. `validate_new_claim`, `assert_decision_resolved`).
4. Re-grants to `anon`: `path_uuid`, `is_item_published`, `has_published_items`.

Verified: `ensure_wallet`, `record_audit`, `apply_repository_classification`, `require_role`, `user_github_ids`, `available_vc` → `authenticated` execute **false**, `service_role` **true**.

### Search path

Audited DEFINER functions use `SET search_path = ''` (empty), avoiding search-path hijacking.

---

## Governance bootstrap risks

Documented in README (“Bootstrapping the first approvers”):

```sql
insert into public.role_grants (... status = 'active', decided_by = cross-approver ...);
```

| Risk                 | Detail                                                   | Mitigation                                                                         |
| -------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Chicken-and-egg      | No grants → nobody can approve grants                    | One-time SQL as privileged DB role is required                                     |
| Single operator      | One DBA can insert both rows and set mutual `decided_by` | Two-person procedure; store signed change ticket; prefer separate sessions         |
| Skipping SoD forever | Operators keep using raw INSERT                          | After bootstrap, only `request_role_grant` / `decide_role_grant`; CI/review of SQL |
| Wrong UUIDs          | Active global governance to unintended accounts          | Confirm both users have signed in; verify profile ids before insert                |
| Environment drift    | Bootstrap on prod with test ids                          | Per-environment checklist; never copy local fixture UUIDs                          |

Constraint already enforces grantee ≠ approver on a single row; it does **not** stop one human from controlling both accounts.

---

## Service-role / client exposure

| Check                                         | Result                                                              |
| --------------------------------------------- | ------------------------------------------------------------------- |
| `SUPABASE_SERVICE_ROLE_KEY` in `.env.example` | Present, **not** `NEXT_PUBLIC_`                                     |
| `src/lib/supabase/admin.ts`                   | `import "server-only"`; documents RLS bypass                        |
| `getSupabaseEnv()`                            | Exposes only URL + anon key                                         |
| Browser bundle risk                           | Build fails if admin client is imported from client components      |
| Settings table guard                          | Keys matching `service_role` / secrets rejected by check constraint |

No accidental client exposure found.

---

## Fixes implemented

1. **`supabase/migrations/20261115120000_security_private_execute.sql`** — revoke/re-grant private execute as described above.
2. **`supabase/tests/database/03_security_hardening.test.sql`** — 17 pgTAP assertions covering privilege inventory and live student denial paths; governance RPC still works after hardening.

### Validation run (this audit)

| Command                                    | Result                                                      |
| ------------------------------------------ | ----------------------------------------------------------- |
| `supabase db lint --schema public,private` | No schema errors                                            |
| `npm run db:reset`                         | Success (14 migrations)                                     |
| `npm run db:test`                          | **81/81 PASS** (24 + 40 + 17)                               |
| Live post-fix probe                        | `ensure_wallet` / `record_audit` → `insufficient_privilege` |

---

## Remaining risks and recommendations

1. **Do not** add `grant execute on all functions in schema private to authenticated` in future migrations. Grant new RLS helpers explicitly; keep mutators callable only via DEFINER RPCs / `service_role`.
2. Prefer consolidating that grant pattern in a later cleanup (optional) so intermediate migrations are not footguns for readers.
3. Bootstrap governance with two people; rotate/review active global grants after launch.
4. Keep service role off the client; continue using command RPCs for privileged writes.
5. Treat the 69 multi-policy warnings as performance debt, not blockers; add explain-based work only for hot paths.
6. Optional defense in depth: revoke broad INSERT/UPDATE/DELETE table grants on append-only tables from `authenticated`, leaving only SELECT (and letting DEFINER RPCs write as owner). Not required for correctness today.
7. Re-run this audit after any migration that adds DEFINER helpers or new multi-audience SELECT policies.

---

## Final verdict

**Safe for remote deployment of the local migration set**, including the hardening migration, subject to:

- Careful two-person governance bootstrap on the remote project
- Service-role key remaining server-only
- No reintroduction of blanket private `EXECUTE` grants

Not a substitute for application-layer authn review, network controls, or ongoing advisor monitoring after `db push`.

---

## Community wisdom

DevRelay semantic search was unavailable in this session (MLH connection required). From Supabase product docs consulted during the audit:

- Multiple permissive policies compose with **OR** and can both over-grant and hurt performance; consolidate when logic is wrong, not merely to silence the linter ([Database Advisor: Lint 0006](https://supabase.com/docs/guides/observability/advisors?queryGroups=lint&lint=0006_multiple_permissive_policies)).
- Put security-definer helpers in a **non-API schema** and grant execute narrowly; RLS predicates are the intended callers ([advanced pgTAP / RLS guidance](https://supabase.com/docs/guides/local-development/testing/pgtap-extended)).
