# Layout and responsiveness

Shell, grid, navigation, and breakpoint rules for the Vedam Cohort Dashboard.

Do **not** simply shrink desktop layouts. Adapt navigation, tables, forms, and workflows per surface type.

---

## 1. Shells

Three shells, one brand:

| Shell      | Surfaces                                            | Chrome                                                    |
| ---------- | --------------------------------------------------- | --------------------------------------------------------- |
| **Public** | F01 explore, F28 content, public portfolio showcase | Marketing-style top nav + brand-true CTAs; no app sidebar |
| **Auth**   | F02 sign-in / identity linking                      | Split brand panel + form (portal precedent)               |
| **App**    | Authenticated Learn / Workbench                     | Top bar + left sidebar + content canvas `#F3F1F6`         |

Public vs private data boundaries from the Feature Book apply regardless of shell.

---

## 2. App chrome constants (PROPOSED)

| Element           | Spec                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------- |
| Top bar           | Height 64px, white, 1px bottom `border`; logo + name left; search, inbox, avatar right |
| Sidebar collapsed | 64px icon rail                                                                         |
| Sidebar expanded  | 240px with labels                                                                      |
| Active nav        | Pill fill `#530E99`, white icon/label                                                  |
| Content max width | 1280px centered                                                                        |
| Content padding   | 24px (`space.6`)                                                                       |
| Grid              | 12 columns, 24px gutters (desktop)                                                     |

Logo clear space ≥ 30% of logo size (BRANDBOOK).

---

## 3. Navigation model (PROPOSED)

Role-scoped groups (show only what grants allow):

| Group           | Typical roles                | Contents (Feature Book oriented)                                                                                      |
| --------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Learn           | STU (default)                | Home, roadmap/sessions, missions, placement/pod, issues, contributions, wallet, rewards, projects, portfolio, support |
| Review & Mentor | MEN, TRL, SCR, VER, APL, TEC | Evidence, missions builder, project review, verification, scoring, appeals, sessions ops, milestones, accommodations  |
| Rewards Ops     | INV, FIN                     | Offers/inventory, fulfillment, budgets/procurement                                                                    |
| Admin           | OPS, GOV, SYS, COM           | Cohort config, applications, health, approvals, content, imports, audit, roles/settings                               |
| Account         | all                          | Profile/identity, notifications                                                                                       |

**Workbench mode:** reviewer/ops/admin routes use dense full-width layout; sidebar collapsed by default; queue + filter + side detail.

**Breadcrumbs:** portal back + title on detail pages; breadcrumbs when workbench depth > 2.

Do not ship a student-only 5-item sidebar for the full product — Feature Book roles exceed the current portal IA.

---

## 4. Dashboard grid (Learn home)

Example composition (PROPOSED):

1. Hero row: continue-learning (8 col) + calendar (4 col)
2. Progress row: roadmap (4) + missions due (4) + wallet summary (4)
3. Lower rows: contributions / projects as needed

One primary job per section. Hero pastels allowed here; not on every card below.

---

## 5. Breakpoints (PROPOSED)

| Name    | Width      | Behaviour                                                             |
| ------- | ---------- | --------------------------------------------------------------------- |
| Desktop | ≥ 1200px   | Full shell (matches current portal minimum)                           |
| Tablet  | 768–1199px | Icon-rail sidebar; 8-col grid; stack hero                             |
| Mobile  | < 768px    | Bottom tab (≤5 core Learn destinations); top bar keeps inbox + avatar |

### Open product decision

Live `student.vedam.org` uses a hard **“Open on Desktop”** gate below 1200px (**OBSERVED**). Whether the Cohort Dashboard keeps that gate or ships responsive Learn surfaces is **unresolved** (ties to pilot profile D10). Until the team decides:

- **Default recommendation in this design system:** responsive Learn; desktop-first Workbench.
- Do not silently inherit the hard gate without recording the decision in [`UI_DECISION_LOG.md`](UI_DECISION_LOG.md).

---

## 6. Adaptation rules by pattern

| Pattern             | Desktop                      | Tablet                      | Mobile                                                      |
| ------------------- | ---------------------------- | --------------------------- | ----------------------------------------------------------- |
| Nav                 | Expanded/collapsible sidebar | Icon rail                   | Bottom tabs (Learn)                                         |
| Cards               | Multi-column grid            | 2-col / stack               | Full-width stack                                            |
| Tables (student)    | Table                        | Table or cards              | Card list                                                   |
| Tables (workbench)  | Dense table + side panel     | Horizontal scroll + filters | “Best on desktop” message; limited actions only             |
| Forms               | 1–2 columns                  | 1 column preferred          | 1 column; sticky primary CTA                                |
| IDE / code evidence | Split description \| editor  | Narrow split or stacked     | Description + status only; defer editing with clear message |
| Modals              | Centered 560px               | Same                        | Near full-width                                             |
| Public marketing    | Full marketing layout        | Responsive like vedam.org   | Hamburger + stacked sections                                |

Touch targets ≥ 44px. Provide non-hover alternatives for every hover-only affordance.

---

## 7. Public pages

- Follow marketing **structure** (hero, sections, FAQ) but Brandbook-true colours and fonts (Outfit / Nunito Sans, `#8A18FF`, `#F97D03`).
- Do not copy marketing Inter / `#6C10BC` / `#FF7829`.
- Showcase only consented public items (F25/F26/F28).
- Draft sessions and unpublished content never appear publicly.

---

## 8. Privacy in layout

- Private widgets (wallet, evidence, support) never mount on public routes.
- Confidential support uses distinct page chrome/copy so it is never confused with pod chat.
- Previews (“exact public view”) must render the public subset only.

---

## Related

- Components → [`COMPONENT_GUIDELINES.md`](COMPONENT_GUIDELINES.md)
- States → [`INTERACTION_STATES.md`](INTERACTION_STATES.md)
- a11y → [`ACCESSIBILITY.md`](ACCESSIBILITY.md)
