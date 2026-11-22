# Interaction states

Consistent behaviour across modules for loading, feedback, validation, workflow visibility, and privacy presentation.

---

## 1. Universal feedback loop

After any user-triggered mutation:

1. Control enters **pending** (disabled or loading).
2. On success: optimistic or confirmed UI update + **toast** (ephemeral) and/or **inbox event** (F27 durable).
3. On failure: inline or banner error with recovery; restore editable state when safe.
4. Never imply success for policy-blocked or unauthorized actions.

---

## 2. Loading

| Situation              | Pattern                                        |
| ---------------------- | ---------------------------------------------- |
| First paint of a route | Shell immediately + skeleton content           |
| Section refresh        | Skeleton or muted overlay on that section only |
| Button action          | Button spinner; preserve width                 |
| < ~300ms               | Prefer no spinner flash                        |

Skeletons mirror final layout (cards/rows/table headers). Avoid full-page blocking spinners for routine reads.

---

## 3. Empty

Every empty collection must include:

1. Short headline
2. Why it is empty
3. What happens next / what the user can do
4. Optional single outlined CTA

Examples: “No missions due — next unlocks after Session 4”; “Verification queue clear”.

---

## 4. Success

- Prefer updating the entity’s **status pill + StateLine** over modal success walls.
- Toast for lightweight confirmation (“Reservation held”).
- Celebration accents (gradient) only for meaningful milestones — sparingly.

---

## 5. Error

| Kind                     | UI                                                              |
| ------------------------ | --------------------------------------------------------------- |
| Validation               | Field-level message; focus first invalid field                  |
| Network / server         | Section banner + Retry                                          |
| Forbidden                | Access-safe copy; no existence leaks for confidential resources |
| Conflict / duplicate     | Explain idempotent outcome when awards/retries apply            |
| Policy blocked (D01–D12) | “Pending policy” state; action disabled with reason             |

Student-facing copy stays plain language. Staff may see stable error codes from [`../API_CONVENTIONS.md`](../API_CONVENTIONS.md) in addition to the message.

---

## 6. Form validation

- Validate on submit; optional gentle on-blur after first submit attempt.
- Required fields marked in the label.
- Errors describe how to fix (“Enter a GitHub-connected account”), not only “Invalid”.
- Autosave drafts where Feature Book recoverability applies (e.g. applications, long evidence forms).
- Reject unknown fields server-side; client validation is not authorization.

---

## 7. Disabled states

When disabling:

- Use disabled styling (`grey.400` / muted).
- If permission, policy, prerequisite, or stock blocks the action, show a short **reason** nearby (tooltip or helper text).
- Do not disable without explanation when the next step is non-obvious.

---

## 8. Destructive confirmation

Required before:

- Declining claims, withdrawing publication consent, cancelling fulfillments, revoking grants (as product allows), deleting drafts that are hard to recover, etc.

Pattern: modal → consequence text → Cancel + Danger confirm. No silent deletes.

---

## 9. Workflow state visibility (FEATURE BOOK)

First-class pattern: **Status pill + StateLine**.

StateLine content:

- Current state label (pill)
- **Next actor** (“Waiting for mentor review”)
- **Safe reason** / last update when available
- Link to history / appeal when applicable

Apply to: learning evidence, contribution claims, redemptions, content publication, applications, approvals, inventory receipts.

### Example claim states (illustrative — follow Feature Book workflow tables)

Unmerged → Evidence checks → Independent review → Required signoffs → Approved / Needs evidence / Held / Declined

B3/B4 UI must show required review slots and block finalize until satisfied; show conflict/recusal affordances for staff.

---

## 10. Planned vs live (FEATURE BOOK)

| Planned / draft                              | Live / confirmed                        |
| -------------------------------------------- | --------------------------------------- |
| Badge: Draft / Proposed                      | Badge: Published / Received / Confirmed |
| Read-only or gated actions                   | Actionable                              |
| Distinct muted styling                       | Full emphasis                           |
| Imports create drafts until operator confirm | Stock/bookings only after confirmation  |

Never present proposed merchandise quantities, draft speakers, or draft sessions as live commitments.

Until Dxx resolves, show **pending policy** rather than inventing XP amounts, reservation terms, etc.

---

## 11. Public vs private vs confidential

| Class        | Presentation                                                                        |
| ------------ | ----------------------------------------------------------------------------------- |
| Public       | Marketing shell; reviewed summaries; consented showcase only                        |
| Private      | App shell; own records / scoped staff views                                         |
| Confidential | Explicit “confidential” labelling; separate from pod threads; restricted roles only |

UI must not leak private fields into public previews, share images, or open graph tags. Portfolio item-level consent and withdrawal must be obvious and reversible in the UI (Module 8).

---

## 12. Keyboard and focus

- All actions reachable by keyboard.
- Focus order follows visual order.
- Modals trap focus; Esc closes non-destructive dialogs.
- Route changes move focus to main heading when practical.
- Visible focus ring always (never `outline: none` without replacement).

---

## 13. Notifications vs toasts

| Channel            | Role                                           |
| ------------------ | ---------------------------------------------- |
| Toast              | Immediate, ephemeral feedback                  |
| In-app inbox (F27) | Durable record + deep link to acting screen    |
| External channels  | Only if D09 approves — do not assume email/SMS |

Deep links to unauthorized resources show an access-safe response.

---

## Related

- Components → [`COMPONENT_GUIDELINES.md`](COMPONENT_GUIDELINES.md)
- Accessibility → [`ACCESSIBILITY.md`](ACCESSIBILITY.md)
- Decisions D01–D12 UI impact → [`UI_DECISION_LOG.md`](UI_DECISION_LOG.md)
