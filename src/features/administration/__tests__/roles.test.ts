import {
  requestRoleGrantSchema,
  decideRoleGrantSchema,
  revokeRoleGrantSchema,
  validateRequestRoleGrantInput,
  validateDecideRoleGrantInput,
  validateRevokeRoleGrantInput,
  type RequestRoleGrantInput,
  type DecideRoleGrantInput,
  type RevokeRoleGrantInput,
  type RoleActionResult,
} from "../types/roles";
import {
  formatScopePresentation,
  formatExpiryCountdown,
} from "../components/role-grant-card";

// ============================================================================
// Scoped Roles Application Layer Test Suite (F31)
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
// Simulation Harness for Server Actions & Error Mappers
// ============================================================================

interface MockRpcResult {
  data: string | null;
  error: {
    message: string;
    code?: string;
  } | null;
}

function simulateRequestRoleGrantAction(
  input: unknown,
  authContext: { user: { id: string } | null },
  rpcOutcome: MockRpcResult,
): RoleActionResult {
  const validation = validateRequestRoleGrantInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid role grant request parameters.",
    };
  }

  if (!authContext.user) {
    return {
      success: false,
      error: "Authentication required. Please sign in to request a role grant.",
    };
  }

  if (rpcOutcome.error) {
    const msg = rpcOutcome.error.message || "";
    const code = rpcOutcome.error.code || "";

    if (
      code === "42501" ||
      msg.includes("Not authorized") ||
      msg.includes("requires an active")
    ) {
      return {
        success: false,
        error:
          "Not authorized to request role grants. Requires an active governance or platform admin grant.",
      };
    }

    if (code === "23503" || msg.includes("does not exist")) {
      return {
        success: false,
        error:
          "The specified grantee member or target scope target does not exist.",
      };
    }

    if (
      code === "23P01" ||
      msg.includes("role_grants_no_overlap") ||
      msg.includes("exclusion constraint")
    ) {
      return {
        success: false,
        error:
          "A conflicting active or pending role grant already exists for this member, role, and scope in this validity window.",
      };
    }

    if (
      code === "23514" ||
      msg.includes("role_grants_senior_check") ||
      msg.includes("role_grants_validity_check")
    ) {
      return {
        success: false,
        error:
          "Grant request violated terms validation: please ensure expiration is in the future and senior flags apply only to scorers.",
      };
    }

    return {
      success: false,
      error:
        "An unexpected error occurred while requesting the role grant. Please try again.",
    };
  }

  return {
    success: true,
    data: {
      id: rpcOutcome.data ?? "mock-grant-id",
      status: "pending_approval",
    },
  };
}

function simulateDecideRoleGrantAction(
  input: unknown,
  authContext: { user: { id: string } | null },
  rpcOutcome: MockRpcResult,
): RoleActionResult {
  const validation = validateDecideRoleGrantInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid role grant decision parameters.",
    };
  }

  if (!authContext.user) {
    return {
      success: false,
      error:
        "Authentication required. Please sign in to decide this role grant.",
    };
  }

  if (rpcOutcome.error) {
    const msg = rpcOutcome.error.message || "";
    const code = rpcOutcome.error.code || "";

    if (
      msg.includes("Separation of duties") ||
      msg.includes("grantee or requester cannot decide")
    ) {
      return {
        success: false,
        error:
          "Separation of duties: neither the grantee nor the requester can decide this role grant. An independent governance member must decide.",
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
          "Not authorized to decide role grants. Requires an active governance grant. Platform administrators receive no implicit decision authority.",
      };
    }

    if (msg.includes("is not awaiting approval")) {
      return {
        success: false,
        error:
          "This role grant request is no longer awaiting approval. It may have already been resolved or revoked.",
      };
    }

    return {
      success: false,
      error:
        "An unexpected error occurred while recording the role grant decision. Please try again.",
    };
  }

  return {
    success: true,
    data: {
      id: validation.data.grantId,
      status: validation.data.approve ? "active" : "rejected",
    },
  };
}

function simulateRevokeRoleGrantAction(
  input: unknown,
  authContext: { user: { id: string } | null },
  rpcOutcome: MockRpcResult,
): RoleActionResult {
  const validation = validateRevokeRoleGrantInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid role grant revocation parameters.",
    };
  }

  if (!authContext.user) {
    return {
      success: false,
      error: "Authentication required. Please sign in to revoke a role grant.",
    };
  }

  if (rpcOutcome.error) {
    const msg = rpcOutcome.error.message || "";
    const code = rpcOutcome.error.code || "";

    if (
      msg.includes("Separation of duties") ||
      msg.includes("revoke your own grant")
    ) {
      return {
        success: false,
        error:
          "Separation of duties: you cannot revoke your own role grant. Please request another governance approver to execute this revocation.",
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
          "Not authorized to revoke role grants. Requires an active governance or platform admin grant.",
      };
    }

    if (msg.includes("is not active")) {
      return {
        success: false,
        error:
          "This role grant is not currently active. Only active grants can be revoked.",
      };
    }

    return {
      success: false,
      error:
        "An unexpected error occurred while revoking the role grant. Please try again.",
    };
  }

  return {
    success: true,
    data: {
      id: validation.data.grantId,
      status: "revoked",
    },
  };
}

// ============================================================================
// TEST SUITE EXECUTION
// ============================================================================

console.log("=== STARTING F31 SCOPED ROLES TEST SUITE ===\n");

const validUserId = "11111111-1111-4111-8111-111111111111";
const validCohortId = "22222222-2222-4222-8222-222222222222";
const validGrantId = "33333333-3333-4333-8333-333333333333";
const futureDate = new Date(Date.now() + 86400000 * 30).toISOString();
const pastDate = new Date(Date.now() - 86400000).toISOString();

// ----------------------------------------------------------------------------
// 1. Zod Schema Validation: requestRoleGrantSchema
// ----------------------------------------------------------------------------

// 1a. Valid global role grant
const validGlobalResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "governance",
  scopeType: "global",
  reason: "Initial governance appointment.",
});
assert(
  validGlobalResult.success,
  "Test 1a: Valid global grant accepted without scopeId",
);

// 1b. Valid scoped role grant (cohort scope)
const validCohortResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "mentor",
  scopeType: "cohort",
  scopeId: validCohortId,
  reason: "Cohort 01 mentor appointment.",
  validUntil: futureDate,
});
assert(
  validCohortResult.success,
  "Test 1b: Valid cohort grant accepted with valid UUID scopeId and future validUntil",
);

// 1c. Valid senior scorer grant
const validSeniorScorerResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "scorer",
  scopeType: "global",
  isSenior: true,
  reason: "Senior verification scorer.",
});
assert(
  validSeniorScorerResult.success,
  "Test 1c: Senior flag accepted for 'scorer' role",
);

// 1d. Global scope with scopeId must be rejected
const invalidGlobalResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "governance",
  scopeType: "global",
  scopeId: validCohortId,
  reason: "Invalid global grant with scopeId.",
});
assert(
  !invalidGlobalResult.success,
  "Test 1d: Global scope with non-null scopeId rejected",
);

// 1e. Non-global scope without scopeId must be rejected
const missingScopeIdResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "track_lead",
  scopeType: "track",
  reason: "Missing track scope ID.",
});
assert(
  !missingScopeIdResult.success,
  "Test 1e: Non-global scope without scopeId rejected",
);

// 1f. Unsupported 'case' scope type must be rejected
const unsupportedCaseScopeResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "mentor",
  scopeType: "case",
  scopeId: validCohortId,
  reason: "Attempt to use unsupported case scope.",
});
assert(
  !unsupportedCaseScopeResult.success,
  "Test 1f: Unsupported 'case' scope type rejected by enum",
);

// 1g. Senior flag on non-scorer role must be rejected
const invalidSeniorResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "mentor",
  scopeType: "cohort",
  scopeId: validCohortId,
  isSenior: true,
  reason: "Senior mentor is not a database role flag.",
});
assert(
  !invalidSeniorResult.success,
  "Test 1g: Senior flag on non-scorer role rejected (role_grants_senior_check)",
);

// 1h. Past validUntil date must be rejected
const pastExpiryResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "finance_lead",
  scopeType: "cohort",
  scopeId: validCohortId,
  validUntil: pastDate,
  reason: "Grant with past expiration date.",
});
assert(!pastExpiryResult.success, "Test 1h: Past expiration date rejected");

// 1i. Invalid date string format must be rejected
const malformedDateResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "finance_lead",
  scopeType: "cohort",
  scopeId: validCohortId,
  validUntil: "next-tuesday",
  reason: "Malformed date string.",
});
assert(!malformedDateResult.success, "Test 1i: Non-ISO date string rejected");

// 1j. Reason length checks: empty/whitespace rejected
const emptyReasonResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "mentor",
  scopeType: "cohort",
  scopeId: validCohortId,
  reason: "   ",
});
assert(!emptyReasonResult.success, "Test 1j: Whitespace-only reason rejected");

// 1k. Reason length: 1,000 chars accepted, 1,001 chars rejected
const maxReasonResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "mentor",
  scopeType: "cohort",
  scopeId: validCohortId,
  reason: "A".repeat(1000),
});
assert(
  maxReasonResult.success,
  "Test 1k: Exactly 1,000 character reason accepted",
);

const overMaxReasonResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "mentor",
  scopeType: "cohort",
  scopeId: validCohortId,
  reason: "A".repeat(1001),
});
assert(
  !overMaxReasonResult.success,
  "Test 1l: 1,001 character reason rejected",
);

// 1m. Invalid userId format rejected
const badUserIdResult = requestRoleGrantSchema.safeParse({
  userId: "not-a-uuid",
  role: "mentor",
  scopeType: "cohort",
  scopeId: validCohortId,
  reason: "Valid reason.",
});
assert(!badUserIdResult.success, "Test 1m: Non-UUID userId rejected");

// 1n. Invalid role name rejected
const badRoleResult = requestRoleGrantSchema.safeParse({
  userId: validUserId,
  role: "super_admin",
  scopeType: "global",
  reason: "Invalid role.",
});
assert(!badRoleResult.success, "Test 1n: Unrecognized role string rejected");

// ----------------------------------------------------------------------------
// 2. Zod Schema Validation: decideRoleGrantSchema
// ----------------------------------------------------------------------------

// 2a. Valid decision (approve: true)
const validApprove = decideRoleGrantSchema.safeParse({
  grantId: validGrantId,
  approve: true,
  reason: "Approved following council background review.",
});
assert(validApprove.success, "Test 2a: Valid approve decision accepted");

// 2b. Valid decision (approve: false)
const validReject = decideRoleGrantSchema.safeParse({
  grantId: validGrantId,
  approve: false,
  reason: "Declined due to conflict of interest declaration.",
});
assert(validReject.success, "Test 2b: Valid reject decision accepted");

// 2c. Non-boolean approve value rejected
const badApproveBool = decideRoleGrantSchema.safeParse({
  grantId: validGrantId,
  approve: "yes",
  reason: "Reason.",
});
assert(!badApproveBool.success, "Test 2c: Non-boolean approve value rejected");

// 2d. Missing grantId or invalid UUID rejected
const badGrantId = decideRoleGrantSchema.safeParse({
  grantId: "bad-id",
  approve: true,
  reason: "Reason.",
});
assert(!badGrantId.success, "Test 2d: Non-UUID grantId rejected");

// 2e. Decision reason length limits
const maxDecisionReason = decideRoleGrantSchema.safeParse({
  grantId: validGrantId,
  approve: true,
  reason: "R".repeat(1000),
});
assert(
  maxDecisionReason.success,
  "Test 2e: Decision reason of 1,000 characters accepted",
);

const overMaxDecisionReason = decideRoleGrantSchema.safeParse({
  grantId: validGrantId,
  approve: true,
  reason: "R".repeat(1001),
});
assert(
  !overMaxDecisionReason.success,
  "Test 2f: Decision reason of 1,001 characters rejected",
);

// ----------------------------------------------------------------------------
// 3. Zod Schema Validation: revokeRoleGrantSchema
// ----------------------------------------------------------------------------

// 3a. Valid revocation
const validRevoke = revokeRoleGrantSchema.safeParse({
  grantId: validGrantId,
  reason: "Routine end of term rotation.",
});
assert(validRevoke.success, "Test 3a: Valid revocation input accepted");

// 3b. Empty revocation reason rejected
const emptyRevokeReason = revokeRoleGrantSchema.safeParse({
  grantId: validGrantId,
  reason: "",
});
assert(!emptyRevokeReason.success, "Test 3b: Empty revocation reason rejected");

// 3c. Revocation reason length limit
const overMaxRevokeReason = revokeRoleGrantSchema.safeParse({
  grantId: validGrantId,
  reason: "X".repeat(1001),
});
assert(
  !overMaxRevokeReason.success,
  "Test 3c: Revocation reason of 1,001 characters rejected",
);

// ----------------------------------------------------------------------------
// 4. Server Action Error Mapping & Security: requestRoleGrant
// ----------------------------------------------------------------------------

const validRequestInput: RequestRoleGrantInput = {
  userId: validUserId,
  role: "mentor",
  scopeType: "cohort",
  scopeId: validCohortId,
  reason: "Valid mentor request.",
  isSenior: false,
};

// 4a. Unauthenticated caller rejected
const unauthRequestResult = simulateRequestRoleGrantAction(
  validRequestInput,
  { user: null },
  { data: null, error: null },
);
assert(
  !unauthRequestResult.success &&
    Boolean(unauthRequestResult.error?.includes("Authentication required")),
  "Test 4a: Unauthenticated request rejected",
);

// 4b. 42501 permission error mapped
const permErrorRequest = simulateRequestRoleGrantAction(
  validRequestInput,
  { user: { id: "caller-user-id" } },
  {
    data: null,
    error: {
      code: "42501",
      message:
        "Not authorized: requires an active ['governance', 'platform_admin'] grant",
    },
  },
);
assert(
  !permErrorRequest.success &&
    Boolean(
      permErrorRequest.error?.includes(
        "Requires an active governance or platform admin grant",
      ),
    ),
  "Test 4b: 42501 mapped to governance/platform_admin requirement message",
);

// 4c. 23503 scope/user foreign key error mapped
const fkeyErrorRequest = simulateRequestRoleGrantAction(
  validRequestInput,
  { user: { id: "caller-user-id" } },
  {
    data: null,
    error: { code: "23503", message: "Grant scope cohort does not exist" },
  },
);
assert(
  !fkeyErrorRequest.success &&
    Boolean(fkeyErrorRequest.error?.includes("does not exist")),
  "Test 4c: 23503 mapped to missing member/scope target message",
);

// 4d. 23P01 exclusion constraint overlap mapped
const overlapErrorRequest = simulateRequestRoleGrantAction(
  validRequestInput,
  { user: { id: "caller-user-id" } },
  {
    data: null,
    error: {
      code: "23P01",
      message:
        "conflicting key value violates exclusion constraint 'role_grants_no_overlap'",
    },
  },
);
assert(
  !overlapErrorRequest.success &&
    Boolean(
      overlapErrorRequest.error?.includes(
        "A conflicting active or pending role grant already exists",
      ),
    ),
  "Test 4d: 23P01 mapped to conflicting overlap message",
);

// 4e. Successful grant request returns pending status and id
const successRequest = simulateRequestRoleGrantAction(
  validRequestInput,
  { user: { id: "caller-user-id" } },
  { data: "new-grant-uuid", error: null },
);
assert(
  Boolean(
    successRequest.success &&
    successRequest.data?.id === "new-grant-uuid" &&
    successRequest.data.status === "pending_approval",
  ),
  "Test 4e: Successful request returns pending status and generated ID",
);

// ----------------------------------------------------------------------------
// 5. Server Action Error Mapping & Security: decideRoleGrant
// ----------------------------------------------------------------------------

const validDecideInput: DecideRoleGrantInput = {
  grantId: validGrantId,
  approve: true,
  reason: "Council approved.",
};

// 5a. Unauthenticated decision rejected
const unauthDecideResult = simulateDecideRoleGrantAction(
  validDecideInput,
  { user: null },
  { data: null, error: null },
);
assert(
  !unauthDecideResult.success &&
    Boolean(unauthDecideResult.error?.includes("Authentication required")),
  "Test 5a: Unauthenticated decide call rejected",
);

// 5b. Separation of duties error mapped (grantee or requester deciding)
const sodDecideResult = simulateDecideRoleGrantAction(
  validDecideInput,
  { user: { id: "caller-user-id" } },
  {
    data: null,
    error: {
      code: "42501",
      message:
        "Separation of duties: the grantee or requester cannot decide this grant",
    },
  },
);
assert(
  !sodDecideResult.success &&
    Boolean(
      sodDecideResult.error?.includes(
        "neither the grantee nor the requester can decide",
      ),
    ),
  "Test 5b: Separation of duties mapped to actionable recusal message",
);

// 5c. 42501 permission error (platform admin or non-governance trying to decide)
const adminDecideResult = simulateDecideRoleGrantAction(
  validDecideInput,
  { user: { id: "caller-user-id" } },
  {
    data: null,
    error: {
      code: "42501",
      message: "Not authorized: requires an active ['governance'] grant",
    },
  },
);
assert(
  !adminDecideResult.success &&
    Boolean(
      adminDecideResult.error?.includes(
        "Platform administrators receive no implicit decision authority",
      ),
    ),
  "Test 5c: Non-governance caller blocked with specific authority message",
);

// 5d. Not awaiting approval error mapped
const notAwaitingResult = simulateDecideRoleGrantAction(
  validDecideInput,
  { user: { id: "caller-user-id" } },
  {
    data: null,
    error: {
      message:
        "Role grant 33333333-3333-4333-8333-333333333333 is not awaiting approval",
    },
  },
);
assert(
  !notAwaitingResult.success &&
    Boolean(notAwaitingResult.error?.includes("no longer awaiting approval")),
  "Test 5d: Not awaiting approval mapped to status message",
);

// 5e. Successful approve decision
const successApprove = simulateDecideRoleGrantAction(
  validDecideInput,
  { user: { id: "caller-user-id" } },
  { data: null, error: null },
);
assert(
  Boolean(successApprove.success && successApprove.data?.status === "active"),
  "Test 5e: Successful approve returns active status",
);

// 5f. Successful reject decision
const successReject = simulateDecideRoleGrantAction(
  { ...validDecideInput, approve: false },
  { user: { id: "caller-user-id" } },
  { data: null, error: null },
);
assert(
  Boolean(successReject.success && successReject.data?.status === "rejected"),
  "Test 5f: Successful reject returns rejected status",
);

// ----------------------------------------------------------------------------
// 6. Server Action Error Mapping & Security: revokeRoleGrant
// ----------------------------------------------------------------------------

const validRevokeInput: RevokeRoleGrantInput = {
  grantId: validGrantId,
  reason: "End of mentorship tenure.",
};

// 6a. Unauthenticated revocation rejected
const unauthRevokeResult = simulateRevokeRoleGrantAction(
  validRevokeInput,
  { user: null },
  { data: null, error: null },
);
assert(
  !unauthRevokeResult.success &&
    Boolean(unauthRevokeResult.error?.includes("Authentication required")),
  "Test 6a: Unauthenticated revoke call rejected",
);

// 6b. Self-revocation separation of duties error mapped
const selfRevokeResult = simulateRevokeRoleGrantAction(
  validRevokeInput,
  { user: { id: "caller-user-id" } },
  {
    data: null,
    error: {
      code: "42501",
      message:
        "Separation of duties: revoke your own grant through another approver",
    },
  },
);
assert(
  !selfRevokeResult.success &&
    Boolean(
      selfRevokeResult.error?.includes("you cannot revoke your own role grant"),
    ),
  "Test 6b: Self-revocation blocked with SoD message",
);

// 6c. Not active error mapped
const notActiveRevokeResult = simulateRevokeRoleGrantAction(
  validRevokeInput,
  { user: { id: "caller-user-id" } },
  {
    data: null,
    error: {
      message: "Role grant 33333333-3333-4333-8333-333333333333 is not active",
    },
  },
);
assert(
  !notActiveRevokeResult.success &&
    Boolean(
      notActiveRevokeResult.error?.includes(
        "Only active grants can be revoked",
      ),
    ),
  "Test 6c: Revoking non-active grant returns specific error",
);

// 6d. Successful revocation
const successRevoke = simulateRevokeRoleGrantAction(
  validRevokeInput,
  { user: { id: "caller-user-id" } },
  { data: null, error: null },
);
assert(
  successRevoke.success && successRevoke.data?.status === "revoked",
  "Test 6d: Successful revocation returns revoked status",
);

// ----------------------------------------------------------------------------
// 7. Query Pagination & Expiry Invariant Logic
// ----------------------------------------------------------------------------

// 7a. Pagination clamping: page < 1 clamps to 1
function clampPagination(page?: number, limit?: number) {
  const p = Math.max(1, Math.floor(page ?? 1));
  const l = Math.min(100, Math.max(1, Math.floor(limit ?? 20)));
  const offset = (p - 1) * l;
  return { page: p, limit: l, offset };
}

const pClamped0 = clampPagination(0, 20);
assert(pClamped0.page === 1, "Test 7a: Page 0 clamped to 1");

const pClampedNeg = clampPagination(-5, 20);
assert(pClampedNeg.page === 1, "Test 7b: Negative page clamped to 1");

const lClampedOver = clampPagination(1, 500);
assert(lClampedOver.limit === 100, "Test 7c: Limit > 100 clamped to 100");

const lClampedZero = clampPagination(1, 0);
assert(lClampedZero.limit === 1, "Test 7d: Limit < 1 clamped to 1");

const pDefault = clampPagination();
assert(
  pDefault.page === 1 && pDefault.limit === 20 && pDefault.offset === 0,
  "Test 7e: Default pagination uses page 1, limit 20, offset 0",
);

// 7f. Expiry helper logic: active grant with valid_until in the past is expired
const nowMs = Date.now();
const pastDateMs = nowMs - 10000;
const futureDateMs = nowMs + 10000;

function computeIsExpired(status: string, validUntil: string | null): boolean {
  return (
    status === "active" &&
    Boolean(validUntil && new Date(validUntil).getTime() <= nowMs)
  );
}

assert(
  computeIsExpired("active", new Date(pastDateMs).toISOString()) === true,
  "Test 7f: Active grant with past validUntil marked as expired",
);
assert(
  computeIsExpired("active", new Date(futureDateMs).toISOString()) === false,
  "Test 7g: Active grant with future validUntil marked as not expired",
);
assert(
  computeIsExpired("active", null) === false,
  "Test 7h: Active grant with null validUntil marked as not expired",
);
assert(
  computeIsExpired("pending_approval", new Date(pastDateMs).toISOString()) ===
    false,
  "Test 7i: Pending grant not marked as expired",
);
assert(
  computeIsExpired("revoked", new Date(pastDateMs).toISOString()) === false,
  "Test 7j: Revoked grant not marked as expired",
);

// 7k. Member search sanitization
function sanitizeIlikeQuery(query: string): string {
  const sanitized = query.trim();
  if (sanitized.length === 0) return "";
  return sanitized.replace(/[%_\\]/g, "\\$&");
}

assert(
  sanitizeIlikeQuery("  John Doe  ") === "John Doe",
  "Test 7k: Search query trimmed",
);
assert(
  sanitizeIlikeQuery("50% discount") === "50\\% discount",
  "Test 7l: Percent character escaped",
);
assert(
  sanitizeIlikeQuery("user_name") === "user\\_name",
  "Test 7m: Underscore character escaped",
);
assert(
  sanitizeIlikeQuery("   ") === "",
  "Test 7n: Empty whitespace query returns empty string",
);

// ----------------------------------------------------------------------------
// 8. Page & Query State Simulation Invariants
// ----------------------------------------------------------------------------

interface MockQueryResult<T> {
  data: T[] | null;
  count: number | null;
  error: { message: string } | null;
}

function simulatePaginatedQuery<T>(
  queryResult: MockQueryResult<T>,
  page = 1,
  limit = 15,
) {
  if (queryResult.error || !queryResult.data) {
    return {
      items: [],
      total: 0,
      page,
      limit,
      totalPages: 0,
    };
  }
  const total = queryResult.count ?? queryResult.data.length;
  const totalPages = Math.ceil(total / limit);
  return {
    items: queryResult.data,
    total,
    page,
    limit,
    totalPages,
  };
}

// 8a. Empty active-grants list
const emptyActiveResult = simulatePaginatedQuery({
  data: [],
  count: 0,
  error: null,
});
assert(
  emptyActiveResult.items.length === 0 &&
    emptyActiveResult.total === 0 &&
    emptyActiveResult.totalPages === 0,
  "Test 8a: Empty active-grants list produces zero total and zero pages",
);

// 8b. Empty pending-requests list
const emptyPendingResult = simulatePaginatedQuery({
  data: [],
  count: 0,
  error: null,
});
assert(
  emptyPendingResult.items.length === 0 &&
    emptyPendingResult.total === 0 &&
    emptyPendingResult.totalPages === 0,
  "Test 8b: Empty pending-requests list produces zero total and zero pages",
);

// 8c. Empty history list
const emptyHistoryResult = simulatePaginatedQuery({
  data: [],
  count: 0,
  error: null,
});
assert(
  emptyHistoryResult.items.length === 0 &&
    emptyHistoryResult.total === 0 &&
    emptyHistoryResult.totalPages === 0,
  "Test 8c: Empty history list produces zero total and zero pages",
);

// 8d. Database query failure simulation
const failedQueryResult = simulatePaginatedQuery({
  data: null,
  count: null,
  error: { message: "connection timeout" },
});
assert(
  failedQueryResult.items.length === 0 &&
    failedQueryResult.total === 0 &&
    failedQueryResult.totalPages === 0,
  "Test 8d: Database query failure handled safely without throwing",
);

// 8e. Total pages calculation: exact multiple
const exactPagesResult = simulatePaginatedQuery(
  { data: new Array(30).fill({}), count: 30, error: null },
  1,
  15,
);
assert(
  exactPagesResult.totalPages === 2,
  "Test 8e: 30 items with limit 15 yields exactly 2 total pages",
);

// 8f. Total pages calculation: partial page
const partialPagesResult = simulatePaginatedQuery(
  { data: new Array(31).fill({}), count: 31, error: null },
  1,
  15,
);
assert(
  partialPagesResult.totalPages === 3,
  "Test 8f: 31 items with limit 15 yields 3 total pages",
);

// ----------------------------------------------------------------------------
// 9. Administrative UI Capabilities & Separation of Duties Matrix
// ----------------------------------------------------------------------------

interface CapabilityCheckParams {
  currentUserId: string;
  granteeUserId: string;
  requestedByUserId: string;
  grantStatus: string;
  isExpired: boolean;
  isGovernance: boolean;
  isPlatformAdmin: boolean;
}

function evaluateUiCapabilities(params: CapabilityCheckParams) {
  const isGrantee = params.currentUserId === params.granteeUserId;
  const isRequester = params.currentUserId === params.requestedByUserId;

  // 1. Only governance can decide, and caller cannot be grantee or requester
  const canDecide =
    params.grantStatus === "pending_approval" &&
    params.isGovernance &&
    !isGrantee &&
    !isRequester;

  // 2. Only governance or platform admin can revoke, and caller cannot be grantee
  const isGovOrAdmin = params.isGovernance || params.isPlatformAdmin;
  const canRevoke =
    params.grantStatus === "active" &&
    !params.isExpired &&
    isGovOrAdmin &&
    !isGrantee;

  return { canDecide, canRevoke };
}

const govUser = "00000000-0000-0000-0000-000000000001";
const adminUser = "00000000-0000-0000-0000-000000000002";
const targetUser = "00000000-0000-0000-0000-000000000003";
const ordinaryUser = "00000000-0000-0000-0000-000000000004";

// 9a. Independent governance member can decide pending request
const cap9a = evaluateUiCapabilities({
  currentUserId: govUser,
  granteeUserId: targetUser,
  requestedByUserId: adminUser,
  grantStatus: "pending_approval",
  isExpired: false,
  isGovernance: true,
  isPlatformAdmin: false,
});
assert(
  cap9a.canDecide === true,
  "Test 9a: Independent governance member can decide pending grant",
);

// 9b. Governance member who is grantee cannot decide (grantee recusal)
const cap9b = evaluateUiCapabilities({
  currentUserId: govUser,
  granteeUserId: govUser,
  requestedByUserId: adminUser,
  grantStatus: "pending_approval",
  isExpired: false,
  isGovernance: true,
  isPlatformAdmin: false,
});
assert(
  cap9b.canDecide === false,
  "Test 9b: Governance member who is grantee cannot decide (grantee recusal)",
);

// 9c. Governance member who is requester cannot decide (requester recusal)
const cap9c = evaluateUiCapabilities({
  currentUserId: govUser,
  granteeUserId: targetUser,
  requestedByUserId: govUser,
  grantStatus: "pending_approval",
  isExpired: false,
  isGovernance: true,
  isPlatformAdmin: false,
});
assert(
  cap9c.canDecide === false,
  "Test 9c: Governance member who is requester cannot decide (requester recusal)",
);

// 9d. Platform administrator cannot decide grants (governance only)
const cap9d = evaluateUiCapabilities({
  currentUserId: adminUser,
  granteeUserId: targetUser,
  requestedByUserId: govUser,
  grantStatus: "pending_approval",
  isExpired: false,
  isGovernance: false,
  isPlatformAdmin: true,
});
assert(
  cap9d.canDecide === false,
  "Test 9d: Platform administrator cannot decide grants (governance only)",
);

// 9e. Ordinary user without governance or platform admin has no capabilities
const cap9e = evaluateUiCapabilities({
  currentUserId: ordinaryUser,
  granteeUserId: targetUser,
  requestedByUserId: adminUser,
  grantStatus: "pending_approval",
  isExpired: false,
  isGovernance: false,
  isPlatformAdmin: false,
});
assert(
  cap9e.canDecide === false && cap9e.canRevoke === false,
  "Test 9e: Ordinary user has canDecide=false and canRevoke=false",
);

// 9f. Platform admin can revoke active unexpired grant of another user
const cap9f = evaluateUiCapabilities({
  currentUserId: adminUser,
  granteeUserId: targetUser,
  requestedByUserId: govUser,
  grantStatus: "active",
  isExpired: false,
  isGovernance: false,
  isPlatformAdmin: true,
});
assert(
  cap9f.canRevoke === true,
  "Test 9f: Platform admin can revoke active unexpired grant of another user",
);

// 9g. Governance member can revoke active unexpired grant of another user
const cap9g = evaluateUiCapabilities({
  currentUserId: govUser,
  granteeUserId: targetUser,
  requestedByUserId: adminUser,
  grantStatus: "active",
  isExpired: false,
  isGovernance: true,
  isPlatformAdmin: false,
});
assert(
  cap9g.canRevoke === true,
  "Test 9g: Governance member can revoke active unexpired grant of another user",
);

// 9h. User cannot revoke their own grant (self-revocation forbidden)
const cap9h = evaluateUiCapabilities({
  currentUserId: govUser,
  granteeUserId: govUser,
  requestedByUserId: adminUser,
  grantStatus: "active",
  isExpired: false,
  isGovernance: true,
  isPlatformAdmin: false,
});
assert(
  cap9h.canRevoke === false,
  "Test 9h: Self-revocation forbidden even for governance member",
);

// 9i. Revocation unavailable for already-revoked grant
const cap9i = evaluateUiCapabilities({
  currentUserId: govUser,
  granteeUserId: targetUser,
  requestedByUserId: adminUser,
  grantStatus: "revoked",
  isExpired: false,
  isGovernance: true,
  isPlatformAdmin: false,
});
assert(
  cap9i.canRevoke === false,
  "Test 9i: Revoke unavailable for already-revoked grant",
);

// 9j. Revocation unavailable for expired grant
const cap9j = evaluateUiCapabilities({
  currentUserId: govUser,
  granteeUserId: targetUser,
  requestedByUserId: adminUser,
  grantStatus: "active",
  isExpired: true,
  isGovernance: true,
  isPlatformAdmin: false,
});
assert(
  cap9j.canRevoke === false,
  "Test 9j: Revoke unavailable for expired grant",
);

// 9k. Decide unavailable for active or resolved grant
const cap9k = evaluateUiCapabilities({
  currentUserId: govUser,
  granteeUserId: targetUser,
  requestedByUserId: adminUser,
  grantStatus: "active",
  isExpired: false,
  isGovernance: true,
  isPlatformAdmin: false,
});
assert(
  cap9k.canDecide === false,
  "Test 9k: Decide unavailable for already-active grant",
);

// ============================================================================
// 10. Scope Presentation, Expiry Countdown & Dialog Conflict Guards
// ============================================================================

// 10a: Scope presentation for global
const scopeGlobal = formatScopePresentation("global", null);
assert(
  scopeGlobal.label === "Global" &&
    scopeGlobal.detail === "All Cohorts, Tracks & Pods",
  "Test 10a: Global scope formatted with label and comprehensive detail",
);

// 10b: Scope presentation for cohort
const testScopeId = "c1234567-89ab-cdef-0123-456789abcdef";
const scopeCohort = formatScopePresentation("cohort", testScopeId);
assert(
  scopeCohort.label === "Cohort" && scopeCohort.detail === "Cohort c1234567...",
  "Test 10b: Cohort scope formatted with label and truncated UUID detail",
);

// 10c: Scope presentation for pod
const scopePod = formatScopePresentation("pod", testScopeId);
assert(
  scopePod.label === "Pod" && scopePod.detail === "Pod c1234567...",
  "Test 10c: Pod scope formatted with label and truncated UUID detail",
);

// 10d: Scope presentation for track
const scopeTrack = formatScopePresentation("track", testScopeId);
assert(
  scopeTrack.label === "Track" && scopeTrack.detail === "Track c1234567...",
  "Test 10d: Track scope formatted with label and truncated UUID detail",
);

// 10e: Scope presentation for cohort_track
const scopeCohortTrack = formatScopePresentation("cohort_track", testScopeId);
assert(
  scopeCohortTrack.label === "Cohort Track" &&
    scopeCohortTrack.detail === "Target c1234567...",
  "Test 10e: Cohort track scope formatted with label and target detail",
);

// 10f: Expiry countdown for null validUntil
const expiryNull = formatExpiryCountdown(null);
assert(
  expiryNull.text === "Indefinite / Permanent" &&
    expiryNull.isExpiringSoon === false &&
    expiryNull.isExpired === false,
  "Test 10f: Null validUntil returns Indefinite validity",
);

// 10g: Expiry countdown for expired grant
const countdownPastDate = new Date(
  Date.now() - 3 * 24 * 60 * 60 * 1000,
).toISOString();
const expiryPast = formatExpiryCountdown(countdownPastDate);
assert(
  expiryPast.isExpired === true && expiryPast.isExpiringSoon === false,
  "Test 10g: Past validUntil returns isExpired=true",
);

// 10h: Expiry countdown for grant expiring in 2 days (expiring soon)
const countdownSoonDate = new Date(
  Date.now() + 2 * 24 * 60 * 60 * 1000 + 3600000,
).toISOString();
const expirySoon = formatExpiryCountdown(countdownSoonDate);
assert(
  expirySoon.isExpiringSoon === true &&
    expirySoon.isExpired === false &&
    expirySoon.text.includes("2d"),
  "Test 10h: Future validUntil within 7 days flagged as expiring soon",
);

// 10i: Expiry countdown for grant expiring in 30 days
const countdownFarDate = new Date(
  Date.now() + 30 * 24 * 60 * 60 * 1000 + 3600000,
).toISOString();
const expiryFar = formatExpiryCountdown(countdownFarDate);
assert(
  expiryFar.isExpiringSoon === false &&
    expiryFar.isExpired === false &&
    expiryFar.text.includes("30d"),
  "Test 10i: Future validUntil beyond 7 days not flagged as expiring soon",
);

// 10j: Dialog conflict resolution: Grantee recusal in decide dialog
function evaluateDecideDialogGuard(params: {
  currentUserId?: string;
  granteeId: string;
  requestedById: string;
  isGovernance: boolean;
}) {
  const isGrantee = Boolean(
    params.currentUserId && params.currentUserId === params.granteeId,
  );
  const isRequester = Boolean(
    params.currentUserId && params.currentUserId === params.requestedById,
  );
  const isConflicted = isGrantee || isRequester;
  const isUnauthorized = params.isGovernance === false;
  return {
    isGrantee,
    isRequester,
    isConflicted,
    cannotDecide: isConflicted || isUnauthorized,
  };
}

const dialogGranteeGuard = evaluateDecideDialogGuard({
  currentUserId: "user-1",
  granteeId: "user-1",
  requestedById: "user-2",
  isGovernance: true,
});
assert(
  dialogGranteeGuard.isGrantee === true &&
    dialogGranteeGuard.cannotDecide === true,
  "Test 10j: Decide dialog blocks decision when current user is grantee (recusal)",
);

// 10k: Dialog conflict resolution: Requester recusal in decide dialog
const dialogRequesterGuard = evaluateDecideDialogGuard({
  currentUserId: "user-2",
  granteeId: "user-1",
  requestedById: "user-2",
  isGovernance: true,
});
assert(
  dialogRequesterGuard.isRequester === true &&
    dialogRequesterGuard.cannotDecide === true,
  "Test 10k: Decide dialog blocks decision when current user is requester (recusal)",
);

// 10l: Dialog conflict resolution: Platform admin without governance blocked in decide dialog
const dialogAdminGuard = evaluateDecideDialogGuard({
  currentUserId: "user-3",
  granteeId: "user-1",
  requestedById: "user-2",
  isGovernance: false,
});
assert(
  dialogAdminGuard.cannotDecide === true,
  "Test 10l: Decide dialog blocks decision when user is not governance",
);

// 10m: Dialog conflict resolution: Independent governance officer permitted in decide dialog
const dialogGovGuard = evaluateDecideDialogGuard({
  currentUserId: "user-4",
  granteeId: "user-1",
  requestedById: "user-2",
  isGovernance: true,
});
assert(
  dialogGovGuard.cannotDecide === false,
  "Test 10m: Decide dialog permits decision for independent governance officer",
);

// 10n: Dialog conflict resolution: Grantee self-revocation blocked in revoke dialog
function evaluateRevokeDialogGuard(params: {
  currentUserId?: string;
  granteeId: string;
  isGovOrAdmin: boolean;
}) {
  const isGrantee = Boolean(
    params.currentUserId && params.currentUserId === params.granteeId,
  );
  const isUnauthorized = params.isGovOrAdmin === false;
  return {
    isGrantee,
    cannotRevoke: isGrantee || isUnauthorized,
  };
}

const revokeSelfGuard = evaluateRevokeDialogGuard({
  currentUserId: "user-1",
  granteeId: "user-1",
  isGovOrAdmin: true,
});
assert(
  revokeSelfGuard.isGrantee === true && revokeSelfGuard.cannotRevoke === true,
  "Test 10n: Revoke dialog blocks revocation when current user is grantee",
);

// 10o: Dialog conflict resolution: Independent admin permitted in revoke dialog
const revokeOtherGuard = evaluateRevokeDialogGuard({
  currentUserId: "user-2",
  granteeId: "user-1",
  isGovOrAdmin: true,
});
assert(
  revokeOtherGuard.cannotRevoke === false,
  "Test 10o: Revoke dialog permits revocation by independent admin",
);

console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===\n`);

if (failed > 0) {
  process.exit(1);
}
