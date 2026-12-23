import assert from "node:assert/strict";
import {
  budgetImportRowSchema,
  buildBudgetSourceKey,
  classifyBudgetImportRow,
  toBudgetProposalCommand,
  type ExistingBudgetSummary,
} from "../procurement/budget-import-contract";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (err) {
    console.error(`FAIL: ${name}`);
    console.error(err);
    failed++;
  }
}

const COHORT_ID = "10000000-0000-4000-8000-000000000001";
const BUDGET_ID = "20000000-0000-4000-8000-000000000001";

const syntheticSheet = [
  {
    line_key: "spk-day01",
    category: "speakers",
    description: "Opening keynote speaker travel and honorarium estimate",
    currency: "inr",
    proposed_amount: "25000.00",
    budget_id: null,
    planned_quantity: "1",
    notes: "Synthetic planning estimate only",
  },
  {
    line_key: "MERCH-TEE",
    category: "merchandise",
    description: "Cohort t-shirt planning batch (not received stock)",
    currency: "INR",
    proposed_amount: "45000.50",
    budget_id: null,
    planned_quantity: "100",
    notes: "Matches F20 inventory plan draft",
  },
  {
    line_key: "EVT-DEMO",
    category: "events",
    description: "Demo day AV and venue estimate",
    currency: "INR",
    proposed_amount: "18000.00",
    budget_id: null,
    planned_quantity: "1",
    notes: "Awaiting vendor quotes",
  },
  {
    line_key: "BEN-CERT",
    category: "benefits",
    description: "Sponsored cloud certification voucher estimate",
    currency: "USD",
    proposed_amount: "1200.00",
    budget_id: null,
    planned_quantity: "20",
    notes: "Unconfirmed until provider rights exist",
  },
];

test("validates representative synthetic sheet into draft-only save_procurement_proposal commands", () => {
  const seen = new Set<string>();
  for (const raw of syntheticSheet) {
    const parsed = budgetImportRowSchema.safeParse(raw);
    assert.equal(parsed.success, true, `row ${raw.line_key} should parse`);
    const sourceKey = buildBudgetSourceKey("cohort-1", parsed.data.line_key);
    const decision = classifyBudgetImportRow({
      row: parsed.data,
      sourceKey,
      seenSourceKeys: seen,
    });
    assert.equal(decision.action, "create");

    const cmd = toBudgetProposalCommand({
      row: parsed.data,
      cohortId: COHORT_ID,
      budgetId: BUDGET_ID,
      expectedRevision: 0,
    });
    assert.equal(cmd.p_kind, "budget");
    assert.equal(cmd.p_parent, null);
    assert.equal(cmd.p_expected, 0);
    assert.equal(cmd.p_action, "save");
    assert.deepEqual(Object.keys(cmd.p_fields).sort(), [
      "amount",
      "category",
      "cohortId",
      "currency",
      "description",
    ]);
  }
});

test("rejects columns that attempt to approve, spend, quote, or touch VC", () => {
  for (const extra of [
    { approved_amount: "25000.00" },
    { status: "approved" },
    { approval_request_id: BUDGET_ID },
    { vendor: "Acme" },
    { invoice_number: "INV-1" },
    { vc_amount: 500 },
  ]) {
    const parsed = budgetImportRowSchema.safeParse({
      ...syntheticSheet[0],
      ...extra,
    });
    assert.equal(
      parsed.success,
      false,
      `extra field ${Object.keys(extra)[0]} must be rejected`,
    );
  }
});

test("rejects invalid money strings, currency codes, categories, and quantities", () => {
  for (const bad of [
    { proposed_amount: "-10.00" },
    { proposed_amount: "10.123" },
    { proposed_amount: "1,000.00" },
    { proposed_amount: "INR 100" },
    { proposed_amount: "12345678901.00" },
    { proposed_amount: 100 },
    { currency: "US" },
    { currency: "USDO" },
    { category: "travel" },
    { line_key: "x" },
    { planned_quantity: 0 },
  ]) {
    const parsed = budgetImportRowSchema.safeParse({
      ...syntheticSheet[0],
      ...bad,
    });
    assert.equal(parsed.success, false, JSON.stringify(bad));
  }
});

test("flags duplicate line_key rows as conflict", () => {
  const row = budgetImportRowSchema.parse(syntheticSheet[0]);
  const sourceKey = buildBudgetSourceKey("C1", row.line_key);
  const seen = new Set<string>();
  assert.equal(
    classifyBudgetImportRow({ row, sourceKey, seenSourceKeys: seen }).action,
    "create",
  );
  const dup = classifyBudgetImportRow({ row, sourceKey, seenSourceKeys: seen });
  assert.equal(dup.action, "conflict");
  assert.ok(dup.error?.includes("Duplicate"));
});

test("blocks import updates to approved, closed, session-linked, in-review, and quoted currency-change rows", () => {
  const row = budgetImportRowSchema.parse(syntheticSheet[0]);
  const sourceKey = buildBudgetSourceKey("C1", row.line_key);
  const base: ExistingBudgetSummary = {
    id: BUDGET_ID,
    sourceKey,
    status: "proposed",
    category: row.category,
    description: row.description,
    currency: row.currency,
    proposedAmount: row.proposed_amount,
    proposalRevision: 1,
    sessionId: null,
    approvalRequestId: null,
    hasQuotes: false,
  };

  assert.equal(
    classifyBudgetImportRow({
      row,
      sourceKey,
      seenSourceKeys: new Set(),
      existing: base,
    }).action,
    "skip",
  );

  assert.equal(
    classifyBudgetImportRow({
      row: { ...row, proposed_amount: "26000.00" },
      sourceKey,
      seenSourceKeys: new Set(),
      existing: base,
    }).action,
    "update",
  );

  for (const existing of [
    { ...base, status: "approved" as const },
    { ...base, status: "closed" as const },
    { ...base, sessionId: "30000000-0000-4000-8000-000000000001" },
    { ...base, approvalRequestId: "40000000-0000-4000-8000-000000000001" },
    { ...base, currency: "USD", hasQuotes: true },
  ]) {
    const res = classifyBudgetImportRow({
      row,
      sourceKey,
      seenSourceKeys: new Set(),
      existing,
    });
    assert.equal(res.action, "conflict");
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
