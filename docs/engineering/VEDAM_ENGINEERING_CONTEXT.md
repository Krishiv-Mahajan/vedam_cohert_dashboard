# Vedam Dashboard — Engineering Context & Technical Reference

> **Authoritative, Continuously Maintained Technical Reference for AI Coding Agents and Developers**  
> **Last Updated:** 2026-11-18  
> **Current Git Branch:** `feat/auth-session-gate`  
> **Status:** Handover & Foundation Hardened; Tasks 01, 02, 02.1, 03, 04, 05, 06, 06.1, 06.2, 06.3, 06.4, 06.5, and 06.6 Completed.

---

## Local PR6 — F20 stock reconciliation (2026-12-06)

- Created `vedam-stock-pr6` / `feat/f20-stock-reconciliation` from PR5 `5fb5df4`, including PR4's verified handover guard. PR4 #35 remains open; PR5 #36 remains draft. No PR6 commit, push, label or PR created. Future publication must reconcile their actual merged bases and use `[PR6]` / `PR6` against `module/wallets-rewards`.
- Built physical-count observations, mismatch suspensions, independent reconciliation, and quarantine/release/write-off/count corrections through the canonical stock-adjustment lifecycle. Reuses the existing F38 stock-exception submission/decision contract and approval desk without a parallel approval ledger or shared-module edits. Exact approval/source snapshots, current roles, recusal, stock capacity and retry safeguards remain database-enforced.
- Mismatches stop new reservations, preparation, substitution and handover while preserving active VC/stock holds; explicit release remains possible. Owner-scoped boolean reads explain suspensions without exposing private count evidence or peer reservations. Count replacement retains history and does not silently reopen stock.
- Validation: 10 PR6 application/Auth tests, 79 SQL assertions, four real concurrency cases, two new browser form cases, existing inventory/fulfillment/catalogue/reservation/wallet suites (18/48/39/26/39), nine existing browser scenarios, check/build, clean reset and security advisor. Full DB remains red only in the seven existing fixture files (28 files, 777 assertions executed). Inherited SQL lint/audit-call and dependency advisories, and Google staff acceptance remain pending. See [PR6_LOCAL_REVIEW.md](PR6_LOCAL_REVIEW.md) for scope, security contracts and reproduction.

## PR5 verified-variant compatibility — 2026-12-05

- Merged PR4 fix `7923a73` normally into the published PR5 branch, preserving history and the `[PR5]` label/draft sequence. PR4 #35 remains an unmerged prerequisite; keep PR5 #36 draft and reconcile the actual merged base before ready-for-review.
- Updated PR5's two handover/retry calls to supply the physically verified variant ID. Added rejection checks for omitted/wrong variants and verified the VC hold remains active after rejection. Receiving, planning, publishing, quarantine, RLS and the three PR5 migrations are unchanged.
- Current validation covers 18 PR5 + 46 PR4 application/Auth tests and 103 earlier regressions; 62 PR5 + 71 PR4 focused SQL assertions; four inventory + four fulfillment races; two inventory + five fulfillment Chromium scenarios; check/build and an isolated clean reset. Full DB suite still reproduces only the same seven fixture failures (27 files, 698 executed assertions). Evidence and remaining limits: [PR5_LOCAL_REVIEW.md](PR5_LOCAL_REVIEW.md).

## PR5 draft preparation — 2026-12-04

The user authorized draft publication with title prefix `[PR5]` and label `PR5`.
PR4 #35 remains open at `7402f9f`; the draft targets `module/wallets-rewards` per
the repository workflow and explicitly requires PR4 to merge first. Until then
the module comparison includes PR4; the description links a PR5-only comparison.
The new PR5 commit contains only the preserved inventory delta, not duplicated
PR4 file edits. After PR4 merges, synchronize and verify the standalone diff
before ready-for-review. Existing validation and acceptance limits are carried
into the draft; no remote migration or merge is authorized. Details:
[PR5_LOCAL_REVIEW.md](PR5_LOCAL_REVIEW.md).

## PR5 synchronization with reviewed PR4 — 2026-12-04

- Fast-forwarded the local PR5 branch to existing PR4 head `7402f9f`, preserving all uncommitted inventory work. PR4 #35 remains open; PR5 now has a local dependency on that reviewed base. No new PR5 commit, push or PR. Reconcile the actual merged PR4 base before any standalone publication.
- Preserved inventory list/history pagination when opening records and returning after saves; cleared only incompatible SKU-specific cursors. Added validated page-level login return targets retaining durable request IDs and selections. Shared Identity OAuth navigation remains outside this module.
- Added a new versioned correction aligning receipt audit notes with trimmed stored checker notes; applied old migrations were not edited. Added real SQL receiving-to-reservation-to-PR4-handover coverage proving one debit/stock issue, retained quarantine and unchanged XP. RPC signatures and privileges remain unchanged.
- Revalidated on the combined base: 18 PR5 and 44 PR4 application/Auth tests, 103 earlier feature regressions, 59 PR5 plus 59 PR4 database assertions, four inventory and three fulfillment concurrency scenarios, two inventory and four fulfillment Chromium cases, check/build and security advisor. Isolated clean reset passed; full DB remains red only in the same seven fixture files (27 files, 683 executed assertions). See [PR5_LOCAL_REVIEW.md](PR5_LOCAL_REVIEW.md) for evidence and remaining acceptance limits. Historical initial-build notes below are superseded where they describe the base or test counts.

## PR4 review follow-up — 2026-12-04

PR4 #35 now retains fulfillment queue state/page in receipt links and fixes the
member-page login fallback. A separate corrective migration returns sanitized
P4001 for a missing handover record and trims stored verification/audit notes;
the applied original migration and public ABI stay intact. The reviewer-requested
clean reset passed in a separate local stack; full DB tests reproduce the seven
known fixture failures (26 files, 624 assertions). Updated feature/SQL/race/browser
checks pass. Shared local data and PR5 changes remain untouched. Full evidence:
[PR4_LOCAL_REVIEW.md](PR4_LOCAL_REVIEW.md).

## Contribution sequence labels and PR4 draft base — 2026-12-04

User preference: from PR4 onward, each planned contribution PR must carry a
GitHub label `PR<n>` and a `[PR<n>]` title prefix so the delivery sequence remains
visible. This sequence is distinct from GitHub's repository-wide PR number.
Current contribution: **PR4**, F19 fulfillment lifecycle; the next planned task is
PR5 inventory receiving when explicitly requested.

PR3 #28 has now merged. PR4 is prepared from module head `43fc52e` with only its
own delta; earlier pending-PR3 warnings are historical. The preserved source tree
was verified against its pre-sync snapshot. Draft publication is authorized;
review approval, merge and hosted deployment remain separate actions.

## PR4 prerequisite revalidation — 2026-12-04

Updated PR3 `cf1dc34` has the same application/database code as `a04b086`; only
its merge/scope notes changed. Local PR4 incorporates those revised notes and
passes fresh feature, SQL, concurrency, browser-control, check/build and secret
validation. `git diff cf1dc34` isolates PR4. PR3 is still open and requires
reviewer re-approval: wait for its merge and synchronize the module base before
publishing a clean standalone PR4. Full DB retains the same seven fixture
failures; full authenticated browser acceptance remains pending. No commit or
push was made during this revalidation.

## Local F19 fulfillment lifecycle — 2026-12-02

PR4 is local-only in `vedam-fulfillment-pr4` on `feat/f19-fulfillment-lifecycle`,
created from module `fad0dab` with PR3 `a04b086` carried as an uncommitted
working-tree dependency. No new commit or push was made. `git diff a04b086`
shows PR4-specific edits (new paths use intent-to-add entries).

`/rewards/fulfillment` requires a current global rewards custodian grant;
`/rewards/reservations/manage` is own-scoped. The existing ready, handover,
release and substitution RPCs are hardened through new migration
`20261202120010_f19_fulfillment_lifecycle_hardening.sql`. It is applied locally
only, bringing the shared local stack to 44 migrations. Expired handovers, NULL
acknowledgment, self-fulfillment, wrong holds and unavailable substitutes fail
closed; retries preserve one debit/movement and existing reasons/consent. No
new expiry schedule or machine-readable policy cutoffs were invented. See
[PR4_LOCAL_REVIEW.md](PR4_LOCAL_REVIEW.md) for validation, source/dependency
boundaries and unresolved acceptance limits.

## Initial local F20 inventory receiving — 2026-12-04

PR5 is implemented locally in `vedam-inventory-pr5`, branch
`feat/f20-inventory-receiving`, from module head `43fc52e` (PR3 merged).
It covers merchandise drafts/variants, proposals, delivery/QC, independent
receipt decisions, checked-stock publication, per-variant counters, complete
item totals and stock history. PR4 #35 was still open and its fulfillment code
is not carried here. Count reconciliation is PR6. No PR5 commit/push/PR exists.
When authorized to publish, target `module/wallets-rewards`, prefix `[PR5]` and
add the `PR5` label. Read [PR5_LOCAL_REVIEW.md](PR5_LOCAL_REVIEW.md) for scope,
security contracts, local migration history, validation and acceptance limits.
The seven existing fixture failures, out-of-module SQL lint audit-call error,
OAuth staff acceptance and inherited dependency advisories remain open.

## PR3 review scope correction — 2026-12-04

PR3 #28 is now synchronized with module head `fad0dab`, which includes merged
PR2 #27. A normal conflict-free merge preserves history and isolates F19 in the
PR comparison. No application/database code changed during this review response;
existing F18 catalogue/security implementation belongs to the module base.
Only the F19 integration links, reservation flow, migration/tests and relevant
documentation should appear in PR3. PR4 remains separate local work and has not
been included. See the implementation log and PR3 review document for validation.

## Local F19 reservation flow — 2026-12-02

Local-only PR3 work is in `vedam-reservations-pr3` on
`feat/f19-reservation-flow`, temporarily including PR2 `bc0899a` until its merge.
The two new routes are `/rewards/reserve` (explicit exact-option price/terms
consent with durable request IDs) and `/rewards/reservations` (own requests and
snapshotted receipts/actual holds). New `reserve_reward_confirmed` delegates to
the existing command after atomic review/idempotency checks; migration
`20261201184621_f19_reservation_confirmation.sql` is applied locally only.
No new commit or push was made. PR4 owns the remaining staff/release/substitution
lifecycle. See [PR3_LOCAL_REVIEW.md](PR3_LOCAL_REVIEW.md) for local tests, concurrency
proof, browser-component scope and remaining baseline/Google acceptance limits.

## F18 Qodo review remediation — 2026-12-02

PR #27 adds safe shared authorization diagnostics, catalogue error codes and
sanitized diagnostic trace locations, meaningful drawer focus restoration, and
a scoped identifier-only F33 inventory preview RPC. The earlier platform-admin
empty-catalogue finding was not reproducible; four RLS regressions preserve
published-only admin reads without widening access. The new migration is
`20261201183458_f18_review_read_compatibility.sql`; public types include its wrapper.
Krishiv should review the Identity/F33/shared contract touch points before merge.
See the implementation log and updated PR2 security review for 38 catalogue/import
tests, three real-browser component scenarios and 160 relevant database checks.
The seven fixture failures, dependency advisories and full-app Google acceptance
remain open; the isolated browser harness does not bypass application auth.

## F18 PR2 integration status — 2026-12-01

PR #27 now includes the updated `module/wallets-rewards` base (`b8cefb4`),
including merged wallet PR #24. Both F17 and F18 documentation histories are
preserved. This status supersedes the earlier local-only/no-PR notes below;
catalogue code and its security migration are unchanged by the conflict resolution.
The dependency advisories, baseline fixture failures and Google browser acceptance
remain documented limitations.

## Local F18 security hardening — 2026-12-01

The later [PR2 security review](PR2_SECURITY_REVIEW.md) supersedes the initial
no-schema-change implementation note below. A local-only migration now aligns
catalogue Data API SELECT authorization with Rewards membership/staff capability;
31 database checks and 32 catalogue tests pass. Five inherited dependency audit
entries (two underlying advisories) remain unresolved. No PR has been raised.

## Local F18 catalogue implementation — 2026-12-01

Local work on `feat/f18-rewards-catalogue` adds `/rewards/catalogue` independently
of PR1. It reads published merchandise/benefits, approved terms, exact variants
and the caller's available VC under session/RLS and Rewards capability checks.
No reservation mutations, schema changes, invented reward kinds or live policy
resolutions are included. See the latest implementation-log entry for test
commands, the 29 new tests and 13 new transactional database checks. The seven
base fixture failures and authenticated Google browser acceptance remain open.
Per the user, this work has not been committed, pushed or raised as a PR.

## F17 review updates — 2026-12-01

PR #24's wallet route now applies the parent Rewards capability gate before any
wallet reads. Entry details resolve correction outcomes and same-wallet,
same-ledger reversal context under RLS. Loader diagnostics log only fixed
operations/messages and validated error codes. The wallet suite now has 39
passing tests, including the direct-access guard, source resolution and log
privacy regressions. See the implementation log and PR description for validation
and remaining acceptance limitations.

## F17 wallet implementation — 2026-11-30

PR1 on `feat/f17-wallet-history` adds the read-only member wallet at
`/rewards/wallet` under module 6. See the latest entry in
[IMPLEMENTATION_LOG.md](IMPLEMENTATION_LOG.md) for scope and reproducible tests.
`loadOwnWallet` resolves the user through server-validated Auth and reads existing
wallet/ledger tables under RLS; URL parameters cannot choose an owner or wallet.
It does not create awards, ledgers, grants or policy decisions. The original
header below/above records older foundation work; inspect source for current
feature inventory. Full-suite baseline fixture failures and deferred Google
browser sign-in remain outstanding acceptance limitations.

## Instructions for Future AI Coding Agents

All AI coding agents working in this repository **must strictly observe** the following rules:

1. **Read this document first:** Before executing any task, read this document to understand established patterns, schema rules, and constraints.
2. **Consult module-specific documentation:** Cross-reference requirements in [`docs/featureBook.md`](../featureBook.md) and module boundaries in [`docs/TEAM_DEVELOPMENT.md`](../TEAM_DEVELOPMENT.md).
3. **Inspect targeted files only:** Avoid rescanning the entire repository or repeating full schema audits. Inspect only the specific files, types, and database objects directly involved in the task.
4. **Verify context against code:** Always inspect the actual source code, route files, and generated types before assuming an API or component exists.
5. **Update documentation continuously:** After completing any task, update [`docs/engineering/IMPLEMENTATION_LOG.md`](IMPLEMENTATION_LOG.md) and update relevant sections of this document.
6. **Record architectural decisions and debt:** Document any new technical decisions, open ambiguities, or security risks discovered during implementation.
7. **Preserve module boundaries and contracts:** Never reassign module ownership, bypass RLS, create duplicate components/types, or invent ad-hoc database schemas.
8. **No unapproved remote Supabase operations:** Never run `supabase db push`, execute remote migrations, or reset databases without explicit human confirmation. Daily development defaults to local Supabase (`supabase start`).

---

## 1. Project Architecture & Technology Stack

| Layer               | Technology            | Version                                                     | Purpose / Conventions                                                                                                         |
| :------------------ | :-------------------- | :---------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------- |
| **Framework**       | Next.js App Router    | `16.4.6`                                                    | Server-first architecture, Turbopack, thin `src/app/` routes, domain logic in `src/features/`.                                |
| **UI Library**      | React                 | `19.3.0`                                                    | React 19 Server Components by default; Client Components (`"use client"`) only where interactive state is required.           |
| **Styling**         | Tailwind CSS / shadcn | `4.3.3` (Tailwind v4)                                       | Token-based theming in `src/app/globals.css`, Radix UI primitives in `src/components/ui/`, utility `cn()` from `@/lib/utils`. |
| **Language**        | TypeScript            | `^5`                                                        | Strict mode enabled, generated Supabase types in `src/types/database.ts`. No `any` shortcuts.                                 |
| **Data & Auth**     | Supabase              | `@supabase/ssr` `0.12.7`, `@supabase/supabase-js` `2.119.0` | PostgreSQL 17 locally, Supabase Auth (Google OAuth), Supabase Storage buckets, Row Level Security (RLS).                      |
| **Proxy / Session** | Next.js 16 Proxy      | `src/proxy.ts`                                              | Next.js 16 Proxy (renamed from deprecated `middleware.ts`) for session refresh and route pre-filtering.                       |
| **Quality**         | ESLint & Prettier     | `eslint` 9, `prettier` 3                                    | `eslint-config-next`, strict check via `npm run check`.                                                                       |
| **Package Manager** | npm                   | `package-lock.json`                                         | Use `npm ci` for consistent installation; do not install dependencies without human approval.                                 |

---

## 2. Repository Structure & Module Ownership

The repository strictly separates route handlers/pages (`src/app/`) from domain logic (`src/features/<module>/`).

```text
src/
├── app/
│   ├── (auth)/                  # Public auth routes (login, access-denied)
│   ├── (dashboard)/             # Protected authenticated dashboard routes (welcome, pod, missions)
│   │   ├── layout.tsx           # Shared protected server layout (enforces getUserAuthorization)
│   │   └── welcome/page.tsx     # Landing surface for authenticated and authorized members
│   ├── (public)/                # Public marketing / syllabus pages (Arya)
│   ├── api/                     # External Webhooks & API Route Handlers
│   ├── auth/callback/route.ts   # Supabase OAuth code exchange & authorization gate
│   ├── layout.tsx               # Root application layout
│   └── page.tsx                 # Root home redirect
├── config/
│   └── env.ts                   # Strict environment variable loader (getSupabaseEnv)
├── features/                    # Feature domain modules
│   ├── administration/          # Module 10 (Krishiv)
│   ├── contributions/           # Module 5 (Dev)
│   ├── identity/                # Module 2 (Krishiv)
│   ├── learning/                # Module 3 (Arya)
│   ├── mentorship/              # Module 4 (Arya)
│   ├── portfolio/               # Module 8 (Dev)
│   ├── projects/                # Module 7 (Anuruddha)
│   └── rewards/                 # Module 6 (Anuruddha)
├── lib/
│   ├── supabase/                # client.ts, server.ts, admin.ts
│   └── utils.ts                 # cn() styling helper
├── proxy.ts                     # Next.js 16 Proxy (session refresh & route pre-filter)
└── types/
    └── database.ts              # Generated PostgreSQL schema definitions
```

### Module Ownership Matrix

| Module | Module Name                               | Features                   | Owner         | Key Folders                            | Primary DB Domain                                                                                                                           |
| :----- | :---------------------------------------- | :------------------------- | :------------ | :------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------ |
| **1**  | Public Website                            | F01, F28                   | **Arya**      | `app/(public)/`, `learning/`           | `operations` (`content_*`)                                                                                                                  |
| **2**  | Identity, Applications & Onboarding       | F02–F04                    | **Krishiv**   | `identity/`, `(auth)/`, `src/proxy.ts` | `foundation`, `identity_and_admissions`, onboarding in `memberships_and_placements`, initial diagnostics in `learning`                      |
| **3**  | Learning                                  | F05–F07, F22               | **Arya**      | `learning/`                            | `learning` (sessions, missions, submissions, progress diagnostics)                                                                          |
| **4**  | Tracks, Pods, Mentorship & Support        | F08–F10                    | **Arya**      | `mentorship/`, placement UX            | `pods_mentorship_support`, tracks UX, pod operations                                                                                        |
| **5**  | Discovery, Contributions & Verification   | F11–F16, F33 (GitHub)      | **Dev**       | `contributions/`                       | `github_contributions`, `verification_scoring_appeals`, award RPCs in `wallets_rewards_inventory`                                           |
| **6**  | Wallets, Rewards, Inventory & Procurement | F17–F21, F37               | **Anuruddha** | `rewards/`                             | `wallets_rewards_inventory`, procurement in `operations` (`budget_lines`, `quotes`, `expenditures`)                                         |
| **7**  | Projects, Milestones & Graduation         | F23–F24                    | **Anuruddha** | `projects/`                            | `projects_assessments_graduation`                                                                                                           |
| **8**  | Portfolio, Recognition & Alumni           | F25, F26, F35              | **Dev**       | `portfolio/`                           | `portfolio_recognition_alumni`                                                                                                              |
| **9**  | Notifications & Settings                  | F27, F36 (user)            | **Arya**      | `mentorship/`, user settings           | `operations` (`notifications*`, user preferences)                                                                                           |
| **10** | Administration, Governance & Audit        | F29–F34, F38, F36 (system) | **Krishiv**   | `administration/`                      | `cohorts_and_tracks`, membership lifecycle, `operations` (`report_exports`, `system_settings`, `approval_*`, `import_jobs`), `audit_events` |

### Confirmed Cross-Module Seams

- **F04 Diagnostics:** Krishiv owns Onboarding & Initial Skill Diagnostics (admission -> onboarding pathway); Arya owns Ongoing Learning Progress & Mission Diagnostics.
- **F08 Placement:** Krishiv owns Placement Decisions & Track Transfers (authoritative membership data); Arya owns Pod Formation, Mentorship & Pod Operations UX.
- **F33 Imports:** Krishiv owns Programme, Admissions & Cohort Imports; Dev owns GitHub Repository & Contribution Imports.
- **F36 Settings:** Arya owns User-Facing Preferences; Krishiv owns System & Governance Settings.
- **F38 Approvals:** Krishiv owns the Shared Operational Approval Framework (`approval_requests`, `approval_decisions`); Anuruddha integrates with it for budgets and procurement.

### Product Workspaces vs Developer Modules

The PRD defines three product-facing workspace boundaries that structure how users interact with the platform:

- **`/app` — Student Experience:** Learner onboarding, missions, curriculum, peer pod engagement, student rewards wallet, and lifetime portfolio.
- **`/work` — Staff Operations:** Mentor reviews, pod unblocking, independent contribution scoring, appeals panel workflows, and event operations.
- **`/admin` — Programme Administration:** Cohort and calendar configuration, role delegation, policy lifecycle & approvals, data imports, and immutable audit inspection.

**Key Clarifications for Developers & AI Agents:**

1. **Workspaces are product boundaries, not developer module allocations:** A single developer module often contributes functionality, queries, and components to multiple workspaces (e.g. Module 2 contributes learner onboarding to `/app` and admissions review to `/work`/`/admin`; Module 6 contributes the student wallet to `/app` and inventory procurement to `/admin`).
2. **Ownership remains strictly module-based:** The existing 10 developer modules and their respective owners (Krishiv, Arya, Dev, Anuruddha) remain unchanged as documented in the Module Ownership Matrix above and [`docs/TEAM_DEVELOPMENT.md`](../TEAM_DEVELOPMENT.md).
3. **Evolutionary alignment without immediate route migration:** Workspace routing and navigation will progressively align with the PRD workspaces. This documentation clarification **does not trigger a navigation redesign, route restructuring, or immediate folder migration**.
4. **Implementation status:** Existing implementation is evolving; route placeholders under `src/app/(dashboard)` are being incrementally realized according to agreed module deliverables. Do not assume all three product workspaces are fully decoupled or built on disk today.

> [!WARNING]
> **Anti-Simplification Warning:** Under no circumstances should multi-stage workflows (contribution verification, appeals, ledger entries, finance approvals, inventory receiving, or scoped authorization) be collapsed into basic CRUD or happy-path shortcuts. Consult the authoritative invariants in [`AGENTS.md`](../../AGENTS.md#g-prd-invariants-and-business-rules-that-must-not-be-violated) and [`docs/featureBook.md`](../featureBook.md#cross-module-critical-workflows).

---

## 3. Supabase Client Architecture

The repository enforces strict separation between client-side, server-side, and administrative database clients:

### 1. Browser Client (`src/lib/supabase/client.ts`)

```typescript
import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseEnv } from "@/config/env";
import type { Database } from "@/types/database";

export function createClient() {
  const { url, anonKey } = getSupabaseEnv();
  return createBrowserClient<Database>(url, anonKey);
}
```

- Used exclusively inside Client Components (`"use client"`).
- Operates strictly under user JWT; subject to RLS.

### 2. Server Client (`src/lib/supabase/server.ts`)

```typescript
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getSupabaseEnv } from "@/config/env";
import type { Database } from "@/types/database";

export async function createClient() {
  const cookieStore = await cookies();
  const { url, anonKey } = getSupabaseEnv();

  return createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Components cannot write cookies; session refresh occurs in src/proxy.ts
        }
      },
    },
  });
}
```

- Used in Server Components, Server Actions, and Route Handlers.
- Operates under authenticated user credentials and enforces RLS.

### 3. Service Role Admin Client (`src/lib/supabase/admin.ts`)

- Marked with `import "server-only";`.
- Uses `SUPABASE_SERVICE_ROLE_KEY` (must **never** be prefixed with `NEXT_PUBLIC_`).
- Bypasses RLS entirely.
- **Strictly restricted:** Only for automated background workers (e.g. GitHub webhooks, scheduled reconciliations). Never use in UI actions to bypass authorization.

### 4. Next.js 16 Proxy (`src/proxy.ts`)

- Runs on matched routes prior to rendering.
- Refreshes auth tokens via `@supabase/ssr` `createServerClient`.
- Synchronizes cookies between incoming request and outgoing response headers.
- Pre-filters unauthenticated access to protected routes (`/welcome`, `/dashboard/:path*`), redirecting to `/login?returnTo=...`.
- Detailed database authorization (`getUserAuthorization`) is intentionally handled in `DashboardLayout` to keep proxy execution lightweight.

---

## 4. Database Migration Inventory

The local schema is constructed from **14 versioned migrations** in `supabase/migrations/`:

| Timestamp & Name                                     | Domain / Purpose          | Key Tables / Functions Created                                                                                                                                                                                                       |
| :--------------------------------------------------- | :------------------------ | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261114183338_foundation.sql`                      | Foundation & Security     | `profiles`, `profile_contact_details`, `role_grants`, `conflict_declarations`, `policies`, `policy_versions`, `policy_decisions`, `audit_events`. Command RPCs: `request_role_grant`, `decide_role_grant`, `approve_policy_version`. |
| `20261114183340_cohorts_and_tracks.sql`              | Cohorts & Calendars       | `cohorts`, `cohort_calendar_versions`, `cohort_calendar_pauses`, `cohort_phases`, `cohort_days`, `tracks`, `cohort_tracks`.                                                                                                          |
| `20261114183342_identity_and_admissions.sql`         | Identities & Applications | `institutional_identities`, `applications`, `application_status_events`. Triggers assert D07 & D08.                                                                                                                                  |
| `20261114183344_memberships_and_placements.sql`      | Enrolment & Tracks        | `cohort_memberships`, `membership_status_events`, `track_trials`, `track_preferences`, `track_placements`. RPCs: `decide_application`, `set_membership_status`, `place_in_track`.                                                    |
| `20261114183346_pods_mentorship_support.sql`         | Mentorship & Cases        | `pods`, `pod_memberships`, `office_hours`, `blockers`, `support_cases`, `support_case_details`, `support_case_notes`. Private helpers: `can_supervise_membership`, `can_read_case_content`.                                          |
| `20261114183348_learning.sql`                        | Sessions & Missions       | `sessions`, `session_attendance`, `missions`, `learning_submissions`, `learning_reviews`, `diagnostic_attempts`, `pathway_assignments`.                                                                                              |
| `20261114183350_github_contributions.sql`            | GitHub & PR Claims        | `github_accounts`, `github_login_history`, `repositories`, `repository_classifications`, `curated_issues`, `pull_requests`, `contribution_claims`.                                                                                   |
| `20261114183352_verification_scoring_appeals.sql`    | Reviews & Appeals         | `claim_evidence_checks`, `claim_reviews`, `claim_decisions`, `appeals`. Separation-of-duty controls.                                                                                                                                 |
| `20261114183355_wallets_rewards_inventory.sql`       | Wallets & Store           | `wallets`, `contribution_awards`, `xp_transactions`, `vc_transactions`, `vc_holds`, `reward_catalog_items`, `reward_reservations`, `inventory_items`. View: `wallet_balances`.                                                       |
| `20261114183357_projects_assessments_graduation.sql` | Capstones & Exit          | `projects`, `project_members`, `assessment_milestones`, `graduation_records`. RPC: `complete_graduation`.                                                                                                                            |
| `20261114183359_portfolio_recognition_alumni.sql`    | Portfolio & Alumni        | `portfolios`, `portfolio_items`, `portfolio_publications`, `recognition_badges`, `alumni_memberships`.                                                                                                                               |
| `20261114183401_operations.sql`                      | Operations & Admin        | `notifications`, `content_items`, `system_settings`, `approval_requests`, `approval_decisions`, `budget_lines`, `quotes`, `expenditures`, `import_jobs`, `report_exports`.                                                           |
| `20261114183403_storage.sql`                         | Storage Buckets           | Buckets: `avatars`, `learning-evidence`, `content-attachments`, `support-attachments`. Object policies scoped to `path_uuid`.                                                                                                        |
| `20261115120000_security_private_execute.sql`        | Security Hardening        | Revoked blanket `EXECUTE` on schema `private` from `public`, `anon`, `authenticated`. Re-granted only 39 explicit RLS predicates and INVOKER trigger functions.                                                                      |

---

## 5. Important Tables Grouped by Module

### Module 2: Identity, Applications & Onboarding

| Table Name                         | Primary Key                    | Key Foreign Keys & Constraints                                                               | RLS Enforcement                                                                                                                              |
| :--------------------------------- | :----------------------------- | :------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------- |
| `public.profiles`                  | `id uuid` (`auth.users.id`)    | Cascade delete on auth user delete                                                           | Own read/update (limited columns); cohort peers read basic metadata via `can_see_profile`.                                                   |
| `public.profile_contact_details`   | `user_id uuid` (`profiles.id`) | Cascade delete on profile delete                                                             | Own read/write; pod peers read only if `share_with_pod = true`.                                                                              |
| `public.institutional_identities`  | `id uuid`                      | `user_id -> profiles.id`, unique `(provider, subject)`                                       | Own read; governance/admin read; inserts assert **D08** resolved.                                                                            |
| `public.applications`              | `id uuid`                      | `applicant_id -> profiles.id`, `cohort_id -> cohorts.id`, unique `(applicant_id, cohort_id)` | Applicant reads/updates draft; admissions staff read scoped; submit asserts **D07** resolved.                                                |
| `public.application_status_events` | `id uuid`                      | `application_id -> applications.id`                                                          | Append-only status audit; applicant reads own, staff reads scoped.                                                                           |
| `public.cohort_memberships`        | `id uuid`                      | `cohort_id -> cohorts.id`, `user_id -> profiles.id`, unique `(cohort_id, user_id)`           | Primary student enrolment record. Read by member, pod peers, and scoped staff.                                                               |
| `public.membership_status_events`  | `id uuid`                      | `membership_id -> cohort_memberships.id`                                                     | Append-only membership status audit trail.                                                                                                   |
| `public.github_accounts`           | `id uuid`                      | `user_id -> profiles.id`, unique `github_user_id`                                            | Immutable `github_user_id` (bigint). Own read; verification staff read; asserts **D08** on insert.                                           |
| `public.github_login_history`      | `id uuid`                      | `github_account_id -> github_accounts.id`                                                    | Append-only history of GitHub handle renames.                                                                                                |
| `public.diagnostic_attempts`       | `id uuid`                      | `membership_id -> cohort_memberships.id`, unique attempt #                                   | Learner manages own draft (membership status `active` or `paused` enforced at trigger level); supervisors assess; self-assessment forbidden. |
| `public.pathway_assignments`       | `id uuid`                      | `membership_id -> cohort_memberships.id`, unique active                                      | Readiness route history (`foundation` vs `accelerated`).                                                                                     |

### Module 10: Administration, Governance, Reporting & Audit

| Table Name                        | Primary Key                | Key Foreign Keys & Constraints                                          | RLS Enforcement                                                                          |
| :-------------------------------- | :------------------------- | :---------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| `public.cohorts`                  | `id uuid`                  | `code text unique`, `intake_number unique`                              | Public reads published cohorts; programme staff manage draft/scoped cohorts.             |
| `public.cohort_calendar_versions` | `id uuid`                  | `cohort_id -> cohorts.id`, unique approved per cohort                   | Approved calendars public; curriculum leads draft/edit.                                  |
| `public.cohort_calendar_pauses`   | `id uuid`                  | `calendar_version_id -> cohort_calendar_versions.id`                    | GIST exclusion prevents overlapping pause intervals.                                     |
| `public.role_grants`              | `id uuid`                  | `user_id -> profiles.id`, `requested_by`, `decided_by`                  | Scoped capability model. Own read; governance/admin read; mutates via command RPCs only. |
| `public.conflict_declarations`    | `id uuid`                  | Single subject check (`subject_user_id`, `repository_id`, `project_id`) | Own read/insert; governance and verification leads read all.                             |
| `public.policies`                 | `id uuid`                  | `key text unique` (e.g. `consent`, `tiers`, `vc_rules`)                 | Catalogue public read; governance manages.                                               |
| `public.policy_versions`          | `id uuid`                  | `policy_id -> policies.id`, unique version #                            | Everyone reads approved; governance drafts; approved versions frozen.                    |
| `public.policy_decisions`         | `code text` (`D01`..`D12`) | Resolved by approved policy version                                     | Decision register; unresolved decisions block dependent operations.                      |
| `public.audit_events`             | `id bigint`                | `actor_id -> profiles.id`, `cohort_id -> cohorts.id`                    | Strictly append-only log; governance reads cohort scope; zero client insert/update.      |
| `public.system_settings`          | `key text`                 | Check constraint forbids secret-like keys                               | Platform admins manage; non-secret technical configuration only.                         |
| `public.approval_requests`        | `id uuid`                  | `cohort_id -> cohorts.id`, `requested_by -> profiles.id`                | Shared operational approvals; editing bumps `request_version`.                           |
| `public.approval_decisions`       | `id uuid`                  | `request_id -> approval_requests.id`, `decided_by -> profiles.id`       | Decided via `decide_approval_request` RPC; requester must recuse.                        |
| `public.import_jobs`              | `id uuid`                  | `cohort_id -> cohorts.id`, `requested_by`, `approved_by`                | Independent approval required before execution; creates draft state only.                |
| `public.import_job_rows`          | `id uuid`                  | `job_id -> import_jobs.id`, unique row #                                | Atomic row-level tracking and error reporting.                                           |
| `public.integration_sync_states`  | `integration text`         | Status: `ok`, `retrying`, `rate_limited`, `unavailable`                 | Freshness tracking; read by staff, written by service-role.                              |
| `public.report_exports`           | `id uuid`                  | `requested_by -> profiles.id`, `report_type text`                       | Log of role-scoped data exports; confidential text excluded.                             |

---

## 6. RLS and Authorization Architecture

1. **Deny-by-Default:** All 116 public tables have RLS enabled. Anonymous visitors have zero access unless explicitly granted on published views/tables.
2. **Capability = Role + Record Scope:** Staff privileges are evaluated using `private.has_role(roles, cohort_id, track_id, cohort_track_id, pod_id, repository_id, project_id)`.
3. **Command RPCs for Privileged Writes:** Client mutations that alter access, memberships, approvals, or wallets must call `public.*` `SECURITY DEFINER` RPCs (e.g. `supabase.rpc('decide_application', ...)`). The actor identity is derived strictly from `auth.uid()`; passing "act-as" IDs from the client is prohibited.
4. **Separation of Duties (SoD):** Enforced at the database constraint and RPC level:
   - Grant requesters and grantees cannot approve their own grants (`decided_by <> user_id and decided_by <> requested_by`).
   - Policy version drafters cannot approve the policy version (`approved_by <> drafted_by`).
   - Claim authors cannot score or finalize their own claims.
   - Approval requesters must recuse from deciding their own operational requests.
5. **Private Schema Protection:** Functions in `schema private` are internal helpers. Following migration `20261115120000`, authenticated users can only execute whitelisted RLS predicates and INVOKER trigger helpers. Mutators (`ensure_wallet`, `record_audit`, etc.) are callable only by postgres/service_role and DEFINER RPCs.

---

## 7. Authentication & Session Flow (Post-Task 01)

### Complete Flow Diagram

```mermaid
sequenceDiagram
    autonumber
    actor User as User Browser
    participant Proxy as Next.js 16 Proxy (src/proxy.ts)
    participant OAuth as Supabase Auth (Google)
    participant Callback as Callback Handler (src/app/auth/callback/route.ts)
    participant Layout as Dashboard Layout (src/app/(dashboard)/layout.tsx)
    participant DB as Supabase PostgreSQL (RLS)

    User->>OAuth: Sign in with Google
    OAuth-->>Callback: Redirect with OAuth code
    Callback->>DB: exchangeCodeForSession(code)
    Callback->>DB: getUserAuthorization(user.id)
    alt Unauthorized User (No Membership or Staff Role)
        Callback-->>User: Redirect 302 -> /access-denied
    else Authorized User (Active Student or Staff)
        Callback-->>User: Redirect 302 -> /welcome
    end

    User->>Proxy: Navigate to /welcome
    Proxy->>Proxy: Refresh session cookies & forward
    Proxy-->>Layout: Forward request to Dashboard Route
    Layout->>DB: auth.getUser()
    Layout->>DB: getUserAuthorization(user.id)
    alt Invalid Session
        Layout-->>User: Redirect 302 -> /login
    else Unauthorized Session
        Layout-->>User: Redirect 302 -> /access-denied
    else Authorized
        Layout-->>User: Render Dashboard Shell
    end
```

---

## 8. Shared TypeScript Contracts

The primary authorization contract is exported from `@/features/identity`:

```typescript
export interface UserAuthorizationResult {
  isAuthorized: boolean;
  isStudent: boolean;
  isStaff: boolean;
  cohortMemberships: Array<{
    id: string;
    cohort_id: string;
    status: Database["public"]["Enums"]["membership_status"];
    academic_year: number;
  }>;
  activeRoles: Array<{
    id: string;
    role: Database["public"]["Enums"]["app_role"];
    scope_type: Database["public"]["Enums"]["grant_scope_type"];
    scope_id: string | null;
  }>;
  error?: string;
}

export const PERMITTED_STAFF_ROLES: Database["public"]["Enums"]["app_role"][];

export async function getUserAuthorization(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<UserAuthorizationResult>;
```

---

## 9. Feature Readiness Matrix (Modules 2 & 10)

| Feature | Name                             | Status                                        | Gaps / Action Needed                                                                                                                                                                                                                                                                                                       |
| :------ | :------------------------------- | :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **F02** | Sign in and link identity        | **Overview Surface Implemented**              | Login UI, callback, and session gating work. Identity overview page (`/settings/profile`, `X02`) implemented with editable profile form and identity link cards. Linking to `institutional_identities` and `github_accounts` is cleanly gated with transparent Decision **D08** status notices.                            |
| **F03** | Apply and manage admission       | **Draft Engine Implemented**                  | Full draft engine, `/apply` page (P06), validation, autosave, and status cards complete. Live submission (`status = 'submitted'`) remains intentionally locked pending Decision **D07** (Consent Policy). Admissions queue viewer (`A02`) ready for wiring.                                                                |
| **F04** | Onboarding and diagnostics       | **Onboarding & Practical Engine Implemented** | Onboarding checklist UI (Days 0–14) with local persistence, diagnostic practical submission (`/onboarding`, `S06`), and readiness pathway display complete. Trigger guard immutability, self-assessment rejection, and `assign_pathway` RPC boundaries verified. Missing curriculum content disclosed transparently in UI. |
| **F29** | Report programme health          | **Schema Only**                               | DB logging tables exist. Needs metrics dashboard (`W01`, `A03`) and export logging Server Actions.                                                                                                                                                                                                                         |
| **F30** | Configure and run cohort         | **Schema Only**                               | DB tables and day mapping helpers exist. Needs cohort/calendar setup UI and resolution of Decision **D03** (Timezone/Start).                                                                                                                                                                                               |
| **F31** | Grant scoped roles and access    | **Partially Implemented**                     | DB RPCs and `getUserAuthorization` query exist. Needs admin role request/approval UI and governance bootstrap.                                                                                                                                                                                                             |
| **F32** | Version policies and approvals   | **Schema Only**                               | Versioning schema and D01–D12 register exist. Needs policy drafting UI and approval actions.                                                                                                                                                                                                                               |
| **F33** | Import and reconcile source data | **Schema Only**                               | Import job lifecycle exists in DB. Needs CSV/JSON planning sheet parser and preview UI.                                                                                                                                                                                                                                    |
| **F34** | Inspect the audit trail          | **Schema Only**                               | Append-only audit table and change triggers exist. Needs auditor inspection UI (`A07`).                                                                                                                                                                                                                                    |
| **F38** | Resolve operational approvals    | **Schema Only**                               | Approvals schema and version-checking RPC exist. Needs approvals inbox UI (`A04`, `W11`, `W09`).                                                                                                                                                                                                                           |

---

## 10. Unresolved Launch Decisions D01–D12

Operations depending on unresolved decisions are blocked at the database level by `private.assert_decision_resolved(code)`:

| Code    | Title                           | Description                                            | Blocked Live Action                                          |
| :------ | :------------------------------ | :----------------------------------------------------- | :----------------------------------------------------------- |
| **D01** | B1 contribution XP              | Disputed between 100 XP and 150 XP.                    | Blocks live B1 XP issuance.                                  |
| **D02** | Opening merchandise quantities  | Draft quotes coexist with proposed stock.              | Blocks store reservations against proposed stock.            |
| **D03** | Cohort start and timezone       | Asia/Kolkata vs America/Los_Angeles unset.             | Blocks cohort calendar publication.                          |
| **D04** | Approver roster and scope       | Initial operating approvers unnamed.                   | Blocks privileged actions without named grants.              |
| **D05** | Reservation expiry & collection | Hold duration and pickup rules undefined.              | Blocks offer publication.                                    |
| **D06** | Shared first-merge bonus        | Coauthor eligibility for once-per-member bonus.        | Holds ambiguous bonus claims.                                |
| **D07** | Consent and data retention      | Retention, withdrawal, and export policies unset.      | **Blocks admission application submissions (`F03`).**        |
| **D08** | Authentication & GitHub access  | Institutional identity provider and scopes unratified. | **Blocks institutional and GitHub account linking (`F02`).** |
| **D09** | Notification channels           | External email channel rules unconfirmed.              | Blocks external email deliveries.                            |
| **D10** | Pilot scale & service targets   | 100 students, 10 mentors proposed profile.             | Test profile only.                                           |
| **D11** | Repository revocation handling  | Merge-before-revocation handling unset.                | Holds affected claim reviews.                                |
| **D12** | Graduate & college-exit terms   | Benefit redemption windows undefined.                  | **Blocks graduation completion (`complete_graduation`).**    |

---

## 11. Known Technical Debt & Quality Status

1. **Repository Quality Verification:**
   - Full repository check passes cleanly: `npm run lint`, `npm run typecheck`, and `npm run check` (ESLint, TypeScript, Prettier) all succeed with zero errors. All Markdown files have been formatted to Prettier standards.
   - **Database Integration Coverage:** 4 pgTAP suites (`01_access_control`, `02_contributions_wallets_rewards`, `03_security_hardening`, and `04_learning_diagnostics_pathways`) provide 161 passing integration tests against PostgreSQL 17 (`npm run db:test`).
   - **Unit Test Coverage:** 4 test suites under `src/features/identity/__tests__/` provide 75 passing in-memory tests via `jiti`.
2. **Missing Test Runner Script in `package.json`:**
   - Unit tests are currently executed via `./node_modules/.bin/jiti src/features/identity/__tests__/auth-verification.test.ts`. An official test script (`npm test`) using an approved test runner should be configured with team approval.
3. **Multi-Policy Performance Warnings:**
   - Supabase advisor flags 69 multiple permissive SELECT policies. These represent intentional audience separation and are documented as acceptable performance debt.

---

## 12. Implementation Roadmap

1. **Task 01:** Implement Next.js 16 Proxy & Session Gate (**COMPLETED**).
2. **Task 02:** Establish Persistent Engineering Context (**COMPLETED**).
3. **Task 02.1:** Final Security and Change-Scope Review (**COMPLETED** - 22/22 unit tests passing).
4. **Task 03:** Module 2 Readiness & Safe Implementation Planning (**COMPLETED**).
5. **Task 04:** F03 Admission Application Draft Engine & UI Scaffolding (**COMPLETED** - 20/20 unit tests passing, `/apply` live).
6. **Task 05:** F02 Identity Overview & Account Link Status Surface (**COMPLETED** - 15/15 unit tests passing, `/settings/profile` live).
7. **Task 06:** F04 Onboarding Checklist & Initial Diagnostics Practical (**COMPLETED** - 16/16 unit tests passing, `/onboarding` live).
8. **Task 07:** Two-Person Governance Bootstrap & Policy Resolution (Module 10 - Ratify D07 & D08).
9. **Task 08:** Live Application Submission & Identity Linking Activation (Modules 2 & 10).
10. **Task 09:** F30 Cohort Setup & Calendar Publication (Module 10).
11. **Task 10:** F31 Scoped Role Grant Administration UI (Module 10).
12. **Task 11:** F38 Operational Approvals Inbox (Module 10).
13. **Task 12:** F33 Programme Planning Data Import Engine (Module 10).
14. **Task 13:** F29/F34 Programme Health Reporting & Audit Trail Viewer (Module 10).

## PR4 local review audit — 8 December 2026

Re-audited published fixes 7402f9f/7923a73. Added local consent-version replay
protection, deadline recheck after stock locks, validated proxy return context and
owner-scoped retired-original item resolution; documented migration chain.
50 lifecycle and 103 earlier app/Auth checks, 281 DB assertions, six races, six
browser scenarios and eight actual proxy redirects passed; check/build/clean
reset/security advisor passed. Full DB run retains the same seven baseline
fixture failures (27 files/660 assertions). Details and limitations:
`docs/engineering/PR4_LOCAL_REVIEW.md`. These follow-ups are included in the review-fix commit;
PR5/PR6 unchanged. Another developer must approve before merge.

## PR5 compatibility update — 8 December 2026

Merged reviewed PR4 5742016 normally; extended validated proxy context to all
three inventory routes and added versioned consent integration assertions.
18 inventory/50 lifecycle/103 earlier app checks, 348 DB assertions, 10 races,
8 browser scenarios and 30 actual proxy redirects passed, as did check/build,
clean reset and security advisor. Full DB: same seven baseline failures
(28 files/727 assertions). PR5 remains draft, depends on PR4 #35 merging first.
Evidence: `docs/engineering/PR5_LOCAL_REVIEW.md`. PR6 unchanged.

## PR5 review readiness — 9 December 2026

PR4 #35 merged at 425a803; its files match reviewed 5742016. Merged actual module
head into PR5 normally and verified the inventory-only diff. All PR4 review fixes
remain present; no new implementation gap found. Updated dependency/readiness
notes. Fresh validation: 171 app/Auth tests, 348 DB assertions, 10 races, 8 browser
cases, 30 proxy redirects, check/build/reset/security scan passed. Full database
suite retains seven baseline fixture failures (28 files/727 assertions).
See `docs/engineering/PR5_LOCAL_REVIEW.md`; PR6 unchanged.

## PR6 local compatibility update — 8 December 2026

Preserved local PR6 and advanced its base to PR5 c3223e2/PR4 5742016. Combined
consent and suspension guards, extended reconciliation proxy context, and added
blocked-consent integration assertions/schema validation in browser checks.
184 app/Auth tests, 431 DB assertions, 14 races, 12 browser cases and 45 actual
proxy redirects passed; check/build/clean reset/security advisor passed. Full
DB: same seven baseline fixture failures (29 files/810 assertions). Evidence:
`docs/engineering/PR6_LOCAL_REVIEW.md`. No PR6 commit/push/PR; PR4/PR5 unchanged.

## PR6 draft preparation — 9 December 2026

User authorized PR6 draft after implementation audit. Base synchronized with
PR5 4a8ab6e; PR4 merged, PR5 #36 remains the merge prerequisite. No new code gap
found. Fresh checks: 184 app/Auth, 431 DB assertions, 14 races, 12 browser cases,
45 proxy redirects, check/build/reset/security scan passed. Full DB keeps the
same seven baseline fixture failures (29 files/810 assertions). Draft title
prefix/label PR6; target module/wallets-rewards. See PR6_LOCAL_REVIEW.md.
