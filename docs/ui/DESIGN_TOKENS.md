# Design tokens

Canonical token values for the Vedam Cohort Dashboard. **Do not invent new hexes, fonts, radii, or shadows** without an entry in [`UI_DECISION_LOG.md`](UI_DECISION_LOG.md).

**Source labels:** BRANDBOOK = official · OBSERVED = live portal/marketing · PROPOSED = dashboard standard filling gaps (often from research PDF §7–§15, adapted for this repo).

**Implementation note:** `src/app/globals.css` still uses default shadcn neutral OKLCH + Geist. Mapping these tokens into CSS variables / Tailwind `@theme` is a coordinated follow-up — until then, treat this file as the target contract.

---

## 1. Brand colours (BRANDBOOK)

| Token               | Hex                                         | RGB            | Usage                                                                            |
| ------------------- | ------------------------------------------- | -------------- | -------------------------------------------------------------------------------- |
| `brand.violet`      | `#8A18FF`                                   | 138 / 24 / 255 | Primary actions, active nav/tab, focus rings, in-app links                       |
| `brand.violet.deep` | `#2B135C`                                   | 43 / 19 / 92   | Headings on light, dark surfaces                                                 |
| `brand.orange`      | `#F97D03`                                   | 249 / 125 / 3  | Gradient endpoint; public Apply / celebration accents                            |
| `brand.gradient`    | `linear-gradient(135deg, #F97D03, #8A18FF)` | —              | Thin bars, gradient-border buttons, progress celebration — **never behind text** |

### Secondary brand (BRANDBOOK) — sparse use

| Token           | Hex       | Usage                                |
| --------------- | --------- | ------------------------------------ |
| `brand.dark2`   | `#0C0931` | Code editor chrome, darkest surfaces |
| `brand.dark3`   | `#1D1856` | Dark surface variant                 |
| `brand.pink`    | `#E80074` | Rare highlight (e.g. unread accent)  |
| `brand.magenta` | `#C200DB` | Rare highlight / marketing           |
| `brand.cyan`    | `#00CFE5` | Info accents on dark surfaces        |

### Portal-only accent (OBSERVED — PROPOSED for sidebar)

| Token            | Hex       | Usage                                 |
| ---------------- | --------- | ------------------------------------- |
| `sidebar.active` | `#530E99` | Filled active nav pill in app sidebar |

Not in Brandbook; adopted deliberately for sidebar contrast. Do not use as a general primary button fill (primary remains `#8A18FF`).

---

## 2. Semantic colours (PROPOSED)

Portal-observed fills fail WCAG AA for small pill text. Use the **recommended** values below (white text unless noted). Re-verify contrast after token wiring.

| Token              | Value     | Contrast (approx.)    | Usage                                                        |
| ------------------ | --------- | --------------------- | ------------------------------------------------------------ |
| `success`          | `#1F7A44` | ~5.35:1 on white      | Accepted, approved, paid, fulfilled                          |
| `warning.bg`       | `#FFF3CD` | —                     | Due, expiring, changes requested (background)                |
| `warning.text`     | `#5C4400` | ~8.31:1 on warning.bg | Warning label text — **never white-on-amber** for small text |
| `error`            | `#C23A1E` | ~5.36:1 on white      | Declined, failed, overdue, destructive                       |
| `info.bg`          | `#E3F2F7` | —                     | Informational banners                                        |
| `info.text`        | `#0B6B7E` | ~5.36:1 on info.bg    | Info banner text                                             |
| `pending`          | `#637179` | ~5.04:1 on white      | Awaiting, in review, held (outline pills)                    |
| `pending.onCanvas` | `#57666E` | ~5.30:1 on `#F3F1F6`  | Pending text on app canvas                                   |

**OBSERVED portal values (do not reuse for small white text):** success `#2E9E5B`, warning `#E9A800`, error `#E74E2C`.

---

## 3. Neutrals and surfaces

| Token        | Hex       | Source    | Usage                                 |
| ------------ | --------- | --------- | ------------------------------------- |
| `ink`        | `#0D1B23` | OBSERVED  | Body text                             |
| `ink.strong` | `#1E1E1E` | BRANDBOOK | Emphasis text                         |
| `grey.600`   | `#637179` | OBSERVED  | Secondary text / icons on white       |
| `grey.400`   | `#A7A7A7` | BRANDBOOK | Disabled, placeholders                |
| `bg.canvas`  | `#F3F1F6` | OBSERVED  | App canvas (lavender-grey)            |
| `bg.soft`    | `#F9F9F9` | BRANDBOOK | Subtle fills, table striping          |
| `bg.warm`    | `#F8F3EA` | BRANDBOOK | Warm marketing / celebration sections |
| `surface`    | `#FFFFFF` | OBSERVED  | Cards, panels, top bar                |
| `border`     | `#E4E0EE` | PROPOSED  | Card / table / input borders          |

### Pastel hero accents (OBSERVED — PROPOSED for Learn hero cards only)

| Token             | Hex       | Usage                           |
| ----------------- | --------- | ------------------------------- |
| `pastel.peach`    | `#FEDBB7` | Hero card header gradient start |
| `pastel.lavender` | `#F3E8FF` | Hero / hover lavender           |
| `pastel.cream`    | `#FFEAC1` | Hero card accent                |
| `pastel.aqua`     | `#A8F5F8` | Hero card accent                |

Not Brandbook colours. Allowed only as **dashboard hero / subject-card headers**, not as a universal card recipe or workbench chrome.

---

## 4. Typography

### Families

| Role                         | Family                                     | Source    |
| ---------------------------- | ------------------------------------------ | --------- |
| Headings / prominent labels  | **Outfit**                                 | BRANDBOOK |
| Body / UI / buttons / tables | **Nunito Sans**                            | BRANDBOOK |
| Code / IDs / hashes          | **JetBrains Mono** (fallback: system mono) | PROPOSED  |

Load via `next/font/google` (`Outfit`, `Nunito_Sans`) when wiring tokens. Do not ship Inter/Geist as product fonts after adoption.

### Scale (PROPOSED)

| Style       | Spec                          | Usage                           |
| ----------- | ----------------------------- | ------------------------------- |
| Display     | Outfit 700 / 40px / 1.15      | Public marketing H1 only        |
| H1          | Outfit 700 / 28px / 1.25      | App page titles                 |
| H2          | Outfit 600 / 22px / 1.3       | Section titles                  |
| H3          | Outfit 600 / 17px / 1.35      | Card titles, group labels       |
| Body        | Nunito Sans 400 / 15px / 1.55 | Default copy                    |
| Body strong | Nunito Sans 700 / 15px / 1.55 | Emphasis, table headers (Learn) |
| Small       | Nunito Sans 400 / 13px / 1.45 | Meta, captions, dense cells     |
| Button      | Nunito Sans 700 / 14px / 1    | Buttons (OBSERVED portal)       |
| Mono        | JetBrains Mono 400 / 13px     | Editor, IDs                     |

Minimum readable size in dense tables: **13px**. Marketing display sizes (~56px) are excluded from the authenticated app.

### Weights available (BRANDBOOK samples)

Outfit: Thin, Light, Regular, Medium, Bold.  
Nunito Sans: Extra Light, Light, Regular, SemiBold, Bold, Extra Bold.  
**Product default weights:** 400 / 600 / 700 for UI consistency.

---

## 5. Spacing (PROPOSED)

4px base scale:

| Token      | px  |
| ---------- | --- |
| `space.1`  | 4   |
| `space.2`  | 8   |
| `space.3`  | 12  |
| `space.4`  | 16  |
| `space.6`  | 24  |
| `space.8`  | 32  |
| `space.12` | 48  |
| `space.16` | 64  |

Prefer these over arbitrary `p-[13px]` values. Content padding default: `space.6` (24px).

---

## 6. Border radius (PROPOSED + OBSERVED)

| Token         | px  | Usage                       |
| ------------- | --- | --------------------------- |
| `radius.sm`   | 8   | Inputs, small buttons       |
| `radius.md`   | 12  | Dense cards, tables, toasts |
| `radius.lg`   | 16  | Standard cards, modals      |
| `radius.xl`   | 28  | Feature / subject cards     |
| `radius.hero` | 36  | Dashboard hero cards only   |
| `radius.pill` | 999 | Status pills, chips         |

Workbench surfaces use `sm`/`md`. Learn heroes may use `xl`/`hero`. Do not apply `hero` to tables or forms.

---

## 7. Shadows and elevation (PROPOSED + OBSERVED)

| Token         | Value                                   | Usage                     |
| ------------- | --------------------------------------- | ------------------------- |
| `shadow.card` | `0 12px 24px rgba(145, 158, 171, 0.24)` | Elevated cards (OBSERVED) |
| `shadow.pop`  | `0 8px 24px rgba(43, 19, 92, 0.16)`     | Popovers, menus, modals   |
| Scrim         | `rgba(12, 9, 49, 0.48)`                 | Modal backdrop            |

Rules:

- Prefer **either** soft shadow **or** 1px `border` — avoid heavy shadow + heavy border.
- **No glow shadows** in the authenticated app (marketing glow is out of brand for daily tools).
- Elevation order: canvas → card → popover/modal.

---

## 8. Iconography (PROPOSED)

- Library: **Lucide** (already in `package.json` / `components.json`).
- Default size: 16px inline with text; 20px in nav; icon buttons 40×40 hit target.
- Stroke weight: follow Lucide defaults; do not mix icon sets.
- Colour inherits text / action colour; never rely on icon colour alone for status.

---

## 9. Motion (PROPOSED)

| Token            | Value           |
| ---------------- | --------------- |
| Duration short   | 150ms           |
| Duration default | 200–250ms       |
| Easing           | ease / ease-out |

Respect `prefers-reduced-motion: reduce` — disable non-essential transitions and decorative motion.

---

## 10. Target CSS custom properties

For the future `globals.css` mapping (do not invent alternate names in features):

```css
--brand-violet: #8a18ff;
--brand-violet-deep: #2b135c;
--brand-dark2: #0c0931;
--brand-dark3: #1d1856;
--brand-orange: #f97d03;
--brand-pink: #e80074;
--brand-magenta: #c200db;
--brand-cyan: #00cfe5;
--brand-gradient: linear-gradient(135deg, #f97d03, #8a18ff);
--sidebar-violet: #530e99;
--ink: #0d1b23;
--ink-strong: #1e1e1e;
--grey-600: #637179;
--grey-400: #a7a7a7;
--bg-canvas: #f3f1f6;
--bg-soft: #f9f9f9;
--bg-warm: #f8f3ea;
--surface: #ffffff;
--border: #e4e0ee;
--success: #1f7a44;
--warning-bg: #fff3cd;
--warning-text: #5c4400;
--error: #c23a1e;
--info: #0b6b7e;
--info-bg: #e3f2f7;
--pending: #637179;
--canvas-text: #57666e;
--pastel-peach: #fedbb7;
--pastel-lavender: #f3e8ff;
--pastel-cream: #ffeac1;
--pastel-aqua: #a8f5f8;
--r-sm: 8px;
--r-md: 12px;
--r-lg: 16px;
--r-xl: 28px;
--r-hero: 36px;
--r-pill: 999px;
--space-1: 4px;
--space-2: 8px;
--space-3: 12px;
--space-4: 16px;
--space-6: 24px;
--space-8: 32px;
--space-12: 48px;
--space-16: 64px;
--shadow-card: 0 12px 24px rgba(145, 158, 171, 0.24);
--shadow-pop: 0 8px 24px rgba(43, 19, 92, 0.16);
--font-head: "Outfit", sans-serif;
--font-body: "Nunito Sans", sans-serif;
--font-mono: "JetBrains Mono", ui-monospace, monospace;
```

Map into shadcn semantic slots where practical (`--primary` → brand violet, `--background` → canvas, `--destructive` → error, etc.) so existing `Button` variants pick up brand colour without per-call overrides.

---

## 11. What not to copy from live sites

| Source                      | Avoid in Dashboard                                                                            |
| --------------------------- | --------------------------------------------------------------------------------------------- |
| Marketing (`www.vedam.org`) | Inter; `#6C10BC`; `#FF7829`; heavy glow CTAs; 56px app headlines                              |
| Portal (unlisted)           | Using `#530E99` as page-wide primary; AA-failing status fills; applying 36px radius to tables |

Brand hierarchy: **Brandbook > portal core tokens > marketing site.**
