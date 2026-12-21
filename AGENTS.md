<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Vedam Dashboard — AI agent instructions

Canonical repository-wide instructions for every AI coding agent working in this repo. Prefer these rules over generic training defaults. When Claude-specific tooling is used, also read `CLAUDE.md` (it points here and must not contradict this file).

---

## A. Project overview

**Vedam Cohort Dashboard** (package name `vedam-dashboard`) helps students follow a 180-day software cohort and helps the operating team run teaching, open-source contribution review, rewards, and graduation. Product behaviour is defined in [`docs/featureBook.md`](docs/featureBook.md) (features F01–F38).

**Primary users (roles are capability + scope, not bare names):** public visitors, applicants, students/graduates, pod mentors, track/curriculum/technical leads, independent scorers, verification leads, appeals panel, event ops, rewards/finance, community publishers, governance, platform admins, and narrow integration workers. See the Feature Book role tables.

**Technology stack (from `package.json` and config):**

| Layer | Actual choice |
| ----- | ------------- |
| Framework | Next.js **16.4.6** App Router |
| UI | React **19.3**, TypeScript, Tailwind CSS **v4**, shadcn/ui (Radix), `lucide-react` |
| Backend | Next.js Route Handlers + Server Actions (no separate API server) |
| Data / Auth / Storage | Supabase (`@supabase/ssr`, `@supabase/supabase-js`), PostgreSQL 17 locally |
| Quality | ESLint `eslint-config-next`, Prettier |
| Package manager | **npm** (`package-lock.json`; prefer `npm ci`) |

**Architectural principles:**

- Thin `src/app/` routes; domain logic in `src/features/<module>/`.
- Database is the authorization boundary: RLS + scoped `role_grants` + `SECURITY DEFINER` command RPCs using `auth.uid()`.
- Privileged writes go through `supabase.rpc(...)`; do not reinvent them in app code.
- Append-only ledgers, decisions, and audit — corrections are linked reversals / superseding rows.
- Unresolved Feature Book decisions **D01–D12** block dependent live actions; never hard-code contested policy values.
- Public / private / confidential data boundaries from the Feature Book must be preserved.

---

## B. Source of truth and documentation

Use this priority order:

1. **[`docs/featureBook.md`](docs/featureBook.md)** — product requirements and feature definitions (F01–F38), roles, business rules, unresolved D01–D12.
2. **[`docs/TEAM_DEVELOPMENT.md`](docs/TEAM_DEVELOPMENT.md)** — module ownership, confirmed cross-module decisions, first deliverables.
3. **[`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md)** — canonical Git branching, PR targets, and merge hierarchy (module-based).
4. **[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)**, **[`docs/DATABASE_GUIDE.md`](docs/DATABASE_GUIDE.md)**, **[`docs/API_CONVENTIONS.md`](docs/API_CONVENTIONS.md)**, **[`docs/database-security-audit.md`](docs/database-security-audit.md)**, **[`docs/TEAM_ONBOARDING.md`](docs/TEAM_ONBOARDING.md)** — technical conventions, schema, security, setup.
5. **Existing implementation** (`src/`, `supabase/migrations/`, tests) — what is currently built.

Rules for agents:

- Do **not** invent product requirements or silently change agreed ownership/decisions.
- If requirements conflict or are unclear, **flag the ambiguity** and ask; do not make unilateral product or policy decisions.
- If documentation and implementation disagree, **document the conflict** in your summary and follow the stricter security / architecture constraint (see section K).

Schema authority for database shape is `supabase/migrations/`. Do not treat aspirational docs as proof that UI or APIs already exist.

---

## C. Team ownership

Preserve ownership **exactly**. Do **not** reassign modules.

| Owner | Modules | Features (summary) |
| ----- | ------- | ------------------ |
| **Krishiv** | 2, 10 | F02–F04; F29–F34, F38; system/governance settings portion of F36; `src/proxy.ts` / `(auth)/` when wired |
| **Arya** | 1, 3, 4, 9 | F01, F28; F05–F07, F22; F08–F10; F27; user-facing F36 |
| **Dev** | 5, 8 | F11–F16; F25, F26, F35; GitHub/contribution imports under F33 |
| **Anuruddha** | 6, 7 | F17–F21, F37; F23–F24 |

Exact feature ↔ folder ↔ DB domain mappings: [`docs/TEAM_DEVELOPMENT.md`](docs/TEAM_DEVELOPMENT.md) ownership matrix.

**Folder ownership today:**

| Path | Owner |
| ---- | ----- |
| `src/features/identity/`, `src/features/administration/`, `(auth)/`, session/`proxy` wiring | Krishiv |
| `src/app/(public)/`, `src/features/learning/`, `src/features/mentorship/` | Arya |
| `src/features/contributions/`, `src/features/portfolio/` | Dev |
| `src/features/rewards/`, `src/features/projects/` | Anuruddha |

**Confirmed splits** (do not “simplify”): F04 diagnostics (Krishiv onboarding vs Arya mission); F08 placement decisions (Krishiv) vs pod UX (Arya); F33 imports (Krishiv programme vs Dev GitHub); F36 settings (Arya user prefs vs Krishiv system); F38 approvals (Krishiv framework) vs F21 procurement (Anuruddha, must integrate); F25/F26/F35 all Dev.

Rules:

- Each developer owns assigned modules end-to-end (UI, actions, module schemas, primary migrations).
- Do not modify another developer’s module without coordination.
- Cross-module work must respect agreed boundaries and authoritative data flows.
- Shared contracts/interfaces require prior coordination.
- Never mock `role_grants` or bypass RLS to unblock frontend work.

---

## D. Architecture and code conventions

Based on the **actual** repository and agreed docs:

### Layout that exists

```text
src/
├── app/                 # Routes: page.tsx home scaffold; (public)| (auth)| (dashboard)| api are placeholders (.gitkeep)
├── features/            # identity, learning, mentorship, contributions, rewards, projects, portfolio, administration — currently .gitkeep only
├── components/ui/       # shadcn primitives (e.g. button.tsx)
├── components/layout/   # placeholder
├── components/shared/   # placeholder
├── lib/supabase/        # client.ts, server.ts, admin.ts
├── lib/utils.ts         # re-exports cn()
├── config/env.ts
├── hooks/               # placeholder
└── types/database.ts    # generated from local schema
```

### Conventions

- **Next.js App Router** — keep route files thin; put domain logic in `src/features/<module>/`.
- **TypeScript** — prefer generated `Database` types; do not use `any` as a shortcut.
- **React 19** — Client Components only where needed; browser Supabase client only in client code.
- **Tailwind v4** + existing tokens in `src/app/globals.css`; use `cn()` from `@/lib/utils`.
- **Supabase clients:**
  - `@/lib/supabase/client` — browser
  - `@/lib/supabase/server` — cookie session (user JWT, RLS)
  - `@/lib/supabase/admin` — `server-only` service role (bypasses RLS); integration workers only
- **API style:** follow [`docs/API_CONVENTIONS.md`](docs/API_CONVENTIONS.md). Prefer Server Actions for dashboard mutations; Route Handlers for webhooks/external HTTP. There are **no** Route Handlers or Server Actions implemented yet (`src/app/api/` is empty).
- **Auth checks:** use `supabase.auth.getClaims()` (not `getSession()` alone) once auth is wired.
- **Zod** is the **agreed** validation library for client and server input. Each module owns its schemas. Server-side validation and authorization remain mandatory. **Zod is not installed yet** — do not assume it is in `package.json`; installing it is a separate, approved task. Until then, validate explicitly and reject unknown fields.
- **Suggested** feature internals (from Architecture, not yet present on disk): `components/`, `actions/`, `queries/`, `types/`, `index.ts`. Create these when implementing a module; do not invent alternate top-level trees.
- Path alias: `@/*` → `src/*`.
- Add UI primitives with `npx shadcn@latest add <component>` into `src/components/ui/`.

Do not invent folder structures, env vars, APIs, or DB columns that are not in migrations/docs/implementation.

---

## E. Database and Supabase rules

**Mandatory:**

- Every schema change is a **versioned** migration under `supabase/migrations/`.
- Never edit an already-applied migration to change DB state; add a new migration.
- Never use the service-role client in browser/client code.
- Never expose service-role keys or secrets via `NEXT_PUBLIC_*`.
- Server-side authorization is mandatory even when using the admin client (admin is not “fix auth”).
- RLS stays enabled and correctly configured for protected tables (116 public tables are RLS-enabled in the current schema).
- Never bypass RLS or authorization to make a feature work.
- Never introduce broad grants on private functions — **forbidden:** `GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA private TO authenticated` (see security audit V1–V4 and hardening migration `20261115120000_security_private_execute.sql`).
- Follow [`docs/database-security-audit.md`](docs/database-security-audit.md) and [`docs/DATABASE_GUIDE.md`](docs/DATABASE_GUIDE.md).
- Do **not** run `supabase db push` or deploy remote migrations without **explicit human approval**. Prefer `--dry-run` when previewing.
- Do **not** use production Supabase for routine development or testing.

**Environments:**

| Environment | Use |
| ----------- | --- |
| Local Supabase (`supabase start`) | Default daily development |
| Shared non-production Supabase | Integration testing and demos only |
| Production | Controlled, explicitly approved deployment only |

Data API exposes only `public` and `graphql_public` (`supabase/config.toml`). The `private` schema is for helpers, not clients.

Privileged writes: `public.*` command RPCs; actor from `auth.uid()`; never pass “act as” user ids from the client.

After schema PRs: `npm run db:reset`, `npm run db:test`, `npm run db:types` as appropriate. Migration authors regenerate `src/types/database.ts`.

---

## F. Authentication, authorization and privacy

- Authentication ≠ authorization. A signed-in user still needs scoped `role_grants` / membership / RPC checks.
- Enforce permissions on the **server** and in the **database**. Hiding UI is never sufficient authorization.
- Follow Feature Book role and **record-scope** boundaries.
- Preserve public / private / confidential boundaries (no roster, wallets, private evidence, raw rubrics, support notes, or finances on public surfaces).
- Portfolio publication requires **item-level consent**; respect withdrawal and consented showcases only (Module 8 / Dev).
- Never expose confidential student, reviewer, or administrative data in responses or logs.
- Do not introduce mock authentication, fake grants, or insecure shortcuts.
- Session refresh via `src/proxy.ts` is **documented but not implemented yet** (Identity / Krishiv). Server client comments already note cookie refresh must land there.
- Integration workers (service role) must not authorize awards or change policy.

---

## G. PRD Invariants and business rules that must not be violated

From the Feature Book, PRD, and database architecture — do **not** simplify, bypass, or reinterpret.

> [!WARNING]
> **Anti-Simplification Guardrail:** Never reduce multi-stage workflows into basic CRUD or happy-path shortcuts. The following operational domains must strictly follow their full domain lifecycles: contribution awards, independent verification & scoring, appeals & reviewer recusal, award correction & reversal, wallet/ledger operations, reward reservation & fulfillment, inventory receiving & reconciliation, finance approvals, scoped authorization, audit logging, and portfolio consent/withdrawal.

### PRD Invariants

#### 1. Contribution integrity
- GitHub events and PR evidence do not automatically constitute contribution awards.
- Contribution verification, quality scoring, reviewer requirements, award decisions, appeals, and corrections are distinct operational stages.
- Eligibility must be evaluated according to the applicable PRD rules, including merge-date eligibility (repository eligibility active on merge date).
- Required independent reviews and reviewer conflict/recusal rules must not be bypassed (B3/B4 require two independent reviews; B4 also requires senior review; owners and conflicted reviewers recuse).

#### 2. Learning and rewards separation
- Learning completion or acceptance must never automatically generate contribution XP or VC.
- XP and VC are separate systems: XP is persistent and non-spendable; VC is an internal catalogue redemption reference.
- Spending VC must never reduce contribution XP.

#### 3. Identity and access control
- Immutable GitHub user ID is canonical identity; usernames and handles can change.
- Authorization must be capability-based and respect resource/record scope (global, cohort, track, pod).
- Role membership alone must not grant unrestricted access.
- Revoked access must immediately stop authorizing subsequent requests.
- Sensitive actions must follow applicable independent approval rules (separation of duties).

#### 4. Financial and inventory integrity
- Proposed inventory is not received inventory and cannot be treated as available or redeemable stock; imports create drafts until confirmed.
- Reward reservations, VC holds, fulfillment, and final debit must follow the PRD transaction lifecycle: available VC = posted VC − active holds.
- VC is held at reservation (with inventory stock) and must only be permanently debited upon confirmed fulfillment. Cancellation or expiration releases holds.
- Financial states (proposed, approved, committed, actual) must remain distinct where applicable.

#### 5. History and privacy
- Awards, corrections, reversals, and audit history must preserve complete traceability; do not silently overwrite historical decisions.
- Ledger history is strictly append-only; corrections use linked reversals and superseding rows. Clients must never directly INSERT or mutate `audit_events`.
- Portfolio visibility must honor item-level student consent and withdrawal.
- Private cases, evidence, finance data, rubrics, and sensitive records must follow scoped visibility rules.
- Graduation must not automatically grant mentor or staff permissions.

### Canonical business rules

1. One **primary track** per student after placement.
2. Accepting **learning evidence** must **never** automatically create contribution XP or VC.
3. GitHub **immutable user ID** is canonical; handles/usernames can change.
4. A **closed** PR is not necessarily a **merged** PR; unmerged PRs cannot earn credits.
5. Contribution eligibility must respect **repository state at merge time** (eligibility effective on merge date).
6. **B3/B4** verification requires **two independent reviews**; **B4** also requires **senior review**.
7. Reviewer **conflicts** and **appeals** require recusal (owners/conflicted reviewers; original decision makers recuse from appeals).
8. **XP** is persistent and **non-spendable**.
9. **VC** is an internal catalogue reference — not transferable or cash-redeemable.
10. Available VC = posted VC − **active holds**.
11. VC is **held at reservation** (with stock) and **debited only on confirmed fulfillment**.
12. **Proposed** stock quantities are **not** redeemable stock; imports create drafts until confirmed.
13. Awards must be **idempotent** (one award per PR; retries return the original; coauthor shares total one approved award).
14. Corrections preserve **append-only** history via **linked reversals** / corrections — no silent rewrite of ledger rows.
15. **Audit** records must not be silently modified or deleted; clients must not INSERT into `audit_events`.
16. Unresolved **D01–D12** (e.g. B1 XP amount) block dependent live issuance — wait for approved `policy_versions`.
17. Integration/GitHub import paths cannot authorize XP/VC or publish policy.

---

## H. Git and pull request workflow

**Canonical policy:** [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md). Cursor also loads [`.cursor/rules/git-workflow.mdc`](.cursor/rules/git-workflow.mdc). Do not contradict those files.

Summary (full detail in `GIT_WORKFLOW.md`):

- Permanent branches only: `main` (production) and `development` (integration). No separate `prod` / `production` branch.
- Module branches: `module/<module-name>`, always created from latest `development`.
- Module task branches: `feat|fix|refactor|docs|test/<name>`, always created from the owning **module** branch — never from `main`. Do not create **feature** branches from `development`.
- Exception: repository-wide documentation, CI, shared tooling, and global config (not owned by one module) may use a temporary `docs|chore|ci/…` branch from `development` with PR → `development` only.
- PR hierarchy: feature → module → `development` → `main`. Module feature PRs must not target `development` or `main`. Module/feature/temporary docs branches must not merge directly into `main`.
- Ownership and recommended `module/…` names: [`docs/TEAM_DEVELOPMENT.md`](docs/TEAM_DEVELOPMENT.md) + mapping table in `GIT_WORKFLOW.md` (do not reassign modules).
- At least one other developer must review each PR.
- `npm run check` and `npm run build` must pass before merge; database changes include versioned migrations (+ tests/types as needed).
- Coordinate shared schema/API/shared-file and cross-module work before coding.
- Never commit `.env.local`, API keys, credentials, or other secrets.
- Keep PRs focused and reasonably small.
- Agents: check current branch first; never force-push; never delete branches without approval; never switch branches with uncommitted user changes; ask before shared-branch/remote Git ops; stop and explain if on the wrong branch. Do not commit, push, merge, or deploy unless the human explicitly asks.

---

## I. Validation and testing

Commands from `package.json`:

| Command | Purpose |
| ------- | ------- |
| `npm run check` | lint + typecheck + format:check — run before every PR |
| `npm run build` | production build |
| `npm run lint` / `lint:fix` | ESLint |
| `npm run typecheck` | `next typegen` then `tsc --noEmit` (prefer over bare `tsc`) |
| `npm run format` / `format:check` | Prettier |
| `npm run db:reset` | reset local DB from migrations + seed |
| `npm run db:test` | pgTAP under `supabase/tests/database/` |
| `npm run db:types` | regenerate `src/types/database.ts` from local schema |

Current DB tests: `01_access_control`, `02_contributions_wallets_rewards`, `03_security_hardening`.

Rules:

- Run relevant tests for changed functionality.
- Run `npm run check` (and `npm run build` when appropriate) before claiming readiness.
- Run `npm run db:test` (after reset if needed) when migrations, RLS, RPCs, or security behaviour change.
- **Never claim a test passed unless it was actually executed.**
- Add regression coverage for bug fixes (pgTAP for authz/RPC bugs).
- Do not weaken or remove tests merely to make a PR pass.

---

## J. AI agent operating rules

1. Before implementing, read the relevant Feature Book feature(s) and confirm module ownership in `TEAM_DEVELOPMENT.md`. Confirm the current Git branch matches that module per `docs/GIT_WORKFLOW.md`; if not, stop and explain.
2. Inspect existing implementation and migrations before changing files.
3. Prefer small, incremental changes over large rewrites.
4. Do not install new dependencies without a clear reason and **human approval** (includes Zod).
5. Do not casually modify migrations, auth, RLS, permissions, or security-sensitive code.
6. Never delete existing functionality without explicit justification.
7. Do not create duplicate components, utilities, types, or database objects.
8. Do not invent APIs, database columns, or environment variables.
9. Do not use `any` when proper TypeScript types can be defined.
10. Do not suppress TypeScript, ESLint, or test errors without justified, reviewed reason.
11. Do not change unrelated files.
12. Do not commit, push, merge, deploy, or run destructive commands (including remote `db push`, production resets) unless explicitly instructed.
13. If work crosses module boundaries, name the owners and coordinate the interface first.
14. If a requirement is unclear, ask rather than guess.
15. After implementation, summarize: changed files, decisions, tests run (with real results), remaining risks/ambiguities.

---

## K. Current project status

**Do not claim Feature Book functionality is implemented.**

### Established foundation (implemented)

- Next.js app scaffold: root layout, home page placeholder, globals, ESLint/Prettier.
- Typed Supabase clients: `client` / `server` / `admin` + `config/env.ts`.
- Full domain schema: 14 migrations, RLS, command RPCs, storage buckets, private-execute hardening.
- Generated `src/types/database.ts`.
- pgTAP suites for access control, contributions/wallets, security hardening.
- shadcn `button` primitive; feature/route folders as placeholders.
- Team and architecture documentation under `docs/`.

### Not implemented yet (planned)

- Feature UI and domain logic under `src/features/*` (folders are `.gitkeep` only).
- Auth routes, dashboard shell, public marketing pages (route groups are empty placeholders).
- `src/proxy.ts` session refresh (referenced in docs and server client comments; **file absent**).
- Route Handlers / Server Actions / API routes.
- Zod dependency and schemas (agreed; not installed).
- Hosting/production deployment wiring beyond planned Vercel notes.

### Unresolved product/policy items

- Feature Book **D01–D12** (see Database Guide).
- Operational items in TEAM_DEVELOPMENT “Still unresolved” (shared non-prod access ops, Zod package layout, graduation↔alumni UX seam, etc.).

### Known doc ↔ implementation / doc ↔ doc tensions

Agents must **flag** these rather than silently “fixing” them:

| Topic | Tension | Follow |
| ----- | ------- | ------ |
| Env / daily DB | Root `README.md` still emphasizes filling `.env.local` from “the team’s Supabase project”; team docs mandate **local** Supabase for daily work | Prefer [`docs/TEAM_ONBOARDING.md`](docs/TEAM_ONBOARDING.md) / TEAM_DEVELOPMENT environment strategy; never use production for routine dev |
| Hosting | README lists Vercel as current; Architecture says Vercel **planned** | Treat production hosting as planned unless deployment config appears in-repo |
| Feature folders | Architecture describes a rich feature layout; disk has `.gitkeep` only | Scaffold when building; do not assume code exists |
| `src/proxy.ts` | Docs/clients refer to it; file missing | Identity module deliverable; do not fake auth elsewhere |
| Zod | Docs say standardize on Zod; not in `package.json` | Agree in code reviews; install only with approval |
| Feature Book | Spec is a **proposed** product (v1.0); schema encodes rules early | Implement against Feature Book + migrations; do not invent unresolved Dxx values |

When in doubt: **security and RLS constraints win** over convenience, and **ownership docs win** over ad-hoc file placement.
