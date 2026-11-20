import {
  decideApprovalSchema,
  withdrawApprovalSchema,
  validateDecideInput,
  validateWithdrawInput,
  type DecideApprovalInput,
  type WithdrawApprovalInput,
  type ActionResult,
  type ApprovalDecisionValue,
  type ApprovalStatus,
  type AppRole,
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
// Simulation Harness for Server Actions, Capabilities & Query Logic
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
      msg.includes("Cannot withdraw request") ||
      msg.includes("already")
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

interface MockRoleGrant {
  role: AppRole;
  scope_type: "global" | "cohort" | "track" | "pod";
  scope_id: string | null;
  status: "active" | "revoked" | "expired";
  valid_from: string;
  valid_until: string | null;
  revoked_at: string | null;
}

interface MockApprovalRequest {
  id: string;
  requested_by: string;
  approver_role: AppRole;
  cohort_id: string | null;
  status: ApprovalStatus;
}

/**
 * Pure simulation of getApprovalRequestDetail capability calculation logic.
 * Aligned with decide_approval_request and withdraw_approval_request database RPCs.
 */
function computeCapabilities(
  userId: string,
  request: MockApprovalRequest,
  grants: MockRoleGrant[],
  now: Date = new Date(),
) {
  const isRequester = userId === request.requested_by;

  const hasActiveGrant = grants.some((grant) => {
    if (grant.status !== "active") return false;
    if (grant.revoked_at) return false;
    if (grant.valid_from && new Date(grant.valid_from) > now) return false;
    if (grant.valid_until && new Date(grant.valid_until) <= now) return false;

    // Database RPC require_role(array[approver_role], cohort_id) strictly requires the exact approver_role
    if (grant.role !== request.approver_role) return false;

    if (grant.scope_type === "global") return true;
    if (
      request.cohort_id &&
      grant.scope_type === "cohort" &&
      grant.scope_id === request.cohort_id
    ) {
      return true;
    }
    return false;
  });

  const isGovOrAdmin = grants.some((g) => {
    if (g.status !== "active") return false;
    if (g.revoked_at) return false;
    if (g.valid_from && new Date(g.valid_from) > now) return false;
    if (g.valid_until && new Date(g.valid_until) <= now) return false;
    return g.role === "governance" || g.role === "platform_admin";
  });

  const canWithdraw =
    (isRequester || isGovOrAdmin) &&
    ["submitted", "changes_requested"].includes(request.status);

  const canDecide =
    !isRequester && request.status === "submitted" && hasActiveGrant;

  return { canDecide, canWithdraw, isRequester };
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

/**
 * Pure simulation of query status filtering for approval history.
 */
function resolveHistoryStatusFilter(selectedStatus?: ApprovalStatus) {
  if (selectedStatus) {
    return [selectedStatus];
  }
  return ["approved", "declined", "withdrawn", "changes_requested"];
}

// ============================================================================
// Test Execution
// ============================================================================

async function runTests() {
  console.log("=== STARTING F38 APPROVALS TEST SUITE ===\n");

  const VALID_UUID = "a1111111-1111-4111-8111-111111111111";
  const ANOTHER_UUID = "b2222222-2222-4222-8222-222222222222";
  const COHORT_UUID = "c3333333-3333-4333-8333-333333333333";
  const OTHER_COHORT_UUID = "c4444444-4444-4444-8444-444444444444";

  // --------------------------------------------------------------------------
  // SECTION 1: Direct Zod Schema & validateDecideInput Tests
  // --------------------------------------------------------------------------

  // Test 1: Direct Zod safeParse for all 3 valid decisions
  {
    const decisions: ApprovalDecisionValue[] = [
      "approved",
      "declined",
      "changes_requested",
    ];
    for (const d of decisions) {
      const parsed = decideApprovalSchema.safeParse({
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: d,
        reason: `Valid decision reason for ${d}`,
      });
      assert(
        parsed.success && parsed.data.decision === d,
        `Test 1: Zod schema directly parses valid decision '${d}'`,
      );

      const result = validateDecideInput({
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: d,
        reason: `Valid decision reason for ${d}`,
      });
      assert(
        result.valid && result.data?.decision === d,
        `Test 1b: validateDecideInput wrapper returns valid for '${d}'`,
      );
    }
  }

  // Test 2: Invalid requestId (empty, malformed, non-UUID)
  {
    const invalidIds = ["", "not-a-uuid", "12345", "a1111111-1111-4111-8111"];
    for (const id of invalidIds) {
      const parsed = decideApprovalSchema.safeParse({
        requestId: id,
        requestVersion: 1,
        decision: "approved",
        reason: "Valid reason",
      });
      assert(!parsed.success, `Test 2a: Zod rejects invalid requestId '${id}'`);

      const result = validateDecideInput({
        requestId: id,
        requestVersion: 1,
        decision: "approved",
        reason: "Valid reason",
      });
      assert(
        !result.valid && !!result.fieldErrors?.requestId,
        `Test 2b: validateDecideInput returns field error for requestId '${id}'`,
      );
    }
  }

  // Test 3: Invalid requestVersion (0, negative, float, NaN)
  {
    const invalidVersions = [0, -1, -100, 1.5, NaN, Infinity];
    for (const v of invalidVersions) {
      const parsed = decideApprovalSchema.safeParse({
        requestId: VALID_UUID,
        requestVersion: v,
        decision: "approved",
        reason: "Valid reason",
      });
      assert(
        !parsed.success,
        `Test 3a: Zod rejects invalid requestVersion '${v}'`,
      );

      const result = validateDecideInput({
        requestId: VALID_UUID,
        requestVersion: v,
        decision: "approved",
        reason: "Valid reason",
      });
      assert(
        !result.valid && !!result.fieldErrors?.requestVersion,
        `Test 3b: validateDecideInput returns field error for requestVersion '${v}'`,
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
      const parsed = decideApprovalSchema.safeParse({
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: d as unknown as ApprovalDecisionValue,
        reason: "Valid reason",
      });
      assert(
        !parsed.success,
        `Test 4a: Zod rejects unsupported decision value '${d}'`,
      );

      const result = validateDecideInput({
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: d as unknown as ApprovalDecisionValue,
        reason: "Valid reason",
      });
      assert(
        !result.valid && !!result.fieldErrors?.decision,
        `Test 4b: validateDecideInput returns field error for decision '${d}'`,
      );
    }
  }

  // Test 5: Empty / whitespace reason rejected by Zod
  {
    const emptyReasons = ["", "   ", "\t\n\r  "];
    for (const r of emptyReasons) {
      const parsed = decideApprovalSchema.safeParse({
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: "approved",
        reason: r,
      });
      assert(!parsed.success, "Test 5a: Zod rejects empty/whitespace reason");

      const result = validateDecideInput({
        requestId: VALID_UUID,
        requestVersion: 1,
        decision: "approved",
        reason: r,
      });
      assert(
        !result.valid && !!result.fieldErrors?.reason,
        "Test 5b: validateDecideInput returns field error for empty reason",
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
      "Test 6a: Reason of exactly 5,000 characters accepted by Zod",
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
      "Test 6b: Reason of 5,001 characters rejected by Zod",
    );
  }

  // --------------------------------------------------------------------------
  // SECTION 2: Direct Zod Schema & validateWithdrawInput Tests
  // --------------------------------------------------------------------------

  // Test 7: Valid withdrawal input parsed by Zod
  {
    const parsed = withdrawApprovalSchema.safeParse({
      requestId: VALID_UUID,
      reason: "No longer needed due to revised plan.",
    });
    assert(
      parsed.success &&
        parsed.data.requestId === VALID_UUID &&
        parsed.data.reason === "No longer needed due to revised plan.",
      "Test 7a: Zod schema directly parses valid withdrawal",
    );

    const result = validateWithdrawInput({
      requestId: VALID_UUID,
      reason: "No longer needed due to revised plan.",
    });
    assert(
      result.valid && result.data?.requestId === VALID_UUID,
      "Test 7b: validateWithdrawInput wrapper returns valid",
    );
  }

  // Test 8: Invalid requestId in withdrawal
  {
    const parsed = withdrawApprovalSchema.safeParse({
      requestId: "invalid-uuid",
      reason: "Valid reason",
    });
    assert(!parsed.success, "Test 8a: Zod rejects invalid withdrawal UUID");

    const result = validateWithdrawInput({
      requestId: "invalid-uuid",
      reason: "Valid reason",
    });
    assert(
      !result.valid && !!result.fieldErrors?.requestId,
      "Test 8b: validateWithdrawInput returns field error for invalid UUID",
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
      "Test 9: Empty reason in withdrawal rejected by Zod",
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
      "Test 10b: Withdrawal reason of 1,001 characters rejected by Zod",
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
  // SECTION 5: Approval History Completeness & Filter Tests
  // --------------------------------------------------------------------------

  // Test 21: Default history query includes changes_requested along with terminal states
  {
    const filterWithoutStatus = resolveHistoryStatusFilter();
    assert(
      filterWithoutStatus.includes("changes_requested") &&
        filterWithoutStatus.includes("approved") &&
        filterWithoutStatus.includes("declined") &&
        filterWithoutStatus.includes("withdrawn") &&
        filterWithoutStatus.length === 4,
      "Test 21: Unfiltered history query includes 'changes_requested', 'approved', 'declined', and 'withdrawn'",
    );
  }

  // Test 22: Specific status filter in history returns exact status
  {
    const specificChangesRequested =
      resolveHistoryStatusFilter("changes_requested");
    assert(
      specificChangesRequested.length === 1 &&
        specificChangesRequested[0] === "changes_requested",
      "Test 22a: Specific 'changes_requested' filter selects only changes_requested",
    );

    const specificApproved = resolveHistoryStatusFilter("approved");
    assert(
      specificApproved.length === 1 && specificApproved[0] === "approved",
      "Test 22b: Specific 'approved' filter selects only approved",
    );
  }

  // --------------------------------------------------------------------------
  // SECTION 6: Capability Calculation & Authorization Edge Cases
  // --------------------------------------------------------------------------

  const BASE_REQUEST: MockApprovalRequest = {
    id: VALID_UUID,
    requested_by: "requester-id",
    approver_role: "mentor",
    cohort_id: COHORT_UUID,
    status: "submitted",
  };

  // Test 23: Separation of duties - requester cannot decide own request
  {
    const caps = computeCapabilities(
      "requester-id",
      BASE_REQUEST,
      [
        {
          role: "mentor",
          scope_type: "cohort",
          scope_id: COHORT_UUID,
          status: "active",
          valid_from: "2026-01-01T00:00:00Z",
          valid_until: null,
          revoked_at: null,
        },
      ],
      new Date("2026-06-01T00:00:00Z"),
    );
    assert(
      !caps.canDecide && caps.isRequester && caps.canWithdraw,
      "Test 23: Requester holding approver role has canDecide=false (separation of duties) and canWithdraw=true",
    );
  }

  // Test 24: Unrelated governance user cannot decide mentor request
  // (Database RPC requires v_request.approver_role strictly)
  {
    const caps = computeCapabilities(
      "gov-user-id",
      BASE_REQUEST,
      [
        {
          role: "governance",
          scope_type: "global",
          scope_id: null,
          status: "active",
          valid_from: "2026-01-01T00:00:00Z",
          valid_until: null,
          revoked_at: null,
        },
      ],
      new Date("2026-06-01T00:00:00Z"),
    );
    assert(
      !caps.canDecide,
      "Test 24: User holding only 'governance' has canDecide=false on a 'mentor' request (matches database require_role)",
    );
    assert(
      caps.canWithdraw,
      "Test 24b: User holding 'governance' can withdraw request under governance oversight",
    );
  }

  // Test 25: Valid in-scope mentor can decide
  {
    const caps = computeCapabilities(
      "mentor-id",
      BASE_REQUEST,
      [
        {
          role: "mentor",
          scope_type: "cohort",
          scope_id: COHORT_UUID,
          status: "active",
          valid_from: "2026-01-01T00:00:00Z",
          valid_until: null,
          revoked_at: null,
        },
      ],
      new Date("2026-06-01T00:00:00Z"),
    );
    assert(
      caps.canDecide && !caps.isRequester,
      "Test 25: Valid in-scope mentor has canDecide=true",
    );
  }

  // Test 26: Out-of-scope cohort mentor cannot decide
  {
    const caps = computeCapabilities(
      "other-mentor-id",
      BASE_REQUEST,
      [
        {
          role: "mentor",
          scope_type: "cohort",
          scope_id: OTHER_COHORT_UUID,
          status: "active",
          valid_from: "2026-01-01T00:00:00Z",
          valid_until: null,
          revoked_at: null,
        },
      ],
      new Date("2026-06-01T00:00:00Z"),
    );
    assert(
      !caps.canDecide,
      "Test 26: Mentor scoped to different cohort has canDecide=false",
    );
  }

  // Test 27: Expired role grant cannot decide
  {
    const caps = computeCapabilities(
      "mentor-id",
      BASE_REQUEST,
      [
        {
          role: "mentor",
          scope_type: "cohort",
          scope_id: COHORT_UUID,
          status: "active",
          valid_from: "2026-01-01T00:00:00Z",
          valid_until: "2026-05-01T00:00:00Z", // expired before June
          revoked_at: null,
        },
      ],
      new Date("2026-06-01T00:00:00Z"),
    );
    assert(
      !caps.canDecide,
      "Test 27: Mentor with expired grant has canDecide=false",
    );
  }

  // Test 28: Revoked role grant cannot decide
  {
    const caps = computeCapabilities(
      "mentor-id",
      BASE_REQUEST,
      [
        {
          role: "mentor",
          scope_type: "cohort",
          scope_id: COHORT_UUID,
          status: "active",
          valid_from: "2026-01-01T00:00:00Z",
          valid_until: null,
          revoked_at: "2026-04-01T00:00:00Z", // revoked
        },
      ],
      new Date("2026-06-01T00:00:00Z"),
    );
    assert(
      !caps.canDecide,
      "Test 28: Mentor with revoked grant has canDecide=false",
    );
  }

  // Test 29: Future valid_from role grant cannot decide
  {
    const caps = computeCapabilities(
      "mentor-id",
      BASE_REQUEST,
      [
        {
          role: "mentor",
          scope_type: "cohort",
          scope_id: COHORT_UUID,
          status: "active",
          valid_from: "2026-07-01T00:00:00Z", // future
          valid_until: null,
          revoked_at: null,
        },
      ],
      new Date("2026-06-01T00:00:00Z"),
    );
    assert(
      !caps.canDecide,
      "Test 29: Mentor with future valid_from has canDecide=false",
    );
  }

  // Test 30: Non-submitted status cannot be decided
  {
    const statuses: ApprovalStatus[] = [
      "approved",
      "declined",
      "changes_requested",
      "withdrawn",
    ];
    for (const s of statuses) {
      const caps = computeCapabilities(
        "mentor-id",
        { ...BASE_REQUEST, status: s },
        [
          {
            role: "mentor",
            scope_type: "cohort",
            scope_id: COHORT_UUID,
            status: "active",
            valid_from: "2026-01-01T00:00:00Z",
            valid_until: null,
            revoked_at: null,
          },
        ],
        new Date("2026-06-01T00:00:00Z"),
      );
      assert(
        !caps.canDecide,
        `Test 30: Request with status '${s}' has canDecide=false`,
      );
    }
  }

  // Test 31: Withdrawal disallowed for already resolved requests
  {
    const resolvedStatuses: ApprovalStatus[] = [
      "approved",
      "declined",
      "withdrawn",
    ];
    for (const s of resolvedStatuses) {
      const caps = computeCapabilities(
        "requester-id",
        { ...BASE_REQUEST, status: s },
        [],
        new Date("2026-06-01T00:00:00Z"),
      );
      assert(
        !caps.canWithdraw,
        `Test 31: Requester cannot withdraw request in '${s}' status`,
      );
    }
  }

  // Test 32: Withdrawal permitted for submitted and changes_requested
  {
    const withdrawableStatuses: ApprovalStatus[] = [
      "submitted",
      "changes_requested",
    ];
    for (const s of withdrawableStatuses) {
      const caps = computeCapabilities(
        "requester-id",
        { ...BASE_REQUEST, status: s },
        [],
        new Date("2026-06-01T00:00:00Z"),
      );
      assert(
        caps.canWithdraw,
        `Test 32: Requester can withdraw request in '${s}' status`,
      );
    }
  }

  // --------------------------------------------------------------------------
  // SECTION 7: Pagination & Filter Bounds Tests
  // --------------------------------------------------------------------------

  // Test 33: Negative or zero page clamped to 1
  {
    const p0 = calculatePagination(0, 20);
    assert(
      p0.page === 1 && p0.from === 0 && p0.to === 19,
      "Test 33a: Page 0 clamped to page 1",
    );

    const pNeg = calculatePagination(-5, 20);
    assert(
      pNeg.page === 1 && pNeg.from === 0 && pNeg.to === 19,
      "Test 33b: Negative page clamped to page 1",
    );
  }

  // Test 34: Limit clamped to 1..100
  {
    const pHigh = calculatePagination(1, 500);
    assert(
      pHigh.limit === 100 && pHigh.to === 99,
      "Test 34a: Limit > 100 clamped to 100",
    );

    const pLow = calculatePagination(1, -10);
    assert(
      pLow.limit === 1 && pLow.to === 0,
      "Test 34b: Limit < 1 clamped to 1",
    );
  }

  // Test 35: Default parameters
  {
    const pDef = calculatePagination(undefined, undefined);
    assert(
      pDef.page === 1 && pDef.limit === 20 && pDef.from === 0 && pDef.to === 19,
      "Test 35: Default pagination parameters use page 1, limit 20",
    );
  }

  // Test 36: Page 3 offset calculation
  {
    const p3 = calculatePagination(3, 15);
    assert(
      p3.page === 3 && p3.limit === 15 && p3.from === 30 && p3.to === 44,
      "Test 36: Page 3 with limit 15 produces range [30, 44]",
    );
  }

  console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error("Test execution threw unexpected error:", err);
  process.exit(1);
});
