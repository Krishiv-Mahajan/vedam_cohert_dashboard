# Krishiv implementation audit and PR backlog

Baseline: freshly fetched `origin/development` at `f918133` (21 December 2026).
This is repository evidence, not production acceptance. Pilot override: existing Vedam students use approved roster-based Google matching and direct cohort provisioning; no application required; submission remains disabled.

## Current integration status — 22 December 2026

The latest integrated tree is `origin/development` at `d4212a7`. The audit and remediation entries below describe the earlier baseline and are retained as historical evidence.

- PRs #92, #94–#98 are merged, and their changes reached development through #99 and #100. The pilot provisioning, policy regression harness, configuration validation, import staging, CSV safety and audit search fixes are integrated.
- PRs #101–#103 are merged and integrated through #104. Council draft recording, issue-claim policy registration and policy-page revalidation are integrated. The draft recording migration is now present in development; the contribution award bonus migration and its tests remain Dev-owned work on the Module 05 branch. PR #105 is open.
- Issue #10's registration and draft-template engineering requirements are addressed by #102/#104. The issue's remaining live-claim acceptance depends on an independently approved effective policy containing the claim duration.
- Other open implementation PRs #44 and #49 belong to Arya and Dev respectively.

### Latest verification

The file tree of the tested local checkout matches `d4212a7` exactly. The dedicated local Supabase stack has matching migration and test files.

- `npm run check`: passed with one existing unused-import warning in a contribution test.
- `npm run build`: passed (50 generated pages).
- `supabase test db`: passed, 42 files and 1,415 assertions.
- Recorded council policy draft regression: passed, 37 assertions.
- Audit/settings export cell safety regression: passed, four tests.

The dedicated stack contains zero allowed-student roster rows and zero policy versions. Synthetic regression coverage does not establish live pilot acceptance.

### Outstanding pilot and integration work

| Area                 | Required input or next acceptance check                                                                                                                                                                                                            |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F02/F03 pilot roster | Obtain the approved roster (email, academic year, assigned cohort) and target environment; load entries through the authorized `upsert_allowed_student` RPC and verify approved and unknown Google sign-ins, duplicate matching, and repeat login. |
| F30/F31              | Obtain approved cohort start/timezone and scoped staff/approver roster; configure through the audited cohort/calendar and role-grant workflows.                                                                                                    |
| F32                  | Independently review and approve complete effective policy versions through the governance workflow; unresolved fields remain gated. Claim duration is still an operational decision.                                                              |
| F02/F08/F29/F33      | Coordinate GitHub identity ownership proof with Dev, placement/learning integration and mission/speaker import contracts with Arya, and budget import contract with Anuruddha.                                                                     |
| Issue #78            | Reproduce the intermittent preview failure with the exact served commit and correlated app/tunnel logs; confirm save persistence.                                                                                                                  |

The live pilot must retain application-free approved-roster admission. Actual roster, cohort, role and policy data must come from authorized programme inputs. The current local checks used the existing isolated development database; no live data was loaded or policy activated.

## Audit sources

Read AGENTS.md, Feature Book acceptance checks, TEAM_DEVELOPMENT ownership/splits, GIT_WORKFLOW, API conventions, security audit, migrations, and existing identity/administration tests. Reviewed all available PR records through #91, including #6–#12, #23, #83–#89 and policy work #57/#58/#91. Open #44 (Arya notifications) and #49 (Dev GitHub ingestion) remain outside Krishiv implementation ownership. Module identity is an ancestor of development. Module administration has an old extracted F29 commit whose implementation is superseded in development; synchronize carefully before new work.

## Acceptance mapping

| Feature                 | Verified implementation and checks                                                                                                                   | Remaining work / constraints                                                                                                                                                                                                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F02                     | Google OAuth callback, account/profile history, JWT/RLS authorization, active/expired role tests (`20_f02`, auth-verification).                      | P0: verified Google roster matching and idempotent application-free provisioning. GitHub linking needs effective D08 and Dev contract; preserve immutable IDs.                                                                                                                                      |
| F03                     | Roster RLS, consent-gated submission/decision RPCs, eligibility, own application access and membership handoff (`19`, `31`, `32`).                   | Submission switch defaults false. Pilot must enter through login without an application. Future admissions remain gated by D07 and rollout authorization.                                                                                                                                           |
| F04 initial diagnostics | Evidence, private feedback, pathway reasons/actor, supervision and reattempt guards (`04`, `16_f04`, `17_f04`, `18`).                                | Automated baseline passes. Mission diagnostics stay Arya-owned.                                                                                                                                                                                                                                     |
| F08 decisions           | Placement/transfer RPCs, capacity, one primary track, preserved history and reasons (`21_f08`, placements tests).                                    | Future mission visibility and shared day integration await Arya F05/F08 integration. No cross-owner UI changes.                                                                                                                                                                                     |
| F29                     | Published eligible-assignment aggregation, replay-safe claims, scoped exports, freshness and privacy suppression (`15_f29`, programme-health tests). | Upstream live learning/contribution integration remains externally dependent. Synthetic tests available.                                                                                                                                                                                            |
| F30                     | Cohorts, approved versioned calendar, pauses and capacity, duplicate day/session constraints.                                                        | D03 launch values require programme approval. Shared learning day acceptance waits on Arya.                                                                                                                                                                                                         |
| F31                     | Scoped role requests, independent decisions, revocation/expiration, server and RLS checks (`01`, `03`, `06`).                                        | D04 real approver roster remains governance input. No fake grants.                                                                                                                                                                                                                                  |
| F32                     | Draft/review/independent approval, effective versions, Dxx association checks, historical policy references (`07`).                                  | P0: full `db:test` fails on parameterized non-TAP policy script. Convert to self-contained synthetic regression coverage without removing assertions. Policy decisions in source are not live approval.                                                                                             |
| F33 programme           | Approved resumable days/phases/sessions and draft inventory (`08`); no stock issuance; duplicate natural keys.                                       | P1: unsupported missions/speakers/budget exposed in UI; block unsupported types pending Arya/Anuruddha contracts. Parser permits malformed CSV and unknown fields; preview ignores query errors; staging can report success after validation failure. P0 pilot roster provisioning shared with F02. |
| F34                     | Scoped audit screen/detail/export, append-only history, actor attribution and metadata sanitizer (`09`, audit tests).                                | Preserve authorization and audit trace in all new commands.                                                                                                                                                                                                                                         |
| F36 system              | Settings revisions, exports without technical credentials, RLS write restrictions (`11`, system tests).                                              | P0: preflight suppresses request-context auth exception. P1: unknown config is reported verified; optional validation can save invalid config; zero-row updates report success.                                                                                                                     |
| F38                     | Request/decision separation, reasons/scopes, stale revision rules, requester recusal (`05`, `13`, approvals tests).                                  | Existing finance/inventory suites exercise handoffs; D04 live roster remains external.                                                                                                                                                                                                              |

## Prioritized focused PRs

1. **P0 identity pilot provisioning** → `module/identity-admissions`: verified Google account/approved roster binding; nullable application only with explicit provenance; immutable matching, duplicate/account conflict checks, idempotency, eligibility, audit and callback. Preserve application switch false and clarify /apply pilot entry.
2. **P0 policy regression harness** → `module/programme-administration`: replace externally parameterized SQL with self-contained rolled-back pgTAP fixtures. Exercise existing association assertions.
3. **P0/P1 system configuration validation** → administration: remove auth exception bypass, extract pure config validator for tests, fail closed for unknown diagnostic types, require valid supported config on save and detect missing setting.
4. **P1 import integrity** → administration: strict CSV/JSON and row schemas, explicit supported-type gate, fail-closed preview, atomic audited staging RPC with accurate status. Mission/speaker/budget execution blocked pending owner contracts.
5. **Integration PRs**: module → development after required independent developer review and passing checks. No force pushes or production deployment.

## Baseline verification

- `npm ci --ignore-scripts`: successful using lockfile; 11 dependency advisories (10 moderate, 1 critical in transitive tooling). No dependency changes authorized; do not silently upgrade shared tooling.
- `npm run check`: PASS, one pre-existing unused import warning in Dev contribution tests.
- `npm run build`: PASS.
- 30 identity/administration TypeScript test programs: PASS using installed Jiti and an empty server-only marker in the standalone test process. Many UI tests inspect logic/source rather than render a browser; not equivalent to browser acceptance.
- Isolated Supabase project `vedam_krishiv_goal`, ports 5932x; synthetic/rolled-back fixtures only. `npm run db:reset`: PASS. `npm run db:test`: FAIL, 1,356 assertions in 37 files pass; `tests/policy/decision_associations.sql` needs unset external psql variables and has no TAP plan.
- No manual browser or computer-use testing performed. No remote migration or production access performed.

## Genuine blockers

- Every PR requires review by another developer under repository policy; agent self-review does not satisfy this. Integration cannot bypass it.
- D03/D04/D07/D08 and other unresolved dependent policy gates require audited human governance; synthetic test approval is not operational approval.
- Approved real roster loading and assigned cohort values are operational inputs, not invented test data.
- Arya: F05/F08 integration and mission/speaker CSV contracts. Anuruddha: budget import contract. Dev: GitHub ownership-proof handoff and #49.

## Remediation progress

- Reconciled administration module with development: merge `6e32763`, exact content match to `f918133`. Identity module fast-forwarded to `f918133`. These are module synchronization operations, not new feature delivery.
- Policy association script now uses isolated synthetic identities and real independent governance grants; its complete original negative/positive assertion loops execute under pgTAP and rollback. Focused regression passes.
- Pilot provisioning: 24 focused database assertions pass, including forged email, unverified/non-Google identity, duplicates, roster provenance, inactive/unassigned entries, cohort eligibility, immutable source, email reassignment conflict, audit attribution and preserving withdrawal. Full validation pending.
- `db:types` executed against the isolated schema. Generator output changes unrelated existing hand-maintained RPC return annotations and table ordering; only generated cohort_memberships and provision_roster_membership sections are applied to keep module ownership and scope. Complete raw output is available locally at `/tmp/vedam-generated-identity-types.ts`; reconciling unrelated generated metadata needs owning-module coordination.

## Acceptance-check ledger (36 checks reviewed)

“Verified” below means repository implementation plus the named automated coverage where present. “Dependency” identifies acceptance that cannot be closed from Krishiv's modules alone. None of these labels constitutes production acceptance.

| Feature | Feature Book acceptance check                                | Audit disposition                                                                                                                                                                  |
| ------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F02     | Same institutional identity cannot create two active members | Roster entry and cohort/user uniqueness, Auth-owned verified Google identity match, duplicate/reassigned-email regressions in new suite 33. Real roster input remains operational. |
| F02     | GitHub rename preserves claims                               | Immutable-ID schema retained; connection/rename integration depends on Dev and effective D08.                                                                                      |
| F02     | Revoked staff access stops on next request                   | Authorization resolver plus scoped role expiry/revocation regressions in suites 06/20 and auth-verification.                                                                       |
| F03     | Applicants see only own application                          | Existing RLS and suites 19/31/32. Pilot /apply uses sign-in entry; no application required.                                                                                        |
| F03     | Later-cohort ineligible year cannot be admitted              | Existing decision guard; new direct-provisioning eligibility regression.                                                                                                           |
| F03     | Accepted members get correct cohort membership               | Existing application handoff; new roster-provenance cohort binding regression. Submission flag remains false.                                                                      |
| F04     | Student can reopen feedback/current pathway                  | get-student-onboarding query and onboarding/diagnostic regression programs.                                                                                                        |
| F04     | Low readiness does not automatically reject                  | Diagnostic assessment and foundation/accelerated pathway tests, separate from admissions.                                                                                          |
| F04     | Pathway changes record reason/author                         | Assessed actor, pathway history and suites 04/16_f04/17_f04/18.                                                                                                                    |
| F08     | Placement records preference/readiness/responsible lead      | Existing preference tables, readiness_summary, decision actor and placement desk; suite 21. Learner preferences UX remains Arya's responsibility.                                  |
| F08     | Transfer changes future missions and preserves past work     | Placement history guards verified; full future-mission visibility acceptance depends on Arya's unintegrated learning/mentorship work.                                              |
| F08     | Students do not get four compulsory track tasks              | Authoritative single-primary-track model verified; downstream assignment UX acceptance remains Arya's dependency.                                                                  |
| F29     | Track lead cannot export another track roster                | Scoped server query/export and SQL suite 15 plus programme-health regressions.                                                                                                     |
| F29     | Completion uses eligible published assignments               | Existing published mission version/eligibility aggregation and synthetic tests; upstream workflow integration remains external.                                                    |
| F29     | Replayed GitHub events do not inflate counts                 | Canonical claim aggregates and synthetic checks reviewed; real ingestion replay acceptance depends on Dev's #49 integration.                                                       |
| F30     | All learning pages use same programme day                    | Shared calendar/day contract exists; full page integration depends on Arya.                                                                                                        |
| F30     | Duplicate day/session IDs fail validation                    | Natural-key/sequence database constraints and import regressions; new strict parser and staging checks.                                                                            |
| F30     | Pausing preserves submissions/earned balances                | Calendar pause/version operations do not rewrite evidence/ledgers; relevant database suites pass. Live calendar publication remains D03-gated.                                     |
| F31     | Changing record ID cannot expose another student             | RLS/scoped helper tests 01/03/06 and server authorization regressions.                                                                                                             |
| F31     | Platform admin cannot approve awards by default              | Capability separation and award RPC guards in suites 01/02/03.                                                                                                                     |
| F31     | Expired grants stop background/interactive access            | Role validity predicates and auth/grant regressions. Actual production worker configuration is outside local verification.                                                         |
| F32     | Active version is visible on award/offer                     | Policy FK/version provenance and existing award/offer tests. No live issuance enabled.                                                                                             |
| F32     | B1 issuance blocked until resolution                         | Existing D01 checks in contribution/award tests; no hidden value selected.                                                                                                         |
| F32     | Public policy excludes private discussion/approvals          | Policy RLS/public summaries reviewed; association harness now runs under default db:test.                                                                                          |
| F33     | Reimport does not duplicate days                             | Approved execution uses natural-key upserts; suite 08 and new stage/execute tests.                                                                                                 |
| F33     | Planned merchandise never becomes received stock             | inventory_plans draft-only execution and stock isolation checks in suite 08 and inventory suites.                                                                                  |
| F33     | Imported text cannot grant roles/execute instructions        | Fixed command dispatch, scoped command authorization, strict row fields, unsupported-type rejection and parser/staging regressions.                                                |
| F34     | Wallet correction preserves old entry                        | Append-only/reversal database constraints and suites 02/03.                                                                                                                        |
| F34     | Export obeys same scope as screen                            | Audit query/export RLS and suite 09/application audit tests.                                                                                                                       |
| F34     | Role grant/final decision trace actor                        | Audited commands, immutable decision/status history and role/approval suites; new provisioning/configuration attribution tests.                                                    |
| F36     | User cannot edit another member's settings                   | Personal-preference RLS/source reviewed; user-facing preferences ownership remains Arya's split.                                                                                   |
| F36     | Technical credentials excluded from exports                  | Existing key/value guards plus new recursive secret-key validation at action/database boundaries.                                                                                  |
| F36     | System change records actor/previous reference               | Existing revision/audit triggers retained behind new command; eleven new SQL assertions and suite 11 pass.                                                                         |
| F38     | Requester cannot approve own stock adjustment                | Shared approval and inventory suites 05/13/26.                                                                                                                                     |
| F38     | Over-budget commitments wait for signoff                     | Shared procurement handoff suites 13/27/28 pass.                                                                                                                                   |
| F38     | Decisions include reason/authorized scope                    | Shared command guards and immutable decision history in suites 05/13. Live approver roster remains D04 input.                                                                      |

## Validated deliverables and integration status

| PR                                                                       | Owning target                   | Fixes / status                                                                                                                                                                                                         |
| ------------------------------------------------------------------------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [#92](https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/92) | module/programme-administration | Self-contained policy regression harness; validated, independent review pending.                                                                                                                                       |
| [#94](https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/94) | module/identity-admissions      | Google roster matching and application-free membership provenance; validated, independent review pending.                                                                                                              |
| [#95](https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/95) | module/programme-administration | Fail-closed authorization, truthful configuration diagnostics, mandatory validation, nested secret protection, missing-setting detection and health/export accuracy; validated, independent review pending.            |
| [#96](https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard/pull/96) | module/programme-administration | Atomic audited staging, strict parsing, unsupported planning gates, valid draft session templates, publication race protection, browser-safe parser and accessible form labels; validated, independent review pending. |

The four fixes merge automatically in the fresh local integration worktree. Initial adjacent generated-type insertions conflicted; each PR now places its generated RPC section in a separate relevant location, and the fresh combination merges cleanly without manual resolution. No new feature PR is merged to a module or development; another developer's review is mandatory. Current remote development was re-fetched and is still f91813345dfaae6536ff920eff41a809e278e89f.

Final local evidence: each code PR passes npm run check/build. The combined clean database reset and test command passes **41 files / 1,408 assertions**; the combined application runner passes **32 test programs**. Authenticated **headless Chromium** tests malformed CSV, supported choices, multiline preview and atomic staging through the real production Server Action, local Auth and RLS, with no browser errors. No computer-use/manual browser testing was used. Type generation ran against the isolated cumulative schema; unrelated existing hand-maintained type annotations remain a separate ownership concern, and scoped generated additions are committed.

Both Notion trackers now contain the verified baseline, PR evidence, in-review statuses, the closed local F38 procurement QA item, and explicit policy/owner/review blockers. Earlier tracker baseline paragraphs are labelled historical. Existing rows for other owners are not a new acceptance audit of their work.

No remote schema deployment or live governance change occurred. The original checkout and its branch were left clean and unchanged. The goal remains active because independent review, module → development merges, real roster loading and the documented owner/policy dependencies are outstanding.

## Additional branch reconciliation: PR #57 is not in development

A final ancestry/file check found a material discrepancy with the “sync” PR title. `origin/module/05-contributions-verification` at `e57866f` contains PR #57 commits absent from development. The four pending files are `20261214190000_record_programme_decisions.sql`, `20261215120000_award_primary_author_bonus.sql`, `tests/policy/recorded_decisions.sql`, and `tests/policy/award_primary_author_bonus.sql`.

The current draft-recording migration explicitly performs **no approval**, skips on a clean reset without an attributed drafter, and preserves unresolved decisions. PR #57's body still describes an older automatic-approval design and is not reliable evidence of the final behavior. The same pending patch changes contribution award issuance and bonus allocation, owned by Dev. This is a genuine cross-module integration dependency: coordinate with Dev, validate the new parameterized/non-TAP scripts and award regressions in isolation, then use a reviewed module → development PR. These four files are **not included** in the reported 41-file development-plus-fixes test result. No claim is made that their integration passes. Notion now has an explicit blocked reconciliation item.

## Continued review: export safety and audit search

Rechecked authoritative remote state on continuation: development and PR review state are unchanged. This continuation made new implementation progress rather than treating the outstanding review requirement as completion.

- **PR #97 — F34/F36 CSV export cell safety:** reproduced unprotected formula-like audit output. Audit actor/reason fields and system-setting descriptions/names now reuse the existing F29 cell sanitizer. Four new formatter regressions cover formula prefixes, carriage returns, ordinary quoting and preservation of source values. Existing audit and F29 export programs, `npm run check`, and `npm run build` pass. Authenticated headless Chromium downloads through the actual audit/settings Server Actions verified safe cells and unchanged stored data with no browser errors.
- **F34 audit search follow-up:** reproduced the original `PGRST100` syntax failure for a legitimate search containing comma/quotes. Screen and export now share a filter builder that quotes and escapes the value using documented PostgREST grammar. An isolated real-Auth/REST regression validates four punctuation/filter-like values and confirms an ordinary student still sees zero audit rows. This does not change the existing wildcard matching semantics or RLS scope. Check/build pass; this fix is PR #98 into module/programme-administration.

No schema changes or dependency additions are needed for these fixes. Required independent review and the previously recorded cross-owner/governance inputs still prevent actual module/development integration.

## Latest continuation verification

The six code fixes (#92, #94, #95, #96, #97, #98) merge cleanly in the local integration preview. Combined `npm run check` and `npm run build` pass. All **33** identity/administration test programs pass. A fresh isolated `npm run db:reset` followed by `npm run db:test` passes **41 files / 1,408 assertions** and removes the temporary browser/REST fixtures. The database schema is unchanged by #97/#98, so no additional type-generation change is needed for them. The real-Auth REST search regression and authenticated Chromium CSV downloads also pass against the combined implementation. Export regression reproduction: `node src/features/administration/__tests__/run-export-cell-tests.mjs`.

GitHub CI is **not green**: the PR-Agent description job fails because its configured NVIDIA inference endpoint returns HTTP 400, `DEGRADED function cannot be invoked`. Workflow run `50848207388` was retried once; attempt 2 completed with the same provider failure. This job is configured for descriptions only, with auto-review disabled. It neither replaces the required independent developer review nor proves an application test failure. No workflow check was disabled, no provider/model was changed, and no approval bypass was used. Provider recovery or an authorized shared CI configuration decision is an additional external blocker.

No new feature PR is merged into a module or development. Independent developer review is still absent, and the previously documented PR #57/owner-contract/governance dependencies remain. The goal remains active; this continuation made implementation and verification progress but does not meet the requested integration completion criterion.

## Review readiness handoff

PRs #92–#98 have now been marked **ready for review** after local validation; they are no longer drafts. A fresh GitHub GraphQL check confirmed **zero reviews on every PR**. The repository's `docs/GIT_WORKFLOW.md:179` explicitly requires another developer's review before each merge, so self-review and passing local tests cannot authorize integration. Development remains at `f91813345dfaae6536ff920eff41a809e278e89f` and the original checkout is clean.

The ready-for-review events triggered new PR-Agent description runs; their current state must be observed before declaring that CI work terminal. Existing run 50848207388 attempt 2 is completed/failed with the verified degraded-provider error. Owner contracts, real roster/cohort inputs, policy approvals and the pending Dev-owned portion of PR #57 remain the other documented external dependencies.
