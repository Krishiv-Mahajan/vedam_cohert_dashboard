# F21 / F33 Budget-Sheet Planning Import Contract

**Issue:** #118  
**F21 Source Domain Owner:** Anuruddha (Module 6 — Procurement, Budgets & Finance)  
**F33 Import Pipeline Owner:** Krishiv (Module 10 — Programme Imports)  
**Status:** Proposed contract for Krishiv's F33 integration (does not enable `budget` in `IMPORT_TYPES` yet; does not modify F33 code, migrations, or RLS).

---

## 1. Purpose and Ownership Boundary

The F33 import desk currently supports `cohort_days`, `phases`, `sessions`, `inventory_plan`, and `admissions_roster`. Although `budget` already exists in the `public.import_type` enum, it remains blocked pending this contract.

- **Anuruddha (F21)** owns `budget_lines`, `quotes`, `commitment_requests`, `expenditures`, `private.procurement_review_snapshots`, `public.save_procurement_proposal`, `public.record_procurement_spending`, and the validation/mapping contract in `src/features/rewards/procurement/budget-import-contract.ts`.
- **Krishiv (F33)** owns adding `budget` to `IMPORT_TYPES`, CSV/JSON ingestion in the admin import desk, staging `import_jobs` / `import_job_rows`, two-person import approval, and calling the authoritative F21 command during execution.

---

## 2. Spreadsheet Column Schema & Validation Rules

Headers are normalized by `parseCSV()` (lowercase, spaces/hyphens → `_`, strip non-`[a-z0-9_]`).

| Column             | Required | Type / Rule                                                                                                         | Maps To / Purpose                                                                                                 |
| ------------------ | -------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `line_key`         | Yes      | String, `^[A-Z0-9][A-Z0-9_-]{1,63}$` (trimmed, uppercased)                                                          | Stable spreadsheet row identifier. Forms `source_key = "<cohort_code>:<line_key>"`                                |
| `category`         | Yes      | `public.budget_category`: `speakers`, `merchandise`, `events`, `operations`, `benefits`, `other`                    | `budget_lines.category`                                                                                           |
| `description`      | Yes      | Non-empty trimmed string, 1–1000 chars                                                                              | `budget_lines.description`                                                                                        |
| `currency`         | Yes      | ISO-4217 uppercase 3-letter string `^[A-Z]{3}$`                                                                     | `budget_lines.currency`                                                                                           |
| `proposed_amount`  | Yes      | Decimal **string** matching `^[0-9]{1,10}(\.[0-9]{1,2})?$` (no currency symbol, commas, negative sign, or JS float) | `p_fields.amount` → `budget_lines.proposed_amount` (matches `private.procurement_money`)                          |
| `budget_id`        | No       | UUID string (nullable)                                                                                              | Optional stable target `budget_lines.id` when updating an existing **proposed** line                              |
| `planned_quantity` | No       | Positive integer string/number `1..999999`                                                                          | Reconciliation metadata stored in `import_job_rows.payload` only (not passed to `save_procurement_proposal`)      |
| `notes`            | No       | Trimmed string, max 2000 chars                                                                                      | Planning/reconciliation note stored in `import_job_rows.payload` only (not passed to `save_procurement_proposal`) |

Strict-object parsing rejects unknown columns (`z.strictObject`), so columns such as `approved_amount`, `status`, `approval_request_id`, `vendor`, `invoice_number`, `expenditure_kind`, or `vc_amount` are rejected during preview.

---

## 3. Cohort Scope

- Every `budget` import job **must** specify a non-null `import_jobs.cohort_id`.
- `source_key` is scoped to the cohort: `<cohort_code>:<line_key>`.
- Execution requires an authenticated caller holding an active `finance_lead` or `governance` grant matching `import_jobs.cohort_id` (enforced by `private.require_role(array['finance_lead','governance'], v_cohort)` inside `public.save_procurement_proposal`).

---

## 4. Draft Proposal vs. Actual Commitment Semantics

Importing a budget sheet creates or updates **planning drafts only**:

| Action                                                                              | Allowed by F33 Import?               | Reason                                                                                                                                               |
| ----------------------------------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Create/update `budget_lines` with `status = 'proposed'`, `proposed_amount`          | **Yes** (via RPC, `action = 'save'`) | Planning estimate only                                                                                                                               |
| Set `budget_lines.approved_amount` or `status = 'approved'                          | 'closed'`                            | **No**                                                                                                                                               | Blocked by CHECK constraint `budget_lines_approved_check` and RPC |
| Create/update `quotes`                                                              | **No**                               | Quotes require itemized vendor evidence and F38 approval                                                                                             |
| Call `record_procurement_spending` / insert `commitment_requests` or `expenditures` | **No**                               | Actual commitments and expenditures require approved budget + matched approved quote                                                                 |
| Create `vc_holds`, `vc_transactions`, or `xp_transactions`                          | **No**                               | Budget planning never touches member wallets                                                                                                         |
| Bypass over-budget quote approval                                                   | **No**                               | `private.procurement_intent` flags `over_proposed_budget = true` when `quote.total_amount > budget.proposed_amount`; F38 approval is still mandatory |

---

## 5. Authoritative Records & Staging Command

Direct API writes to `public.budget_lines` and `public.quotes` are blocked by `budget_lines_command_only` and `quotes_command_only`.

For each valid row staged with `action` in `('create', 'update')`, F33 execution must call the existing F21 command:

```ts
supabase.rpc("save_procurement_proposal", {
  p_kind: "budget",
  p_id: row.budgetId, // UUID (new UUID for create; existing ID for update)
  p_parent: null,
  p_expected: row.expectedRevision, // 0 for create; current proposal_revision for update
  p_action: "save", // NEVER "submit" or "apply" during bulk import
  p_fields: {
    cohortId: job.cohort_id,
    category: row.category,
    description: row.description,
    currency: row.currency,
    amount: row.proposed_amount, // exact decimal string
  },
});
```

`save_procurement_proposal` validates fields, checks `finance_lead`/`governance` cohort scope, enforces optimistic concurrency via `proposal_revision`, and keeps `status = 'proposed'`, `approved_amount = null`, and `approval_request_id = null`.

---

## 6. Conflicts, Duplicates & Reconciliation Inputs

| Condition                                                                            | Preview `import_row_action` | Rule                                                                       |
| ------------------------------------------------------------------------------------ | --------------------------- | -------------------------------------------------------------------------- |
| Duplicate `line_key` within the same sheet                                           | `conflict`                  | Only one row per `source_key` per job                                      |
| Invalid schema / unknown column / bad money string                                   | `conflict` (with row error) | Blocks job approval until resolved                                         |
| Existing `budget_lines` row has `status` in `('approved', 'closed')`                 | `conflict`                  | Approved/closed budgets cannot be edited by import                         |
| Existing `budget_lines` row has `session_id IS NOT NULL`                             | `conflict`                  | Legacy session-linked budgets are read-only in `save_procurement_proposal` |
| Existing `budget_lines` row has `approval_request_id IS NOT NULL`                    | `conflict`                  | Lines under active F38 review cannot be silently overwritten               |
| Existing `budget_lines` row has quotes AND `currency` differs                        | `conflict`                  | Matches RPC guard: `"Currency cannot change once quotes exist"`            |
| Existing `budget_lines` row is `proposed` (no quotes conflict) with identical values | `skip`                      | Idempotent re-import                                                       |
| Existing `budget_lines` row is `proposed` (no review lock) with changed values       | `update`                    | Requires matching `proposal_revision` as `p_expected`                      |
| New `source_key` / `budget_id` not present                                           | `create`                    | Calls `save_procurement_proposal` with `p_expected = 0`                    |

`planned_quantity` and `notes` are preserved on `import_job_rows.payload` so finance teams can reconcile sheet estimates against vendor quotes (`quotes.line_items`) and invoices (`record_procurement_spending`).

---

## 7. Independent F38 Approval Requirements

1. **Import job approval (F33):** Two-person review on `import_jobs` before executing draft staging.
2. **Budget approval (F21/F38):** After import, the finance requester submits each proposed budget line via `save_procurement_proposal('budget', id, null, revision, 'submit', fields)`, which calls `submit_approval_request` with `approver_role = 'finance_lead'` and snapshots exact terms in `private.procurement_review_snapshots`.
3. **Separation of duties:** Requesters cannot approve their own F38 request.
4. **Apply step:** Once approved, `save_procurement_proposal(..., 'apply', ...)` verifies exact payload match against both `approval_requests.payload` and `private.procurement_review_snapshots`.
5. **Over-budget quotes:** When a quote exceeds `budget_lines.proposed_amount`, `private.procurement_intent` sets `over_proposed_budget: true`, forcing explicit F38 approval on the exact quote snapshot before `record_procurement_spending` can commit or record actuals.

---

## 8. Representative Synthetic Sheet

```csv
line_key,category,description,currency,proposed_amount,budget_id,planned_quantity,notes
SPK-DAY01,speakers,Opening keynote speaker travel and honorarium estimate,INR,25000.00,,1,Synthetic planning estimate only
MERCH-TEE,merchandise,Cohort t-shirt planning batch (not received stock),INR,45000.50,,100,Matches F20 inventory plan draft
EVT-DEMO,events,Demo day AV and venue estimate,INR,18000.00,,1,Awaiting vendor quotes
BEN-CERT,benefits,Sponsored cloud certification voucher estimate,USD,1200.00,,20,Unconfirmed until provider rights exist
```

Verified locally by `src/features/rewards/__tests__/budget-import-contract.test.ts`:

- Valid rows map strictly to `{ cohortId, category, description, currency, amount }` with `p_kind = 'budget'`, `p_expected = 0`, `p_action = 'save'`.
- Cannot pass `approved_amount`, `status`, `vendor`, `invoice`, expenditure fields, or VC wallet fields.
- Duplicate keys, bad money strings, currency mismatches on quoted lines, and edits to approved/closed/session-linked/in-review lines all classify as `conflict`.
