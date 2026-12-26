import { computeChecksum } from "../utils/import-checksum";
import {
  parseCSV,
  parseJSON,
  validateAndPreviewImport,
} from "../utils/import-parser";
import {
  cohortDaysRowSchema,
  phasesRowSchema,
  sessionsRowSchema,
  inventoryPlanRowSchema,
  createImportJobSchema,
} from "../types/imports";

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`✓ PASS: ${message}`);
  } else {
    failed++;
    console.error(`✗ FAIL: ${message}`);
  }
}

console.log("=== STARTING F33 PROGRAMME & COHORT IMPORT TEST SUITE ===");

// ---------------------------------------------------------------------------
// 1. CSV Parser Tests
// ---------------------------------------------------------------------------

const rawCsv = `Day Number,Title,Planned Minutes,Notes
1,"Orientation, Kickoff",120,"Welcome all"
2,"Tooling & Git",180,"Ensure SSH keys"
`;

const parsedCsv = parseCSV(rawCsv);
assert(parsedCsv.length === 2, "Test 1: parseCSV parses exactly 2 rows");
assert(
  parsedCsv[0].day_number === "1" &&
    parsedCsv[0].title === "Orientation, Kickoff" &&
    parsedCsv[0].planned_minutes === "120",
  "Test 2: parseCSV parses quoted comma correctly",
);

// ---------------------------------------------------------------------------
// 2. JSON Parser Tests
// ---------------------------------------------------------------------------

const rawJson = JSON.stringify([
  { day_number: 1, title: "Day 1", planned_minutes: 120 },
  { day_number: 2, title: "Day 2", planned_minutes: 150 },
]);

const parsedJson = parseJSON(rawJson);
assert(parsedJson.length === 2, "Test 3: parseJSON parses array of objects");

// Non-array throws error
let jsonError = false;
try {
  parseJSON('{"not": "an array"}');
} catch {
  jsonError = true;
}
assert(jsonError, "Test 4: parseJSON rejects non-array JSON");

// ---------------------------------------------------------------------------
// 3. SHA-256 Checksum Calculation
// ---------------------------------------------------------------------------

const checksum1 = computeChecksum(rawCsv);
const checksum2 = computeChecksum(rawCsv);
const checksum3 = computeChecksum(rawCsv + "extra");
assert(
  checksum1.length === 64 && checksum1 === checksum2,
  "Test 5: computeChecksum produces deterministic 64-char hex hash",
);
assert(
  checksum1 !== checksum3,
  "Test 6: computeChecksum detects content mutation",
);

// ---------------------------------------------------------------------------
// 4. Schema Validations (cohort_days, phases, sessions)
// ---------------------------------------------------------------------------

// Cohort Days: valid
const validDay = cohortDaysRowSchema.safeParse({
  day_number: "10",
  title: "Advanced React",
  planned_minutes: "120",
});
assert(
  validDay.success && validDay.data.day_number === 10,
  "Test 7: cohortDaysRowSchema coerces string numbers and validates",
);

// Cohort Days: out-of-bounds (> 180)
const invalidDay = cohortDaysRowSchema.safeParse({
  day_number: 181,
  title: "Exceeds 180 Days",
});
assert(
  !invalidDay.success,
  "Test 8: cohortDaysRowSchema rejects day_number > 180",
);

// Phases: valid
const validPhase = phasesRowSchema.safeParse({
  sequence: 1,
  name: "Phase 1: Foundations",
  start_day: 1,
  end_day: 30,
});
assert(validPhase.success, "Test 9: phasesRowSchema validates correct phase");

// Phases: invalid end_day < start_day
const invalidPhase = phasesRowSchema.safeParse({
  sequence: 2,
  name: "Phase 2: Inverted",
  start_day: 40,
  end_day: 30,
});
assert(
  !invalidPhase.success,
  "Test 10: phasesRowSchema rejects end_day < start_day",
);

// Sessions: valid
const validSession = sessionsRowSchema.safeParse({
  code: "S01",
  sequence: 1,
  day_number: 1,
  title: "Welcome Assembly",
  audience: "cohort",
});
assert(
  validSession.success && validSession.data.code === "S01",
  "Test 11: sessionsRowSchema validates session format",
);

// Sessions: invalid code format (not S01 / S101)
const invalidSession = sessionsRowSchema.safeParse({
  code: "SESSION_1",
  sequence: 1,
  day_number: 1,
  title: "Invalid Code Format",
});
assert(
  !invalidSession.success,
  "Test 12: sessionsRowSchema rejects non-SXX code format",
);

// Inventory Plan (Gift & Merchandise proposals): valid
const validInventoryPlan = inventoryPlanRowSchema.safeParse({
  sku: "BAG-PRO-99",
  proposed_quantity: "50",
  proposed_unit_cost: "25.50",
  notes: "Batch 1 Forecast",
});
assert(
  validInventoryPlan.success &&
    validInventoryPlan.data.proposed_quantity === 50 &&
    validInventoryPlan.data.proposed_unit_cost === 25.5,
  "Test 13: inventoryPlanRowSchema coerces and validates gift proposals",
);

// Inventory Plan: invalid negative proposed_quantity
const invalidInventoryPlan = inventoryPlanRowSchema.safeParse({
  sku: "BAG-PRO-99",
  proposed_quantity: -10,
});
assert(
  !invalidInventoryPlan.success,
  "Test 14: inventoryPlanRowSchema rejects negative proposed quantity",
);

// ---------------------------------------------------------------------------
// 5. Batch Preview and Reconciliation (Create vs Update vs Conflicts)
// ---------------------------------------------------------------------------

const existingCohortDays = new Set(["1", "2"]); // Days 1 and 2 already exist in database
const incomingBatch = [
  { day_number: 1, title: "Day 1 Updated", planned_minutes: 120 }, // Should be 'update'
  { day_number: 2, title: "Day 2 Updated", planned_minutes: 180 }, // Should be 'update'
  { day_number: 3, title: "Day 3 New", planned_minutes: 150 }, // Should be 'create'
  { day_number: 4, title: "Day 4 New", planned_minutes: 120 }, // Should be 'create'
];

const previewResult = validateAndPreviewImport({
  importType: "cohort_days",
  rawRows: incomingBatch,
  existingKeys: existingCohortDays,
  contentChecksum: checksum1,
});

assert(
  previewResult.success,
  "Test 13: validateAndPreviewImport succeeds for valid batch",
);
assert(
  previewResult.preview.totalRows === 4,
  "Test 14: preview totalRows is 4",
);
assert(
  previewResult.preview.updates === 2,
  "Test 15: preview correctly identifies 2 updates",
);
assert(
  previewResult.preview.additions === 2,
  "Test 16: preview correctly identifies 2 additions",
);
assert(
  previewResult.preview.conflicts === 0,
  "Test 17: preview reports 0 conflicts",
);

// Inventory Plan Batch Preview (Diff against existing variant SKUs)
const existingSkus = new Set(["BAG-PRO-99"]);
const giftBatch = [
  { sku: "BAG-PRO-99", proposed_quantity: 60, proposed_unit_cost: 26 }, // Update
  { sku: "HOODIE-VEDAM-01", proposed_quantity: 100, proposed_unit_cost: 35 }, // Create
];

const giftPreview = validateAndPreviewImport({
  importType: "inventory_plan",
  rawRows: giftBatch,
  existingKeys: existingSkus,
  contentChecksum: checksum1,
});

assert(
  giftPreview.success &&
    giftPreview.preview.additions === 1 &&
    giftPreview.preview.updates === 1 &&
    giftPreview.preview.conflicts === 0,
  "Test 17b: validateAndPreviewImport accurately previews inventory_plan proposals",
);

// ---------------------------------------------------------------------------
// 6. Duplicate Key Within Incoming Batch
// ---------------------------------------------------------------------------

const duplicateBatch = [
  { day_number: 5, title: "Day 5 First", planned_minutes: 120 },
  { day_number: 5, title: "Day 5 Duplicate", planned_minutes: 120 }, // Duplicate!
];

const dupResult = validateAndPreviewImport({
  importType: "cohort_days",
  rawRows: duplicateBatch,
  existingKeys: new Set(),
  contentChecksum: checksum1,
});

assert(
  !dupResult.success,
  "Test 18: Batch with internal duplicate fails validation",
);
assert(
  dupResult.preview.conflicts === 1,
  "Test 19: Internal duplicate flagged as conflict",
);

// ---------------------------------------------------------------------------
// 7. Create Import Job Schema (Input Gate)
// ---------------------------------------------------------------------------

const validCreateInput = {
  cohortId: "a0000000-0000-4000-8000-000000000001",
  importType: "cohort_days",
  sourceReference: "curriculum_plan_2026.csv",
  sourceChecksum: checksum1,
  rawContent: rawCsv,
  format: "csv",
};

const createJobParsed = createImportJobSchema.safeParse(validCreateInput);
assert(
  createJobParsed.success,
  "Test 20: createImportJobSchema validates complete job payload",
);

console.log(`\nF33 IMPORT TEST SUMMARY: ${passed} passed, ${failed} failed`);
if (failed > 0) {
  process.exit(1);
}
