# Design principles

Foundational visual and UX rules for the Vedam Cohort Dashboard. Every module UI should pass these before inventing a local pattern.

**Labels used in this doc set**

| Label            | Meaning                                                                    |
| ---------------- | -------------------------------------------------------------------------- |
| **BRANDBOOK**    | Official Vedam Brandbook Capsule — must follow                             |
| **FEATURE BOOK** | Product behaviour / privacy / workflow — must follow                       |
| **OBSERVED**     | Measured on live Vedam properties (research, 15 Nov 2026)                  |
| **PROPOSED**     | Dashboard UI decision — team standard until superseded in the decision log |

---

## 1. Product context

- This is a **website within the Vedam ecosystem** for the student developer community and programme staff.
- Scope is the Feature Book (F01–F38): learning, open-source contributions, rewards, projects, portfolio, operations.
- Out of scope for current UI: community social feed, robotics/hardware LMS assumptions, commercial freelancing workflows.
- The research PDF may say “LMS”; in this repo the product name is **Vedam Cohort Dashboard** / **Vedam Dashboard**.

---

## 2. Visual direction (PROPOSED)

**“Institutional warmth, engineered calm.”**

A daily-use operational product that is unmistakably Vedam (violet spine, orange→violet accents, human voice) while staying quiet and predictable where work happens.

| Do                                                                       | Don’t                                                       |
| ------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Lavender-grey canvas, white cards, one warm hero zone per student screen | Paint whole pages with brand gradient or pastels            |
| Electric Violet for actions and selection only                           | Use violet for success/error/warning                        |
| Soft portal-like surfaces for Learn                                      | Toy-like 36px radii on dense workbench tables               |
| Motivational copy in empty/hero spots                                    | Marketing glow shadows, scroll-jacking, autoplay decoration |
| Dense, calm queues for Review / Ops / Admin                              | A second visual brand for staff                             |

---

## 3. Brand rules (BRANDBOOK)

### Logo

- Use official logo assets only; never alter colours, hierarchy, fonts, outlines, shadows, skew, stretch, or extra shapes.
- Maintain **≥ 30% of logo size** as clear space.
- Preferred on light/white or dark/black; follow Brandbook placement ratios by layout.
- Auth screens: brand panel + product sign-in (portal precedent). App: top-bar logo with clear space.

### Colour meaning (product application)

| Colour          | Hex                        | Role in product UI                                                                   |
| --------------- | -------------------------- | ------------------------------------------------------------------------------------ |
| Electric Violet | `#8A18FF`                  | Primary actions, active nav/tab, focus rings, in-app links                           |
| Deep Violet     | `#2B135C`                  | Strong headings on light, dark surfaces                                              |
| Orange          | `#F97D03`                  | Gradient endpoint; celebration / public Apply CTAs — not default in-app primary fill |
| Brand gradient  | Orange → Violet (diagonal) | Thin bars, button borders, progress/celebration accents — **never behind body text** |

Secondary Brandbook colours (`#0C0931`, `#1D1856`, `#E80074`, `#C200DB`, `#00CFE5`) and neutrals (`#1E1E1E`, `#A7A7A7`, `#F9F9F9`, `#F8F3EA`) are reserved for the uses listed in [`DESIGN_TOKENS.md`](DESIGN_TOKENS.md). Do not invent new brand hexes.

### Typography (BRANDBOOK)

- **Outfit** — headings and prominent labels.
- **Nunito Sans** — body text and general UI (buttons, tables, forms, meta).

Do not use Inter, Geist, or other display stacks for product UI once tokens are wired. (Current scaffold conflict is logged — see [`UI_DECISION_LOG.md`](UI_DECISION_LOG.md).)

---

## 4. Colour discipline (PROPOSED + OBSERVED portal)

One rule that keeps a multi-role product readable:

1. **Violet = action / selection / focus.**
2. **Semantic colours = status only** (success, warning, error, info, pending).
3. **Status is never colour alone** — always pair with a text label (pill, badge, or adjacent copy).
4. Brand gradient is **jewellery, not paint** — accents only.

---

## 5. Density follows role (PROPOSED)

Same token set, two density profiles:

| Profile       | Who                                                 | Feel                                                     |
| ------------- | --------------------------------------------------- | -------------------------------------------------------- |
| **Learn**     | Students / graduates (default)                      | Spacious cards, larger radii on hero surfaces, calm home |
| **Workbench** | Mentors, scorers, verification, ops, finance, admin | Compact radii, denser tables, filters + detail panels    |

Do not fork into separate design systems.

---

## 6. Feature Book UX principles (FEATURE BOOK)

These are product requirements expressed as UI rules:

1. **Workflow state visibility** — every entity shows current state, who acts next, and a safe reason.
2. **Planned vs live** — drafts, proposed stock, draft speakers/sessions must never look like confirmed commitments.
3. **Public vs private vs confidential** — public shell only shows reviewed/published/consented data; wallets, evidence, rubrics, support notes, finances stay private; confidential support is visibly scoped.
4. **Policy gates** — unresolved D01–D12 block related live UI actions; show “pending policy” rather than inventing values.
5. **Append-only honesty** — corrections and appeals appear as history, not silent rewrites.
6. **Auth ≠ authz** — hide unavailable actions when helpful, but never treat hidden UI as security.

---

## 7. Interaction principles (PROPOSED)

- Prefer **skeletons** that match layout over full-page spinners for content loads > ~300ms.
- Every empty list/queue explains **why empty** and **what happens next**.
- Destructive actions require an explicit confirmation dialog.
- Disabled controls explain _why_ when the reason is not obvious from context.
- Motion is short (150–250ms ease); respect `prefers-reduced-motion`.
- Feedback after actions: toast for ephemeral confirmation; inbox (F27) for durable notifications.

---

## 8. Personality and voice (OBSERVED + PROPOSED)

- Friendly and encouraging on student empty/hero states (portal tone).
- Plain language for workflow status — no raw DB codes or RPC names for students.
- Staff workbenches stay factual and dense; still human, not harsh.

---

## 9. Consistency contract (team)

- Shared patterns live in `src/components/ui`, `layout`, and agreed `shared` only.
- Feature modules may compose patterns; they must not redefine colours, type, or button recipes.
- New shared patterns need a PR note and an entry in [`UI_DECISION_LOG.md`](UI_DECISION_LOG.md) before reuse across modules.
- Prefer shadcn primitives styled with Vedam tokens over one-off CSS.

---

## Related

- Tokens → [`DESIGN_TOKENS.md`](DESIGN_TOKENS.md)
- Components → [`COMPONENT_GUIDELINES.md`](COMPONENT_GUIDELINES.md)
- Official vs proposed → [`UI_DECISION_LOG.md`](UI_DECISION_LOG.md)
