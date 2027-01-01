import assert from "node:assert/strict";
import test from "node:test";
import {
  validateSaveOnboardingStepInput,
  validateToggleOnboardingStepInput,
} from "../types/onboarding";

const VALID_UUID_1 = "11111111-1111-4111-8111-111111111111";
const VALID_UUID_2 = "22222222-2222-4222-8222-222222222222";

test("validateToggleOnboardingStepInput accepts valid payload", () => {
  const res = validateToggleOnboardingStepInput({
    membership_id: VALID_UUID_1,
    step_id: VALID_UUID_2,
    completed: true,
  });

  assert.equal(res.valid, true);
  assert.deepEqual(res.data, {
    membership_id: VALID_UUID_1,
    step_id: VALID_UUID_2,
    completed: true,
  });
});

test("validateToggleOnboardingStepInput rejects invalid UUIDs and non-boolean completed", () => {
  const res = validateToggleOnboardingStepInput({
    membership_id: "not-a-uuid",
    step_id: "",
    completed: "yes",
  });

  assert.equal(res.valid, false);
  assert.ok(res.fieldErrors?.membership_id);
  assert.ok(res.fieldErrors?.step_id);
  assert.ok(res.fieldErrors?.completed);
});

test("validateSaveOnboardingStepInput accepts valid create payload", () => {
  const res = validateSaveOnboardingStepInput({
    cohort_id: VALID_UUID_1,
    title: "Configure pnpm workspace",
    description: "Install pnpm globally and verify corepack shim works.",
    category: "runtime",
    command_snippet: "corepack enable && pnpm -v",
    required: true,
    sort_order: 55,
    reason: "Added for cohort tooling",
  });

  assert.equal(res.valid, true);
  assert.equal(res.data?.cohort_id, VALID_UUID_1);
  assert.equal(res.data?.category, "runtime");
  assert.equal(res.data?.sort_order, 55);
  assert.equal(res.data?.required, true);
});

test("validateSaveOnboardingStepInput rejects short title, bad category, and out-of-range sort_order", () => {
  const res = validateSaveOnboardingStepInput({
    title: "Hi",
    description: "Too",
    category: "unknown",
    sort_order: -5,
  });

  assert.equal(res.valid, false);
  assert.ok(res.fieldErrors?.title);
  assert.ok(res.fieldErrors?.description);
  assert.ok(res.fieldErrors?.category);
  assert.ok(res.fieldErrors?.sort_order);
});
