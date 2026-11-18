import {
  validateDecideInput,
  validateWithdrawInput,
  type DecideApprovalInput,
  type WithdrawApprovalInput,
  type ActionResult,
  type ApprovalDecisionValue,
} from "../types/approvals";

// ============================================================================
// Approvals Application Layer Test Suite (F38)
// ============================================================================

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    console.log(`✓ PASS: ${message}`);
    passed++;
  } else {
    console.error(`✗ FAIL: ${message}`);
    failed++;
  }
}

// ============================================================================
// Simulation Harness for Server Actions & Error Mappings
// ============================================================================

interface MockRpcResult {
  data: string | null;
  error: {
    message: string;
    code?: string;
  } | null;
}

/**
 * Simulates decideApproval Server Action error mapping and database invariants.
 */
function simulateDecideApproval(
  input: DecideApprovalInput,
  context: {
    user: { id: string } | null;
    rpcResult: MockRpcResult;
  },
): ActionResult {
  const validation = validateDecideInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid decision parameters.",
    };
  }

  const { requestId } = validation.data;

  if (!context.user) {
    return {
      success: false,
      error: "Authentication required. Please sign in to decide this request.",
    };
  }

  const { data: decisionId, error: rpcError } = context.rpcResult;

  if (rpcError) {
    const msg = rpcError.message || "";
    const code = rpcError.code || "";

    if (
      msg.includes("Separation of duties") ||
      msg.includes("requesters must recuse")
    ) {
      return {
        success: false,
        error:
          "Separation of duties: requesters must recuse from deciding their own approval requests.",
      };
    }

    if (
      msg.includes("Stale request") ||
      msg.includes("reviewed but the current version is")
    ) {
      return {
        success: false,
        error:
          "Stale request version: the request details were revised while you were reviewing. Please refresh and review the latest version.",
      };
    }

    if (msg.includes("is not awaiting a decision")) {
      return {
        success: false,
        error:
          "This approval request is no longer awaiting a decision. It may have already been resolved or withdrawn.",
      };
    }

    if (
      code === "42501" ||
      msg.includes("Not authorized") ||
      msg.includes("requires an active")
    ) {
      return {
        success: false,
        error:
          "You do not have the required role grant to decide this approval request.",
      };
    }

    return {
      success: false,
      error: msg || "Failed to record approval decision.",
    };
  }

  return {
    success: true,
    data: { id: decisionId ?? requestId },
  };
}

/**
 * Simulates withdrawApproval Server Action error mapping and database invariants.
 */
function simulateWithdrawApproval(
  input: WithdrawApprovalInput,
  context: {
    user: { id: string } | null;
    rpcResult: MockRpcResult;
  },
): ActionResult {
  const validation = validateWithdrawInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid withdrawal parameters.",
    };
  }

  const { requestId } = validation.data;

  if (!context.user) {
    return {
      success: false,
      error:
        "Authentication required. Please sign in to withdraw this request.",
    };
  }

  const { data: withdrawnId, error: rpcError } = context.rpcResult;

  if (rpcError) {
    const msg = rpcError.message || "";
    const code = rpcError.code || "";

    if (
      msg.includes("Only the original requester") ||
      msg.includes("can withdraw")
    ) {
      return {
        success: false,
        error: "You can only withdraw approval requests that you submitted.",
      };
    }

    if (
      msg.includes("not in submitted state") ||
      msg.includes("Cannot withdraw request")
    ) {
      return {
        success: false,
        error:
          "Only submitted approval requests awaiting review can be withdrawn.",
      };
    }

    if (code === "42501" || msg.includes("Not authorized")) {
      return {
        success: false,
        error: "You are not authorized to withdraw this approval request.",
      };
    }

    return {
      success: false,
      error: msg || "Failed to withdraw approval request.",
    };
  }

  return {
    success: true,
    data: { id: withdrawnId ?? requestId },
  };
}

/**
 * Pure simulation of pagination helper logic.
 */
function calculatePagination(pageParam?: number, limitParam?: number) {
  const page = Math.max(1, pageParam ?? 1);
  const limit = Math.min(100, Math.max(1, limitParam ?? 20));
  const from = (page - 1) * limit;
  const to = from + limit - 1;
  return { page, limit, from, to };
}

// ============================================================================
// Test Execution
// ============================================================================

async function runTests() {
  console.log("=== STARTING F38 APPROVALS TEST SUITE ===\n");

  const VALID_UUID = "a1111111-1111-4111-8111-111111111111";
  const ANOTHER_UUID = "b2222222-2222-4222-8222-222222222222";

  // --------------------------------------------------------------------------
  // SECTION 1: validateDecideInput Tests
  // --------------------------------------------------------------------------

  // Test 1: Valid inputs for all 3 decision values
  {
    const decisions: ApprovalDecisionValue[] = [
      "approved",
      "declined",
      "changes_requested",
    ];
    for (const d of decisions) {
      const result = validateDecideInput({
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: d,
        reason: `Valid decision reason for ${d}`,
      });
      assert(
        result.valid && result.data?.decision === d,
        `Test 1: Valid decision input accepted for '${d}'`,
      );
    }
  }

  // Test 2: Invalid requestId (empty, malformed, non-UUID)
  {
    const invalidIds = ["", "not-a-uuid", "12345", "a1111111-1111-4111-8111"];
    for (const id of invalidIds) {
      const result = validateDecideInput({
        requestId: id,
        requestVersion: 1,
        decision: "approved",
        reason: "Valid reason",
      });
      assert(
        !result.valid && !!result.fieldErrors?.requestId,
        `Test 2: Invalid requestId '${id}' rejected with field error`,
      );
    }
  }

  // Test 3: Invalid requestVersion (0, negative, float, NaN)
  {
    const invalidVersions = [0, -1, -100, 1.5, NaN, Infinity];
    for (const v of invalidVersions) {
      const result = validateDecideInput({
        requestId: VALID_UUID,
        requestVersion: v,
        decision: "approved",
        reason: "Valid reason",
      });
      assert(
        !result.valid && !!result.fieldErrors?.requestVersion,
        `Test 3: Invalid requestVersion '${v}' rejected with field error`,
      );
    }
  }

  // Test 4: Invalid decision enum value
  {
    const invalidDecisions = [
      "pending",
      "withdrawn",
      "submitted",
      "accepted",
      "",
      "UNKNOWN",
    ];
    for (const d of invalidDecisions) {
      const result = validateDecideInput({
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: d as unknown as ApprovalDecisionValue,
        reason: "Valid reason",
      });
      assert(
        !result.valid && !!result.fieldErrors?.decision,
        `Test 4: Unsupported decision value '${d}' rejected with field error`,
      );
    }
  }

  // Test 5: Empty / whitespace reason rejected
  {
    const emptyReasons = ["", "   ", "\t\n\r  "];
    for (const r of emptyReasons) {
      const result = validateDecideInput({
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: "approved",
        reason: r,
      });
      assert(
        !result.valid && !!result.fieldErrors?.reason,
        "Test 5: Empty or whitespace-only reason rejected",
      );
    }
  }

  // Test 6: Reason character limits (max 5000)
  {
    const exactly5000 = "a".repeat(5000);
    const result5000 = validateDecideInput({
      requestId: VALID_UUID,
      requestVersion: 1,
      decision: "approved",
      reason: exactly5000,
    });
    assert(
      result5000.valid && result5000.data?.reason.length === 5000,
      "Test 6a: Reason of exactly 5,000 characters accepted",
    );

    const over5000 = "a".repeat(5001);
    const resultOver = validateDecideInput({
      requestId: VALID_UUID,
      requestVersion: 1,
      decision: "approved",
      reason: over5000,
    });
    assert(
      !resultOver.valid && !!resultOver.fieldErrors?.reason,
      "Test 6b: Reason of 5,001 characters rejected",
    );
  }

  // --------------------------------------------------------------------------
  // SECTION 2: validateWithdrawInput Tests
  // --------------------------------------------------------------------------

  // Test 7: Valid withdrawal input
  {
    const result = validateWithdrawInput({
      requestId: VALID_UUID,
      reason: "No longer needed due to revised plan.",
    });
    assert(
      result.valid &&
        result.data?.requestId === VALID_UUID &&
        result.data?.reason === "No longer needed due to revised plan.",
      "Test 7: Valid withdrawal input accepted",
    );
  }

  // Test 8: Invalid requestId in withdrawal
  {
    const result = validateWithdrawInput({
      requestId: "invalid-uuid",
      reason: "Valid reason",
    });
    assert(
      !result.valid && !!result.fieldErrors?.requestId,
      "Test 8: Invalid requestId in withdrawal rejected",
    );
  }

  // Test 9: Empty reason in withdrawal
  {
    const result = validateWithdrawInput({
      requestId: VALID_UUID,
      reason: "   ",
    });
    assert(
      !result.valid && !!result.fieldErrors?.reason,
      "Test 9: Empty reason in withdrawal rejected",
    );
  }

  // Test 10: Withdrawal character limits (max 1000)
  {
    const exactly1000 = "w".repeat(1000);
    const result1000 = validateWithdrawInput({
      requestId: VALID_UUID,
      reason: exactly1000,
    });
    assert(
      result1000.valid && result1000.data?.reason.length === 1000,
      "Test 10a: Withdrawal reason of exactly 1,000 characters accepted",
    );

    const over1000 = "w".repeat(1001);
    const resultOver = validateWithdrawInput({
      requestId: VALID_UUID,
      reason: over1000,
    });
    assert(
      !resultOver.valid && !!resultOver.fieldErrors?.reason,
      "Test 10b: Withdrawal reason of 1,001 characters rejected",
    );
  }

  // --------------------------------------------------------------------------
  // SECTION 3: decideApproval Action Error Mapping Tests
  // --------------------------------------------------------------------------

  // Test 11: Unauthenticated caller rejected
  {
    const result = simulateDecideApproval(
      {
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: "approved",
        reason: "Valid reason",
      },
      {
        user: null,
        rpcResult: { data: null, error: null },
      },
    );
    assert(
      !result.success &&
        result.error ===
          "Authentication required. Please sign in to decide this request.",
      "Test 11: Unauthenticated caller rejected with authentication error",
    );
  }

  // Test 12: Separation of duties violation mapping
  {
    const result = simulateDecideApproval(
      {
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: "approved",
        reason: "Attempting self-approval",
      },
      {
        user: { id: "requester-uuid" },
        rpcResult: {
          data: null,
          error: {
            message:
              "Separation of duties: requesters must recuse from deciding their own approval requests.",
          },
        },
      },
    );
    assert(
      !result.success &&
        result.error ===
          "Separation of duties: requesters must recuse from deciding their own approval requests.",
      "Test 12: Separation of duties violation mapped to actionable recusal message",
    );
  }

  // Test 13: Stale request version mapping (optimistic concurrency conflict)
  {
    const result = simulateDecideApproval(
      {
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: "approved",
        reason: "Reviewing stale version",
      },
      {
        user: { id: "approver-uuid" },
        rpcResult: {
          data: null,
          error: {
            message:
              "Stale request: version 1 was reviewed but the current version is 2.",
          },
        },
      },
    );
    assert(
      !result.success &&
        result.error ===
          "Stale request version: the request details were revised while you were reviewing. Please refresh and review the latest version.",
      "Test 13: Stale request version mapped to revision conflict message",
    );
  }

  // Test 14: Not awaiting decision mapping (already decided/withdrawn)
  {
    const result = simulateDecideApproval(
      {
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: "approved",
        reason: "Late review",
      },
      {
        user: { id: "approver-uuid" },
        rpcResult: {
          data: null,
          error: {
            message: "Cannot decide: request is not awaiting a decision.",
          },
        },
      },
    );
    assert(
      !result.success &&
        result.error ===
          "This approval request is no longer awaiting a decision. It may have already been resolved or withdrawn.",
      "Test 14: Not awaiting decision error mapped to status conflict message",
    );
  }

  // Test 15: Missing role grant (42501) mapping
  {
    const result = simulateDecideApproval(
      {
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: "approved",
        reason: "Unauthorized role attempt",
      },
      {
        user: { id: "unauthorized-uuid" },
        rpcResult: {
          data: null,
          error: {
            code: "42501",
            message: "Not authorized: requires an active approver role grant.",
          },
        },
      },
    );
    assert(
      !result.success &&
        result.error ===
          "You do not have the required role grant to decide this approval request.",
      "Test 15: Missing role grant error (42501) mapped to permission error",
    );
  }

  // Test 16: Successful decision returns decision id
  {
    const result = simulateDecideApproval(
      {
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: "approved",
        reason: "All requirements met and verified.",
      },
      {
        user: { id: "valid-approver-uuid" },
        rpcResult: {
          data: ANOTHER_UUID,
          error: null,
        },
      },
    );
    assert(
      result.success && result.data?.id === ANOTHER_UUID,
      "Test 16: Successful decision returns success result with decision id",
    );
  }

  // --------------------------------------------------------------------------
  // SECTION 4: withdrawApproval Action Error Mapping Tests
  // --------------------------------------------------------------------------

  // Test 17: Unauthenticated withdrawal rejected
  {
    const result = simulateWithdrawApproval(
      {
        requestId: VALID_UUID,
        reason: "Valid reason",
      },
      {
        user: null,
        rpcResult: { data: null, error: null },
      },
    );
    assert(
      !result.success &&
        result.error ===
          "Authentication required. Please sign in to withdraw this request.",
      "Test 17: Unauthenticated withdrawal rejected",
    );
  }

  // Test 18: Non-requester withdrawal blocked
  {
    const result = simulateWithdrawApproval(
      {
        requestId: VALID_UUID,
        reason: "Impostor withdrawal",
      },
      {
        user: { id: "other-user" },
        rpcResult: {
          data: null,
          error: {
            message:
              "Only the original requester can withdraw an approval request.",
          },
        },
      },
    );
    assert(
      !result.success &&
        result.error ===
          "You can only withdraw approval requests that you submitted.",
      "Test 18: Non-requester withdrawal blocked with specific message",
    );
  }

  // Test 19: Request not in submitted state
  {
    const result = simulateWithdrawApproval(
      {
        requestId: VALID_UUID,
        reason: "Late withdrawal",
      },
      {
        user: { id: "requester-uuid" },
        rpcResult: {
          data: null,
          error: {
            message:
              "Cannot withdraw request: request is not in submitted state.",
          },
        },
      },
    );
    assert(
      !result.success &&
        result.error ===
          "Only submitted approval requests awaiting review can be withdrawn.",
      "Test 19: Withdrawal of non-submitted request blocked with status message",
    );
  }

  // Test 20: Successful withdrawal returns request id
  {
    const result = simulateWithdrawApproval(
      {
        requestId: VALID_UUID,
        reason: "Project scope changed.",
      },
      {
        user: { id: "requester-uuid" },
        rpcResult: {
          data: VALID_UUID,
          error: null,
        },
      },
    );
    assert(
      result.success && result.data?.id === VALID_UUID,
      "Test 20: Successful withdrawal returns success result with request id",
    );
  }

  // --------------------------------------------------------------------------
  // SECTION 5: Pagination & Filter Bounds Tests
  // --------------------------------------------------------------------------

  // Test 21: Negative or zero page clamped to 1
  {
    const p0 = calculatePagination(0, 20);
    assert(
      p0.page === 1 && p0.from === 0 && p0.to === 19,
      "Test 21a: Page 0 clamped to page 1",
    );

    const pNeg = calculatePagination(-5, 20);
    assert(
      pNeg.page === 1 && pNeg.from === 0 && pNeg.to === 19,
      "Test 21b: Negative page clamped to page 1",
    );
  }

  // Test 22: Limit clamped to 1..100
  {
    const pHigh = calculatePagination(1, 500);
    assert(
      pHigh.limit === 100 && pHigh.to === 99,
      "Test 22a: Limit > 100 clamped to 100",
    );

    const pLow = calculatePagination(1, -10);
    assert(
      pLow.limit === 1 && pLow.to === 0,
      "Test 22b: Limit < 1 clamped to 1",
    );
  }

  // Test 23: Default parameters
  {
    const pDef = calculatePagination(undefined, undefined);
    assert(
      pDef.page === 1 && pDef.limit === 20 && pDef.from === 0 && pDef.to === 19,
      "Test 23: Default pagination parameters use page 1, limit 20",
    );
  }

  // Test 24: Page 3 offset calculation
  {
    const p3 = calculatePagination(3, 15);
    assert(
      p3.page === 3 && p3.limit === 15 && p3.from === 30 && p3.to === 44,
      "Test 24: Page 3 with limit 15 produces range [30, 44]",
    );
  }

  console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error("Test execution threw unexpected error:", err);
  process.exit(1);
});
