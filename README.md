# Vedam Cohort Dashboard

Vedam Cohort Dashboard is a web application for running a 180-day software cohort. It brings learners, mentors, reviewers, and programme operators into one place across admissions, learning, pod mentorship, open-source contribution verification, XP/VC wallets and rewards, capstones/graduation, portfolios, and programme governance.

Product requirements are specified in [docs/featureBook.md](docs/featureBook.md) (features F01–F38, open policy decisions D01–D12).

## Tech stack

| Area            | Choice                                                                            |
| --------------- | --------------------------------------------------------------------------------- |
| Framework       | [Next.js 16](https://nextjs.org/docs) (App Router)                                |
| UI              | React 19, TypeScript, Tailwind CSS v4, [shadcn/ui](https://ui.shadcn.com) (Radix) |
| Validation      | Zod                                                                               |
| Backend         | Next.js Route Handlers and Server Actions                                         |
| Database / Auth | Supabase PostgreSQL (local & hosted), `@supabase/ssr`, Storage                    |
| Quality         | ESLint (`eslint-config-next`), Prettier, pgTAP (`supabase test db`)               |
| Package manager | npm (`package-lock.json`)                                                         |
| Hosting         | Vercel (planned / configured per environment)                                     |

## Prerequisites

- **Node.js 20.9+** (CI runs Node 20) and **npm**
- **Git**
- **Docker** and the **[Supabase CLI](https://supabase.com/docs/guides/local-development)** for running the local database, migrations, and pgTAP tests

## Local setup

1. Clone and install dependencies:

   ```bash
   git clone https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard.git
   cd vedam_cohert_dashboard
   npm ci
   ```

   Use `npm ci` for routine setup so your versions match `package-lock.json`.

2. Start local Supabase (first run pulls images and applies all migrations + seed data):

   ```bash
   supabase start
   ```

3. Configure environment variables:

   ```bash
   cp .env.example .env.local
   ```

   Fill in `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` from `supabase status` (for local dev) or your non-production Supabase project. Add GitHub credentials if you are testing GitHub OAuth / App / webhook integrations.

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open <http://localhost:3000>.

## Environment variables

Copy `.env.example` to `.env.local`. Never commit `.env.local` or real secrets. Anything prefixed with `NEXT_PUBLIC_` is bundled into browser JavaScript.

| Variable                        | Scope            | Description                                                                                                          |
| ------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Browser + server | Supabase project URL (`http://127.0.0.1:54321` locally).                                                             |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + server | Supabase public client / publishable key.                                                                            |
| `SUPABASE_SERVICE_ROLE_KEY`     | Server only      | Service-role key that bypasses RLS. Never expose to the client or prefix with `NEXT_PUBLIC_`.                        |
| `GITHUB_APP_ID`                 | Server only      | GitHub App ID for server-side PR/issue reads (F12).                                                                  |
| `GITHUB_APP_INSTALLATION_ID`    | Server only      | GitHub App installation ID for tracked repositories.                                                                 |
| `GITHUB_APP_PRIVATE_KEY`        | Server only      | GitHub App private key with newlines escaped as `\n`.                                                                |
| `GITHUB_OAUTH_CLIENT_ID`        | Server only      | GitHub OAuth App client ID for "Connect GitHub" (`read:user`, callback `<origin>/api/integrations/github/callback`). |
| `GITHUB_OAUTH_CLIENT_SECRET`    | Server only      | GitHub OAuth App client secret.                                                                                      |
| `GITHUB_WEBHOOK_SECRET`         | Server only      | Secret used to verify incoming GitHub webhook deliveries.                                                            |

## Commands

### Application

| Command                | What it does                                                      |
| ---------------------- | ----------------------------------------------------------------- |
| `npm run dev`          | Start the Next.js development server on port 3000.                |
| `npm run build`        | Build the production bundle.                                      |
| `npm run start`        | Serve the production build locally.                               |
| `npm run lint`         | Run ESLint.                                                       |
| `npm run lint:fix`     | Run ESLint and auto-fix issues where possible.                    |
| `npm run typecheck`    | Run `next typegen && tsc --noEmit` (prefer this over bare `tsc`). |
| `npm run format`       | Format all files with Prettier.                                   |
| `npm run format:check` | Verify Prettier formatting without writing changes.               |
| `npm run check`        | Run `lint`, `typecheck`, and `format:check`. Run before every PR. |

Add new shadcn/ui primitives into `src/components/ui/` with:

```bash
npx shadcn@latest add <component>
```

### Database (Supabase CLI + Docker)

| Command                               | What it does                                                              |
| ------------------------------------- | ------------------------------------------------------------------------- |
| `supabase start`                      | Start the local Supabase stack.                                           |
| `npm run db:reset`                    | Rebuild the local DB from `supabase/migrations/` and `supabase/seed.sql`. |
| `npm run db:test`                     | Run the pgTAP test suite under `supabase/tests/database/`.                |
| `npm run db:types`                    | Regenerate `src/types/database.ts` from the local schema and format it.   |
| `supabase migration new <name>`       | Create a new versioned migration (never edit already-applied ones).       |
| `supabase db lint`                    | Lint SQL / PLpgSQL database functions.                                    |
| `supabase db advisors`                | Run Supabase security and performance advisors.                           |
| `supabase db push --remote --dry-run` | Preview pending migrations against a linked remote project.               |

## Repository structure

```text
src/
├── app/                        # Next.js App Router (keep route files thin)
│   ├── (public)/               # Public pages (programme, events, showcase)
│   ├── (auth)/                 # Auth routes (login, apply, access-denied)
│   ├── (dashboard)/            # Authenticated learner, mentor, staff, and admin desks
│   ├── api/                    # Route Handlers (e.g. GitHub integration & webhooks)
│   ├── globals.css             # Tailwind v4 & theme tokens
│   ├── layout.tsx              # Root layout
│   └── page.tsx                # Root entry page
├── components/
│   ├── ui/                     # shadcn/ui primitives
│   ├── layout/                 # App shell, navigation rail, sidebar
│   └── shared/                 # Shared cross-feature UI components
├── features/                   # Domain modules (components, actions, queries, schemas, types)
│   ├── administration/
│   ├── contributions/
│   ├── identity/
│   ├── learning/
│   ├── mentorship/
│   ├── notifications/
│   ├── portfolio/
│   ├── projects/
│   ├── public-content/
│   ├── recognition/
│   └── rewards/
├── lib/
│   ├── supabase/
│   │   ├── client.ts           # Browser client (Client Components)
│   │   ├── server.ts           # Server client (cookie session, RLS-enforced)
│   │   └── admin.ts            # Service-role client (`server-only`, integration workers only)
│   └── utils.ts                # `cn()` helper
├── config/env.ts               # Environment variable helpers
├── hooks/                      # Shared React hooks
├── proxy.ts                    # Session refresh middleware / proxy
└── types/database.ts           # Generated Supabase types (`npm run db:types`)

supabase/
├── config.toml                 # Supabase CLI configuration
├── migrations/                 # Versioned SQL migrations
├── tests/database/             # pgTAP security, RLS, and RPC test suites
└── seed.sql                    # Local seed data

.github/workflows/
├── ci.yml                      # Lint, typecheck, format check, and production build
├── close-linked-issues.yml     # Closes `Closes #N` / `Fixes #N` / `Resolves #N` issues on PR merge
└── issue-assign.yml            # Self-assigns/unassigns issues via `/assign` and `/unassign` comments

docs/                           # Architecture, database, API, team, and UI documentation
```

## Architecture & security rules

- **Database is the authorization boundary.** Every public table enforces Row Level Security (RLS). A role name alone grants nothing — access requires an active, approved `role_grants` row for the relevant scope (global, cohort, track, pod, repository, or project).
- **Read through RLS, write through commands.** Reads use `@/lib/supabase/server` (or `@/lib/supabase/client` on the client). Privileged mutations (awards, reversals, reservations, role grants, approvals, placements) go through `public.*` `SECURITY DEFINER` RPCs via `supabase.rpc(...)`, deriving the actor from `auth.uid()`.
- **Auth checks on the server.** Always verify users with `supabase.auth.getClaims()`, never `getSession()` alone.
- **Append-only history.** Ledgers, decisions, reviews, and `audit_events` are append-only. Corrections use linked reversals or superseding rows. Clients never insert directly into `audit_events`.
- **Admin client discipline.** `@/lib/supabase/admin` bypasses RLS and imports `server-only`. Use it only for narrow integration workers (GitHub webhooks, scheduled jobs), never to bypass authorization.
- **Unresolved policy decisions (`policy_decisions` D01–D12).** Dependent live actions fail closed with `Blocked: policy decision Dxx ... is unresolved` until an approved `policy_versions` row resolves them via `approve_policy_version`.

### Bootstrapping initial governance approvers

Privileged grants require governance approval. Once per fresh environment, seed the initial two governance members (decision D04) from the Supabase SQL editor after those users have signed in:

```sql
insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at)
values
  ('<governance-member-a>', 'governance', 'global', 'Initial roster (D04)', '<platform-admin>', 'active', '<governance-member-b>', now()),
  ('<governance-member-b>', 'governance', 'global', 'Initial roster (D04)', '<platform-admin>', 'active', '<governance-member-a>', now());
```

Subsequent grants should go through `request_role_grant` and `decide_role_grant`.

## CI & GitHub automation

- **CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)):** Runs `npm ci`, `npm run check`, and `npm run build` on pull requests and pushes to `main`, `development`, and `module/**`.
- **Issue auto-close ([`.github/workflows/close-linked-issues.yml`](.github/workflows/close-linked-issues.yml)):** When a PR is merged (including into `development` or `module/*`, where GitHub's native auto-close does not trigger), any open issues referenced with `Closes #N`, `Fixes #N`, or `Resolves #N` in the PR body are commented on and closed.
- **Issue self-assignment ([`.github/workflows/issue-assign.yml`](.github/workflows/issue-assign.yml)):** Commenting `/assign` (or `/assign me`) on an issue assigns the commenter; `/unassign` removes them.

## Branching & PR workflow

- `main` is production and receives merges from `development`.
- `development` is the integration branch.
- Create short-lived `feat/*`, `fix/*`, `refactor/*`, `docs/*`, `test/*`, `chore/*`, or `ci/*` branches (or `module/*` integration branches) and open PRs rather than pushing directly to `main` or `development`.
- Before opening a PR, run `npm run check` and `npm run build` (plus `npm run db:reset`, `npm run db:test`, and `npm run db:types` if you changed SQL migrations).

## Maintainer documentation

| Document                                                                                                 | Purpose                                                           |
| -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| [docs/featureBook.md](docs/featureBook.md)                                                               | Product requirements (F01–F38), roles, and open decisions D01–D12 |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)                                                             | System architecture and module boundaries                         |
| [docs/DATABASE_GUIDE.md](docs/DATABASE_GUIDE.md)                                                         | Schema domains, RLS patterns, RPCs, and migrations                |
| [docs/database-security-audit.md](docs/database-security-audit.md)                                       | Security hardening invariants and `private` schema rules          |
| [docs/API_CONVENTIONS.md](docs/API_CONVENTIONS.md)                                                       | Server Action and Route Handler conventions                       |
| [docs/TEAM_DEVELOPMENT.md](docs/TEAM_DEVELOPMENT.md)                                                     | Module ownership and cross-module boundaries                      |
| [docs/TEAM_ONBOARDING.md](docs/TEAM_ONBOARDING.md)                                                       | Local environment setup and day-1 checklist                       |
| [docs/engineering/VEDAM_ENGINEERING_CONTEXT.md](docs/engineering/VEDAM_ENGINEERING_CONTEXT.md)           | Engineering context and domain invariants                         |
| [docs/engineering/F21_F33_BUDGET_IMPORT_CONTRACT.md](docs/engineering/F21_F33_BUDGET_IMPORT_CONTRACT.md) | Budget import contract (F21/F33)                                  |
| [docs/ui/README.md](docs/ui/README.md)                                                                   | UI design system, tokens, accessibility, and component guidelines |
