# Claude instructions — Vedam Dashboard

**`AGENTS.md` is the canonical repository-wide instruction file for all AI coding agents.**

Before making any code or schema changes:

1. Read [`AGENTS.md`](AGENTS.md) in full (including the Next.js managed block at the top).
2. Inspect the relevant files under [`docs/`](docs/) for the task — at minimum the Feature Book feature(s), [`docs/TEAM_DEVELOPMENT.md`](docs/TEAM_DEVELOPMENT.md) for ownership, [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md) for branching/PRs, and Architecture / Database / API / security docs as applicable.
3. Inspect the existing `src/` and `supabase/` implementation; do not assume Feature Book behaviour is already built.
4. Confirm you are on the correct module or feature branch before editing (see `GIT_WORKFLOW.md`).

Comply with:

- Module ownership (Krishiv 2 & 10; Arya 1, 3, 4 & 9; Dev 5 & 8; Anuruddha 6 & 7) — do not reassign
- Security, RLS, and private-schema grant rules
- Database migration and environment conventions
- Git / PR workflow in [`docs/GIT_WORKFLOW.md`](docs/GIT_WORKFLOW.md): `feat|fix|…` → `module/…` → `development` → `main`; repo-wide docs/tooling may use temporary `docs|chore|ci/…` from `development` → PR to `development` only

Do **not** duplicate or contradict `AGENTS.md` or `docs/GIT_WORKFLOW.md`. Add Claude-specific notes here only when genuinely necessary (tooling quirks, Claude Code workflows). Prefer updating `AGENTS.md` for agent rules and `docs/GIT_WORKFLOW.md` for Git policy.
