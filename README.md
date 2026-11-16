# Vedam Cohort Dashboard

Vedam Dashboard is a web application for the Vedam cohort. It brings learners, mentors and administrators into one place, organised into feature modules: identity, learning, mentorship, contributions, rewards, projects, portfolio and administration.

This repository currently contains the project foundation only. Business features are built inside `src/features/` by the module owners.

## Tech stack

| Area            | Choice                                             |
| --------------- | -------------------------------------------------- |
| Framework       | [Next.js 16](https://nextjs.org/docs) (App Router) |
| Language        | TypeScript (strict mode)                           |
| Styling         | Tailwind CSS v4                                    |
| UI components   | [shadcn/ui](https://ui.shadcn.com) (Radix, Nova)   |
| Backend         | Next.js Route Handlers and Server Actions          |
| Database        | Supabase PostgreSQL                                |
| Auth / Storage  | Supabase Auth, Supabase Storage                    |
| Hosting         | Vercel                                             |
| Package manager | npm                                                |
| Code quality    | ESLint (`eslint-config-next`), Prettier            |

## Prerequisites

- Node.js **20.9 or newer** (required by Next.js 16; the current LTS is recommended)
- npm (bundled with Node.js)
- Git
- Access to the team's Supabase project (ask the project lead for the keys)

## Local setup

```bash
git clone https://github.com/Krishiv-Mahajan/vedam_cohert_dashboard.git
cd vedam_cohert_dashboard
npm ci
cp .env.example .env.local   # then fill in the values
npm run dev
```

Open <http://localhost:3000>.

Use `npm ci` (not `npm install`) for a normal setup. It installs exactly what is in `package-lock.json`, so everyone gets the same dependency versions. Only use `npm install <package>` when you intentionally add or update a dependency, and commit the updated `package-lock.json` with it.

## Environment variables

Copy `.env.example` to `.env.local`. `.env.local` is ignored by Git and must never be committed.

| Variable                        | Where it is used | Description                                                                                                        |
| ------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`      | Browser + server | Project URL from Supabase → Project Settings → API.                                                                |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Browser + server | The public client key. Either the legacy `anon` key or the newer publishable key (`sb_publishable_...`) works.     |
| `SUPABASE_SERVICE_ROLE_KEY`     | Server only      | Bypasses Row Level Security. Never expose it to the browser, never prefix it with `NEXT_PUBLIC_`, never commit it. |

Anything prefixed with `NEXT_PUBLIC_` is bundled into JavaScript sent to the browser, so treat those values as public. On Vercel, set the same variables under Project → Settings → Environment Variables.

## Commands

| Command                | What it does                                                      |
| ---------------------- | ----------------------------------------------------------------- |
| `npm run dev`          | Start the development server on port 3000.                        |
| `npm run build`        | Create a production build (also type-checks the app).             |
| `npm run start`        | Serve the production build locally.                               |
| `npm run lint`         | Run ESLint.                                                       |
| `npm run lint:fix`     | Run ESLint and auto-fix what it can.                              |
| `npm run typecheck`    | Generate Next.js route types, then run `tsc --noEmit`.            |
| `npm run format`       | Format all files with Prettier.                                   |
| `npm run format:check` | Check formatting without writing changes.                         |
| `npm run check`        | Lint, type-check and format-check in one go. Run before every PR. |

Use `npm run typecheck` rather than a bare `npx tsc --noEmit`. Next.js generates some global types (for example `LayoutProps` and `PageProps`) into `.next/types`, and a bare `tsc` fails on a fresh clone until those types exist.

To add a shadcn/ui component:

```bash
npx shadcn@latest add <component>   # e.g. card, input, dialog
```

Components are copied into `src/components/ui/` and are owned by this repository.

## Repository structure

```text
src/
├── app/                    # Next.js App Router (routes only, keep logic thin)
│   ├── (public)/           # Public pages (route group, no URL segment)
│   ├── (auth)/             # Sign-in / sign-up pages
│   ├── (dashboard)/        # Authenticated dashboard pages
│   ├── api/                # Route Handlers
│   ├── globals.css         # Tailwind + shadcn theme tokens
│   ├── layout.tsx          # Root layout
│   └── page.tsx            # Home page
├── components/
│   ├── ui/                 # shadcn/ui primitives (generated, then owned by us)
│   ├── layout/             # App shell: sidebar, header, navigation
│   └── shared/             # Reusable components used by several features
├── features/               # One folder per module; each owns its components,
│   ├── identity/           #   server actions, queries and types
│   ├── learning/
│   ├── mentorship/
│   ├── contributions/
│   ├── rewards/
│   ├── projects/
│   ├── portfolio/
│   └── administration/
├── lib/
│   ├── supabase/
│   │   ├── client.ts       # Browser client (Client Components)
│   │   ├── server.ts       # Server client (Server Components, Actions, Route Handlers)
│   │   └── admin.ts        # Service-role client, server-only
│   └── utils.ts            # `cn()` class-name helper
├── hooks/                  # Shared React hooks
├── types/
│   └── database.ts         # Generated Supabase types (npm run db:types)
└── config/
    └── env.ts              # Validated access to environment variables

supabase/
├── config.toml             # Supabase CLI configuration
├── migrations/             # Versioned SQL migrations, one per domain
├── tests/database/         # pgTAP tests (npm run db:test)
└── seed.sql                # Local seed data

public/                     # Static assets
```

Empty folders contain a `.gitkeep` file so Git tracks them. Delete it once the folder has real files.

Route groups such as `(dashboard)` organise routes without changing the URL. Note that `src/app/page.tsx` already serves `/`, so do not also add `page.tsx` directly inside `(public)/`.

### Using Supabase

```ts
// Server Component, Server Action or Route Handler
import { createClient } from "@/lib/supabase/server";
const supabase = await createClient();

// Client Component ("use client")
import { createClient } from "@/lib/supabase/client";
const supabase = createClient();
```

`@/lib/supabase/admin` uses the service role key and imports `server-only`, so the build fails if it is ever imported into browser code.

Session refresh (`src/proxy.ts`) is not wired up yet. It belongs to the identity module and should follow the official guide: [Supabase SSR with Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs). On the server, protect pages with `supabase.auth.getClaims()`, not `getSession()`.

## Database

The schema lives in `supabase/migrations/`, one migration per domain. The [Feature Book](docs/featureBook.md) is the requirements source; feature IDs (F01-F38) and decision IDs (D01-D12) in comments refer to it.

| Migration                         | Domain                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------- |
| `foundation`                      | Profiles, scoped role grants, conflicts, versioned policies, D01-D12, audit log |
| `cohorts_and_tracks`              | Cohorts, calendar versions, phases, programme days, tracks                      |
| `identity_and_admissions`         | Institutional identities, applications                                          |
| `memberships_and_placements`      | Memberships, track trials/preferences, track placement history                  |
| `pods_mentorship_support`         | Pods, mentor scoping, office hours, blockers, support cases                     |
| `learning`                        | Sessions, versioned missions, learning evidence and reviews, diagnostics        |
| `github_contributions`            | GitHub accounts, repositories and eligibility, PRs, contribution claims         |
| `verification_scoring_appeals`    | Evidence checks, independent reviews, rubric scores, decisions, appeals         |
| `wallets_rewards_inventory`       | XP and VC ledgers, holds, awards, corrections, rewards, stock, reservations     |
| `projects_assessments_graduation` | Projects and verification, milestones/capstones, graduation                     |
| `portfolio_recognition_alumni`    | Portfolios, consent and publication, recognition, alumni                        |
| `operations`                      | Notifications, content, settings, approvals, budgets, imports, reporting        |
| `storage`                         | Storage buckets and object policies                                             |

### Rules every developer should know

- **Deny by default.** Every table has RLS. Anonymous visitors only see explicitly published data. A role name alone grants nothing: access is an active, approved `role_grants` row for a scope (cohort, track, pod, repository, project).
- **Read through RLS, write through commands.** Reads use the user's session client. Privileged changes (awards, reversals, reservations, grants, approvals, placements) go through the `public.*` command functions, called with `supabase.rpc(...)`. They take the actor from `auth.uid()` and enforce separation of duties. Never pass a user id to "act as" someone.
- **Never edit history.** Ledgers, decisions, reviews, audit events and status histories are append-only. Corrections are linked reversals or superseding records.
- **Use the admin client sparingly.** The service role bypasses RLS. Use it only for integration work (GitHub webhooks, imports, scheduled expiry), never to work around a policy.
- **Helper functions** used by policies live in the non-exposed `private` schema. Guard triggers that call `private.is_api_write()` must be `security invoker`.

### Unresolved policy decisions

Open decisions from the Feature Book are rows in `policy_decisions` (D01-D12). Operations that depend on one fail with `Blocked: policy decision Dxx ... is unresolved` instead of using a hidden default. For example, B1 awards wait for D01, calendar launch for D03, reward publication for D05 and graduation for D12. Values such as tier XP/VC, rubric criteria, issue-claim duration and offer terms live in approved `policy_versions` and are never hard-coded. A decision is resolved by approving a policy version with `approve_policy_version(..., p_resolves_decisions => array['D01'])`.

### Bootstrapping the first approvers

Every privileged action needs an approved grant, and grants are approved by governance. Seed the first two governance members (decision D04) once per environment, from the Supabase SQL editor, after they have signed in:

```sql
insert into public.role_grants (user_id, role, scope_type, reason, requested_by, status, decided_by, decided_at)
values
  ('<governance-member-a>', 'governance', 'global', 'Initial roster (D04)', '<platform-admin>', 'active', '<governance-member-b>', now()),
  ('<governance-member-b>', 'governance', 'global', 'Initial roster (D04)', '<platform-admin>', 'active', '<governance-member-a>', now());
```

After that, use `request_role_grant` and `decide_role_grant`.

### Database commands

These need the [Supabase CLI](https://supabase.com/docs/guides/local-development) and Docker.

| Command                               | What it does                                                          |
| ------------------------------------- | --------------------------------------------------------------------- |
| `supabase start`                      | Start the local Supabase stack.                                       |
| `npm run db:reset`                    | Rebuild the local database from migrations and `seed.sql`.            |
| `npm run db:test`                     | Run the pgTAP database tests.                                         |
| `npm run db:types`                    | Regenerate `src/types/database.ts` from the local schema.             |
| `supabase migration new <name>`       | Create a new migration. Never edit a migration that has been applied. |
| `supabase db lint`                    | Type-check database functions.                                        |
| `supabase db advisors`                | Run Supabase security and performance advisors.                       |
| `supabase db push --remote --dry-run` | Preview which migrations would be applied to the linked project.      |

## Contribution workflow

Canonical Git policy: [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md). Ownership: [`docs/TEAM_DEVELOPMENT.md`](docs/TEAM_DEVELOPMENT.md).

1. Update `development`, then work on your `module/<module-name>` branch (created from `development` if needed).
2. From the module branch, create `feat|fix|refactor|docs|test/<short-description>` — never branch features from `main` or `development`.
3. Keep changes inside your module (`src/features/<module>`) where possible. Discuss changes to shared code (`components/`, `lib/`, `config/`) with the team first.
4. Run `npm run check` and `npm run build` before pushing. If you changed the database, also run `npm run db:reset`, `npm run db:test` and `npm run db:types`.
5. Open a PR into your **module** branch. After module testing, PR the module into `development`; after full integration, PR `development` into `main`. Request at least one review from another developer.
6. Never commit `.env.local`, keys or other secrets. Never push directly to `main` or `development`.
