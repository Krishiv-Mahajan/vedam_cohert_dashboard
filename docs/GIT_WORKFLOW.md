# Git workflow — module-based branching

**Canonical source of truth** for Git branching, pull requests, and merge order in this repository.

Other docs (`AGENTS.md`, `CLAUDE.md`, `TEAM_DEVELOPMENT.md`, `TEAM_ONBOARDING.md`, `README.md`, `.cursor/rules/`) must reference this file and must not contradict it.

Module **ownership** (who owns which Feature Book modules) remains in [`TEAM_DEVELOPMENT.md`](TEAM_DEVELOPMENT.md). This document does **not** reassign owners.

---

## Permanent branches

Exactly two permanent branches:

| Branch        | Role                                                                 |
| ------------- | -------------------------------------------------------------------- |
| `main`        | **Production.** Only receives merges from `development` via PR.      |
| `development` | **Integration.** Receives merges from module branches after testing. |

Rules:

- There is **no** separate `prod`, `production`, or additional long-lived integration branch.
- Do **not** rename or delete `main` or `development`.
- Do **not** commit or push directly to `main` or `development`.
- Do **not** merge feature or module branches directly into `main`.

---

## Hierarchy

```text
main
  |
  └── development
        |
        ├── module/<module-name>
        │      ├── feat/<feature-name>
        │      ├── fix/<bug-name>
        │      ├── refactor/<change-name>
        │      ├── docs/<documentation-name>
        │      └── test/<test-name>
        │
        ├── docs/<repo-wide-docs>          ← temporary; see exception below
        ├── chore/<repo-wide-tooling>      ← temporary; see exception below
        └── …other module branches…
```

Default merge order (module work):

```text
Feature / fix / refactor / docs / test branch
      |
      | PR
      v
Module branch
      |
      | Module integration and testing
      | PR
      v
development
      |
      | Full integration testing
      | PR
      v
main  →  Production
```

Repo-wide documentation / tooling exception merge order:

```text
Temporary docs|chore|ci|… branch (from development)
      |
      | PR
      v
development
      |
      | PR
      v
main
```

---

## Recommended module branch names

Align `module/<name>` with the ownership matrix in [`TEAM_DEVELOPMENT.md`](TEAM_DEVELOPMENT.md). Do not invent a second ownership scheme.

| Module | Name (from ownership matrix)                              | Module branch                       | Owner     |
| ------ | --------------------------------------------------------- | ----------------------------------- | --------- |
| 1      | Public Website                                            | `module/public-website`             | Arya      |
| 2      | Identity, Applications and Onboarding                     | `module/identity-admissions`        | Krishiv   |
| 3      | Learning                                                  | `module/learning`                   | Arya      |
| 4      | Tracks, Pods, Mentorship and Support                      | `module/tracks-pods-mentorship`     | Arya      |
| 5      | Open Source Discovery, Contributions and Verification     | `module/contributions-verification` | Dev       |
| 6      | Wallets, Rewards, Inventory and Procurement               | `module/wallets-rewards`            | Anuruddha |
| 7      | Projects, Milestones, Capstones and Graduation            | `module/projects-graduation`        | Anuruddha |
| 8      | Portfolio, Recognition and Alumni                         | `module/portfolio-recognition`      | Dev       |
| 9      | Notifications and Settings                                | `module/notifications-settings`     | Arya      |
| 10     | Programme Administration, Governance, Reporting and Audit | `module/programme-administration`   | Krishiv   |

If the team later splits a large module into more than one `module/…` branch, keep the **same owner** and document the split in the PR / team channel. Do not reassign modules.

---

## Creating branches

### Module branches

Always create from the latest `development`:

```bash
git checkout development
git pull origin development
git checkout -b module/<module-name>
git push -u origin module/<module-name>
```

- One module branch represents one major project module (see table above).
- Module branches are **integration** branches for that module only.
- Developers work under their assigned module branch; multiple people may open separate feature branches under the same module.

### Feature and task branches (module work)

For work that belongs to one product module, always create from the corresponding **module** branch — **not** from `main`, and **not** from `development` (except the narrow exception below):

```bash
git checkout module/<module-name>
git pull origin module/<module-name>
git checkout -b feat/<feature-name>   # or fix/…, refactor/…, docs/…, test/…
git push -u origin feat/<feature-name>
```

Allowed prefixes:

| Prefix      | Use                          |
| ----------- | ---------------------------- |
| `feat/`     | New behaviour                |
| `fix/`      | Bug fix                      |
| `refactor/` | Internal restructuring       |
| `docs/`     | Documentation only           |
| `test/`     | Tests / test infrastructure  |
| `chore/`    | Tooling / non-product chores |
| `ci/`       | CI configuration             |

Examples: `feat/google-auth`, `fix/login-redirect`, `docs/identity-onboarding`.

### Exception: repository-wide documentation and shared tooling

Repository-wide documentation, CI, shared tooling, and global configuration changes that **do not belong to one module** may use a **temporary** branch created directly from `development` (for example `docs/git-workflow-rules` or `chore/eslint-config`).

Rules for this exception:

- Branch from the latest `development` only (never from `main`).
- Prefer prefixes `docs/`, `chore/`, or `ci/` and a name that makes the repo-wide scope obvious.
- Open the PR **into `development`** (not into a module branch, and not into `main`).
- Do **not** use this path for feature UI, domain logic, schema, or module-owned docs that clearly sit under one owner.
- The branch remains temporary: delete it after merge; do not treat it as a permanent branch.
- This exception does **not** allow feature branches from `development`, direct commits to `development`/`main`, or merging temporary branches into `main`.

```bash
git checkout development
git pull origin development
git checkout -b docs/<short-description>
git push -u origin docs/<short-description>
# PR base = development
```

---

## Pull requests

1. Module feature/fix/refactor/docs/test branches open PRs into their **module** branch.
2. Those module-scoped task branches must **not** target `development` or `main`.
3. After module implementation and testing, open a PR from the **module** branch into `development`.
4. Repo-wide docs/tooling/CI temporary branches (exception above) open PRs into **`development`** only.
5. Run full integration checks on `development`.
6. Only merge `development` → `main` through a PR after those checks pass.
7. Never merge a module, feature, or temporary docs/tooling branch directly into `main`.
8. At least **one other developer** must review each PR (prefer a different module owner for shared/schema PRs).
9. Quality gate before merge: `npm run check` and `npm run build`. If SQL changed: `npm run db:reset`, `npm run db:test`, and `npm run db:types`.
10. Keep PRs focused; coordinate shared schema/API/shared-file changes before coding.
11. Never commit `.env.local`, API keys, credentials, or other secrets.

Cross-module product changes must be coordinated with the relevant module owners (see [`TEAM_DEVELOPMENT.md`](TEAM_DEVELOPMENT.md)).

---

## Keeping module branches updated

When `development` receives changes from other modules:

1. Decide whether your module needs those changes.
2. If yes, merge `development` into your module branch in a controlled way:

   ```bash
   git checkout module/<module-name>
   git pull origin module/<module-name>
   git fetch origin
   git merge origin/development
   # resolve conflicts carefully
   # run relevant tests (npm run check / db tests as needed)
   git push origin module/<module-name>
   ```

3. Do **not** overwrite another developer’s work.
4. Do **not** force-push shared module branches.
5. Do **not** rebase shared branches without explicit team approval.
6. Resolve conflicts carefully and run relevant tests afterward.

---

## AI agent rules

All AI agents working in this repository must:

1. Check the current Git branch before making changes.
2. Identify the module being worked on (ownership matrix + this mapping).
3. Ensure the current branch belongs to that module (`module/…` or a `feat|fix|refactor|docs|test/…` branch created from it), **or** is an approved repo-wide `docs|chore|ci/…` temporary branch from `development`.
4. Never create a **feature** branch directly from `main` or `development`. Repo-wide docs/tooling/CI temporary branches from `development` are the only exception (see above).
5. Never commit directly to `main` or `development`.
6. Never merge or push to another module’s branch without authorization.
7. Never create additional permanent production or development branches.
8. Never force-push.
9. Never delete branches without explicit approval.
10. Never switch branches while uncommitted user changes exist.
11. Ask before performing operations that could affect shared branches or remote state.
12. Do not commit, push, merge, or deploy unless the human explicitly asks.

If the agent is on an incorrect branch, it must **stop and explain** — not silently switch branches.

---

## Emergency exception

Merging a feature or module branch directly into `main` is forbidden except when **explicitly authorized** as an emergency by the project lead. After any such emergency, realign `development` with `main` using a safe fast-forward or controlled merge so integration does not drift.
