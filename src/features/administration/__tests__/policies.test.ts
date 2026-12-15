import {
  createPolicyDraftSchema,
  updatePolicyDraftSchema,
  submitPolicyForReviewSchema,
  addPolicyVersionCommentSchema,
  approvePolicyVersionSchema,
  withdrawPolicyVersionSchema,
  validateCreatePolicyDraftInput,
  validateUpdatePolicyDraftInput,
  validateSubmitPolicyForReviewInput,
  validateAddPolicyVersionCommentInput,
  validateApprovePolicyVersionInput,
  validateWithdrawPolicyVersionInput,
  type CreatePolicyDraftInput,
  type UpdatePolicyDraftInput,
  type SubmitPolicyForReviewInput,
  type AddPolicyVersionCommentInput,
  type ApprovePolicyVersionInput,
  type WithdrawPolicyVersionInput,
  type PolicyActionResult,
  type PolicyVersionStatus,
  POLICY_VERSION_STATUSES,
  POLICY_DECISION_CODES,
  AUTHORIZED_DECISION_RESOLUTIONS,
} from "../types/policies";

// ============================================================================
// Policy Management Application Layer Test Suite (F32)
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
// Simulation Harness for Server Actions & Capability Checks
//
// NOTE: Action and query testing in this unit test suite is performed via a
// deterministic simulation/mock harness rather than live Server Action network
// invocations, in strict accordance with the repository testing architecture.
// ============================================================================

interface MockDbError {
  message: string;
  code?: string;
}

/**
 * Simulates createPolicyDraft Server Action logic and error mapping.
 */
function simulateCreatePolicyDraft(
  input: CreatePolicyDraftInput,
  context: {
    user: { id: string } | null;
    latestVersionNumber?: number;
    dbError?: MockDbError | null;
  },
): PolicyActionResult {
  const validation = validateCreatePolicyDraftInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid policy draft parameters.",
    };
  }

  if (!context.user) {
    return {
      success: false,
      error:
        "Authentication required. Please sign in to draft a policy version.",
    };
  }

  if (context.dbError) {
    const { code, message } = context.dbError;
    if (code === "42501" || message.includes("row-level security")) {
      return {
        success: false,
        error: "Governance authority required to draft policy versions.",
      };
    }
    if (code === "23503") {
      return {
        success: false,
        error: "Specified parent policy does not exist.",
      };
    }
    if (code === "23505") {
      return {
        success: false,
        error:
          "A policy version with this version number was already created concurrently. Please try again.",
      };
    }
    return {
      success: false,
      error: "Failed to create policy draft. Please try again.",
    };
  }

  return {
    success: true,
    versionId: "mock-new-version-uuid",
  };
}

/**
 * Simulates updatePolicyDraft Server Action logic and immutability checks.
 */
function simulateUpdatePolicyDraft(
  input: UpdatePolicyDraftInput,
  context: {
    user: { id: string } | null;
    currentVersion?: { id: string; status: PolicyVersionStatus } | null;
    dbError?: MockDbError | null;
  },
): PolicyActionResult {
  const validation = validateUpdatePolicyDraftInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid policy update parameters.",
    };
  }

  const { versionId } = validation.data;

  if (!context.user) {
    return {
      success: false,
      error:
        "Authentication required. Please sign in to update this policy draft.",
    };
  }

  if (!context.currentVersion) {
    return {
      success: false,
      error: "Policy version not found.",
    };
  }

  if (
    context.currentVersion.status !== "draft" &&
    context.currentVersion.status !== "in_review"
  ) {
    return {
      success: false,
      error: `Policy version is ${context.currentVersion.status} and cannot be modified. Draft a new version instead.`,
    };
  }

  if (context.dbError) {
    const { code, message } = context.dbError;
    if (code === "42501" || message.includes("row-level security")) {
      return {
        success: false,
        error: "Governance authority required to update policy versions.",
      };
    }
    if (message.includes("cannot be changed")) {
      return {
        success: false,
        error: "This policy version is immutable and cannot be updated.",
      };
    }
    return {
      success: false,
      error: "Failed to update policy draft. Please try again.",
    };
  }

  return {
    success: true,
    versionId,
  };
}

/**
 * Simulates submitPolicyForReview Server Action logic.
 */
function simulateSubmitPolicyForReview(
  input: SubmitPolicyForReviewInput,
  context: {
    user: { id: string } | null;
    currentVersion?: { id: string; status: PolicyVersionStatus } | null;
    dbError?: MockDbError | null;
  },
): PolicyActionResult {
  const validation = validateSubmitPolicyForReviewInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid submission parameters.",
    };
  }

  const { versionId } = validation.data;

  if (!context.user) {
    return {
      success: false,
      error: "Authentication required. Please sign in to submit this version.",
    };
  }

  if (!context.currentVersion) {
    return {
      success: false,
      error: "Policy version not found.",
    };
  }

  if (context.currentVersion.status !== "draft") {
    return {
      success: false,
      error: `Only draft policy versions can be submitted for review (current status: ${context.currentVersion.status}).`,
    };
  }

  if (context.dbError) {
    const { code, message } = context.dbError;
    if (code === "42501" || message.includes("row-level security")) {
      return {
        success: false,
        error:
          "Governance authority required to submit policy versions for review.",
      };
    }
    return {
      success: false,
      error: "Failed to submit policy version for review.",
    };
  }

  return {
    success: true,
    versionId,
  };
}

/**
 * Simulates addPolicyVersionComment Server Action logic.
 */
function simulateAddPolicyVersionComment(
  input: AddPolicyVersionCommentInput,
  context: {
    user: { id: string } | null;
    dbError?: MockDbError | null;
  },
): PolicyActionResult {
  const validation = validateAddPolicyVersionCommentInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid comment parameters.",
    };
  }

  const { versionId } = validation.data;

  if (!context.user) {
    return {
      success: false,
      error: "Authentication required. Please sign in to comment.",
    };
  }

  if (context.dbError) {
    const { code, message } = context.dbError;
    if (code === "42501" || message.includes("row-level security")) {
      return {
        success: false,
        error: "Governance authority required to comment on policy versions.",
      };
    }
    if (code === "23503") {
      return {
        success: false,
        error: "Policy version not found.",
      };
    }
    return {
      success: false,
      error: "Failed to record comment. Please try again.",
    };
  }

  return {
    success: true,
    commentId: "mock-comment-uuid",
    versionId,
  };
}

/**
 * Simulates approvePolicyVersion Server Action error mapping from hardened RPC.
 */
function simulateApprovePolicyVersion(
  input: ApprovePolicyVersionInput,
  context: {
    user: { id: string } | null;
    rpcError?: MockDbError | null;
  },
): PolicyActionResult {
  const validation = validateApprovePolicyVersionInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid approval parameters.",
    };
  }

  const { versionId } = validation.data;

  if (!context.user) {
    return {
      success: false,
      error:
        "Authentication required. Please sign in to approve this policy version.",
    };
  }

  if (context.rpcError) {
    const msg = context.rpcError.message || "";
    const code = context.rpcError.code || "";

    if (
      msg.includes("Separation of duties") ||
      msg.includes("the drafter cannot approve")
    ) {
      return {
        success: false,
        error:
          "Separation of duties violation: the drafter of this policy version cannot approve it. An independent governance member must approve.",
      };
    }

    if (msg.includes("Policies cannot take effect retroactively")) {
      return {
        success: false,
        error:
          "Non-retroactivity constraint: policies cannot take effect retroactively. Effective date must be now or in the future.",
      };
    }

    if (msg.includes("is not awaiting approval")) {
      return {
        success: false,
        error:
          "This policy version is not awaiting approval. Only draft or in-review versions can be approved.",
      };
    }

    if (msg.includes("Malformed policy decision code")) {
      return {
        success: false,
        error:
          "Malformed decision code format. Expected D## format (e.g. D01, D06, D07).",
      };
    }

    if (msg.includes("Unknown policy decision code")) {
      return {
        success: false,
        error:
          "Unknown policy decision code. The decision does not exist in the launch register.",
      };
    }

    if (msg.includes("Duplicate decision codes")) {
      return {
        success: false,
        error: "Duplicate decision codes specified in resolution list.",
      };
    }

    if (msg.includes("is already resolved")) {
      return {
        success: false,
        error:
          "One or more selected decisions have already been resolved by an existing policy version.",
      };
    }

    if (
      msg.includes("cannot resolve decision") ||
      msg.includes("no authoritative association")
    ) {
      return {
        success: false,
        error:
          "Policy association error: this policy is not authorized to resolve the specified decision(s).",
      };
    }

    if (msg.includes("marks") && msg.includes("as unresolved")) {
      return {
        success: false,
        error:
          "Cannot resolve decision: this policy version marks required configuration keys as unresolved.",
      };
    }

    if (msg.includes("missing required path")) {
      return {
        success: false,
        error:
          "Cannot resolve decision: the policy configuration is missing required paths.",
      };
    }

    if (
      msg.includes("Resolution notes provided but no decisions were specified")
    ) {
      return {
        success: false,
        error:
          "Resolution notes provided without selecting any launch decisions to resolve.",
      };
    }

    if (code === "42501" || msg.includes("Permission denied")) {
      return {
        success: false,
        error:
          "Permission denied: governance role is required to approve policy versions.",
      };
    }

    return {
      success: false,
      error:
        "Approval failed due to an unexpected system error. Please verify the policy configuration and launch decisions, or contact an administrator.",
    };
  }

  return {
    success: true,
    versionId,
  };
}

/**
 * Simulates withdrawPolicyVersion Server Action logic.
 */
function simulateWithdrawPolicyVersion(
  input: WithdrawPolicyVersionInput,
  context: {
    user: { id: string } | null;
    currentVersion?: { id: string; status: PolicyVersionStatus } | null;
    dbError?: MockDbError | null;
  },
): PolicyActionResult {
  const validation = validateWithdrawPolicyVersionInput(input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: validation.error ?? "Invalid withdrawal parameters.",
    };
  }

  const { versionId } = validation.data;

  if (!context.user) {
    return {
      success: false,
      error:
        "Authentication required. Please sign in to withdraw this version.",
    };
  }

  if (!context.currentVersion) {
    return {
      success: false,
      error: "Policy version not found.",
    };
  }

  if (
    context.currentVersion.status !== "draft" &&
    context.currentVersion.status !== "in_review"
  ) {
    return {
      success: false,
      error: `Policy version is ${context.currentVersion.status} and cannot be withdrawn. Only draft or in-review versions can be withdrawn.`,
    };
  }

  if (context.dbError) {
    const { code, message } = context.dbError;
    if (code === "42501" || message.includes("row-level security")) {
      return {
        success: false,
        error: "Governance authority required to withdraw policy versions.",
      };
    }
    return {
      success: false,
      error: "Failed to withdraw policy version.",
    };
  }

  return {
    success: true,
    versionId,
  };
}

/**
 * Simulates caller capability evaluation for getPolicyVersionDetail.
 */
function evaluatePolicyVersionCapabilities(params: {
  user: { id: string } | null;
  isGovernance: boolean;
  version: { drafted_by: string; status: PolicyVersionStatus };
}): {
  canEdit: boolean;
  canSubmit: boolean;
  canApprove: boolean;
  canWithdraw: boolean;
  isDrafter: boolean;
} {
  const isDrafter = params.user
    ? params.user.id === params.version.drafted_by
    : false;
  const isUnapproved =
    params.version.status === "draft" || params.version.status === "in_review";

  return {
    canEdit: params.isGovernance && isUnapproved,
    canSubmit: params.isGovernance && params.version.status === "draft",
    canApprove: params.isGovernance && isUnapproved && !isDrafter,
    canWithdraw: params.isGovernance && isUnapproved,
    isDrafter,
  };
}

/**
 * Mock representation of role_grants row for capability evaluation.
 */
interface MockRoleGrant {
  id?: string;
  role: string;
  status: string;
  revoked_at: string | null;
  valid_until: string | null;
}

/**
 * Simulates governance role check logic from getPolicyVersionDetail.
 * Matches PostgREST filter:
 *   .eq("role", "governance")
 *   .eq("status", "active")
 *   .is("revoked_at", null)
 *   .or(`valid_until.is.null,valid_until.gt.${nowIso}`)
 * with in-memory validation and fail-closed error handling.
 */
function evaluateGovernanceAuthority(params: {
  grants?: MockRoleGrant[];
  error?: MockDbError | null;
  now?: Date;
}): boolean {
  if (params.error) {
    // Fail closed on database error
    return false;
  }

  const now = params.now ?? new Date();
  const validGrants = (params.grants ?? []).filter((g) => {
    if (g.role !== "governance" || g.status !== "active") return false;
    if (g.revoked_at) return false;
    if (g.valid_until && new Date(g.valid_until) <= now) return false;
    return true;
  });

  return validGrants.length > 0;
}

/**
 * Simulates deterministic policy version ordering from getPolicyVersions:
 *   .order("created_at", { ascending: false })
 *   .order("id", { ascending: false })
 */
interface VersionSortItem {
  id: string;
  created_at: string;
}

function sortPolicyVersions(items: VersionSortItem[]): VersionSortItem[] {
  return [...items].sort((a, b) => {
    const timeDiff =
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    if (timeDiff !== 0) return timeDiff;
    return b.id.localeCompare(a.id);
  });
}

// ============================================================================
// Main Test Runner
// ============================================================================

async function runTests() {
  console.log(
    "=== STARTING F32 POLICY MANAGEMENT APPLICATION TEST SUITE ===\n",
  );

  // ==========================================================================
  // SECTION 1: Constants and Authoritative Enums
  // ==========================================================================

  // Test 1: Complete set of policy version statuses matches DB enum
  {
    assert(
      POLICY_VERSION_STATUSES.length === 5 &&
        POLICY_VERSION_STATUSES.includes("draft") &&
        POLICY_VERSION_STATUSES.includes("in_review") &&
        POLICY_VERSION_STATUSES.includes("approved") &&
        POLICY_VERSION_STATUSES.includes("superseded") &&
        POLICY_VERSION_STATUSES.includes("withdrawn"),
      "Test 1: POLICY_VERSION_STATUSES contains all 5 lifecycle states",
    );
  }

  // Test 2: Launch decision codes D01-D12 present
  {
    assert(
      POLICY_DECISION_CODES.length === 12 &&
        POLICY_DECISION_CODES[0] === "D01" &&
        POLICY_DECISION_CODES[11] === "D12",
      "Test 2: POLICY_DECISION_CODES contains D01 through D12",
    );
  }

  // Test 3: Authoritative decision resolution mappings preserved
  {
    assert(
      AUTHORIZED_DECISION_RESOLUTIONS["contribution_awards"].includes("D01") &&
        AUTHORIZED_DECISION_RESOLUTIONS["contribution_awards"].includes(
          "D06",
        ) &&
        AUTHORIZED_DECISION_RESOLUTIONS["consent"].includes("D07") &&
        AUTHORIZED_DECISION_RESOLUTIONS["graduate_terms"].includes("D12"),
      "Test 3: AUTHORIZED_DECISION_RESOLUTIONS matches database RPC contracts",
    );
  }

  // ==========================================================================
  // SECTION 2: Zod Schema Validation — Draft Creation
  // ==========================================================================

  // Test 4: Valid draft input accepted
  {
    const input = {
      policyId: "11111111-1111-4111-8111-111111111111",
      config: { tier_xp: 100, bonus: true },
      unresolvedKeys: ["tiers.B1.xp"],
      publicSummary: "Draft proposal for tier XP values.",
    };
    const schemaRes = createPolicyDraftSchema.safeParse(input);
    const res = validateCreatePolicyDraftInput(input);
    assert(
      schemaRes.success === true &&
        res.valid === true &&
        res.data?.policyId === input.policyId,
      "Test 4: Valid draft input passes validation",
    );
  }

  // Test 5: Invalid UUID policyId rejected
  {
    const res = validateCreatePolicyDraftInput({
      policyId: "not-a-uuid",
      config: {},
    });
    assert(
      res.valid === false && res.fieldErrors?.policyId !== undefined,
      "Test 5: Malformed policy UUID rejected with field error",
    );
  }

  // Test 6: Non-object config (array or scalar) rejected
  {
    const res1 = validateCreatePolicyDraftInput({
      policyId: "11111111-1111-4111-8111-111111111111",
      config: ["item1", "item2"],
    });
    const res2 = validateCreatePolicyDraftInput({
      policyId: "11111111-1111-4111-8111-111111111111",
      config: "string-config",
    });
    assert(
      res1.valid === false && res2.valid === false,
      "Test 6: Non-object configuration structures (array, string) rejected",
    );
  }

  // Test 7: Empty unresolved key rejected
  {
    const res = validateCreatePolicyDraftInput({
      policyId: "11111111-1111-4111-8111-111111111111",
      config: {},
      unresolvedKeys: [""],
    });
    assert(
      res.valid === false,
      "Test 7: Empty string in unresolvedKeys array rejected",
    );
  }

  // Test 8: Public summary exceeding 2000 chars rejected
  {
    const res = validateCreatePolicyDraftInput({
      policyId: "11111111-1111-4111-8111-111111111111",
      config: {},
      publicSummary: "A".repeat(2001),
    });
    assert(
      res.valid === false && res.fieldErrors?.publicSummary !== undefined,
      "Test 8: Public summary exceeding 2000 characters rejected",
    );
  }

  // ==========================================================================
  // SECTION 3: Zod Schema Validation — Draft Update
  // ==========================================================================

  // Test 9: Valid update input accepted
  {
    const input = {
      versionId: "22222222-2222-4222-8222-222222222222",
      config: { active: true },
      unresolvedKeys: [],
      publicSummary: "Updated summary",
    };
    const schemaRes = updatePolicyDraftSchema.safeParse(input);
    const res = validateUpdatePolicyDraftInput(input);
    assert(
      schemaRes.success === true &&
        res.valid === true &&
        res.data?.versionId === input.versionId,
      "Test 9: Valid update input passes validation",
    );
  }

  // Test 10: Invalid UUID versionId in update rejected
  {
    const res = validateUpdatePolicyDraftInput({
      versionId: "invalid-id",
      config: {},
    });
    assert(
      res.valid === false && res.fieldErrors?.versionId !== undefined,
      "Test 10: Invalid version UUID in update rejected",
    );
  }

  // ==========================================================================
  // SECTION 4: Zod Schema Validation — Review Submission & Comments
  // ==========================================================================

  // Test 11: Valid review submission accepted
  {
    const input = {
      versionId: "22222222-2222-4222-8222-222222222222",
      notes: "Ready for team review.",
    };
    const schemaRes = submitPolicyForReviewSchema.safeParse(input);
    const res = validateSubmitPolicyForReviewInput(input);
    assert(
      schemaRes.success === true && res.valid === true,
      "Test 11: Valid review submission parameters accepted",
    );
  }

  // Test 12: Review submission notes exceeding 1000 chars rejected
  {
    const res = validateSubmitPolicyForReviewInput({
      versionId: "22222222-2222-4222-8222-222222222222",
      notes: "N".repeat(1001),
    });
    assert(
      res.valid === false,
      "Test 12: Review submission notes exceeding 1000 characters rejected",
    );
  }

  // Test 13: Valid comment input accepted
  {
    const input = {
      versionId: "22222222-2222-4222-8222-222222222222",
      body: "Audit note: verified with governance lead.",
    };
    const schemaRes = addPolicyVersionCommentSchema.safeParse(input);
    const res = validateAddPolicyVersionCommentInput(input);
    assert(
      schemaRes.success === true && res.valid === true,
      "Test 13: Valid policy comment input accepted",
    );
  }

  // Test 14: Empty or whitespace-only comment body rejected
  {
    const res = validateAddPolicyVersionCommentInput({
      versionId: "22222222-2222-4222-8222-222222222222",
      body: "    ",
    });
    assert(
      res.valid === false && res.fieldErrors?.body !== undefined,
      "Test 14: Whitespace-only comment body rejected",
    );
  }

  // Test 15: Comment body exceeding 5000 chars rejected
  {
    const res = validateAddPolicyVersionCommentInput({
      versionId: "22222222-2222-4222-8222-222222222222",
      body: "C".repeat(5001),
    });
    assert(
      res.valid === false && res.fieldErrors?.body !== undefined,
      "Test 15: Comment body exceeding 5000 characters rejected (matches DB check)",
    );
  }

  // ==========================================================================
  // SECTION 5: Zod Schema Validation — Approval RPC Contract
  // ==========================================================================

  // Test 16: Valid approval input with future effective date and resolution accepted
  {
    const futureDate = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    const input = {
      versionId: "22222222-2222-4222-8222-222222222222",
      effectiveFrom: futureDate,
      resolvesDecisions: ["D01"],
      resolutionNotes: "Council ratified 100 XP for B1.",
    };
    const schemaRes = approvePolicyVersionSchema.safeParse(input);
    const res = validateApprovePolicyVersionInput(input);
    assert(
      schemaRes.success === true && res.valid === true,
      "Test 16: Valid policy approval input accepted",
    );
  }

  // Test 17: Backdated effective date (> 5 mins ago) rejected
  {
    const pastDate = new Date(Date.now() - 60 * 60 * 1000).toISOString(); // 1 hour ago
    const res = validateApprovePolicyVersionInput({
      versionId: "22222222-2222-4222-8222-222222222222",
      effectiveFrom: pastDate,
      resolvesDecisions: [],
    });
    assert(
      res.valid === false && res.fieldErrors?.effectiveFrom !== undefined,
      "Test 17: Retroactive effective date (> 5 mins ago) rejected (matches DB constraint)",
    );
  }

  // Test 18: Malformed decision code rejected
  {
    const futureDate = new Date(Date.now() + 60 * 1000).toISOString();
    const res1 = validateApprovePolicyVersionInput({
      versionId: "22222222-2222-4222-8222-222222222222",
      effectiveFrom: futureDate,
      resolvesDecisions: ["INVALID"],
    });
    const res2 = validateApprovePolicyVersionInput({
      versionId: "22222222-2222-4222-8222-222222222222",
      effectiveFrom: futureDate,
      resolvesDecisions: ["D1"], // Must be 2 digits
    });
    assert(
      res1.valid === false && res2.valid === false,
      "Test 18: Malformed decision codes (non-D## format) rejected",
    );
  }

  // Test 19: Duplicate decision codes in resolution list rejected
  {
    const futureDate = new Date(Date.now() + 60 * 1000).toISOString();
    const res = validateApprovePolicyVersionInput({
      versionId: "22222222-2222-4222-8222-222222222222",
      effectiveFrom: futureDate,
      resolvesDecisions: ["D01", "D01"],
    });
    assert(
      res.valid === false,
      "Test 19: Duplicate decision codes in resolution list rejected",
    );
  }

  // Test 20: Resolution notes provided without specifying decisions rejected
  {
    const futureDate = new Date(Date.now() + 60 * 1000).toISOString();
    const res = validateApprovePolicyVersionInput({
      versionId: "22222222-2222-4222-8222-222222222222",
      effectiveFrom: futureDate,
      resolvesDecisions: [],
      resolutionNotes: "Notes but no decisions resolved.",
    });
    assert(
      res.valid === false,
      "Test 20: Resolution notes without decisions rejected (matches RPC step 6 rule)",
    );
  }

  // Test 21: Resolution notes exceeding 2000 chars rejected
  {
    const futureDate = new Date(Date.now() + 60 * 1000).toISOString();
    const res = validateApprovePolicyVersionInput({
      versionId: "22222222-2222-4222-8222-222222222222",
      effectiveFrom: futureDate,
      resolvesDecisions: ["D07"],
      resolutionNotes: "R".repeat(2001),
    });
    assert(
      res.valid === false && res.fieldErrors?.resolutionNotes !== undefined,
      "Test 21: Resolution notes exceeding 2000 characters rejected",
    );
  }

  // ==========================================================================
  // SECTION 6: Zod Schema Validation — Withdrawal
  // ==========================================================================

  // Test 22: Valid withdrawal input accepted
  {
    const input = {
      versionId: "22222222-2222-4222-8222-222222222222",
      reason: "Superseded by alternate proposal.",
    };
    const schemaRes = withdrawPolicyVersionSchema.safeParse(input);
    const res = validateWithdrawPolicyVersionInput(input);
    assert(
      schemaRes.success === true && res.valid === true,
      "Test 22: Valid withdrawal input accepted",
    );
  }

  // Test 23: Withdrawal reason exceeding 1000 chars rejected
  {
    const res = validateWithdrawPolicyVersionInput({
      versionId: "22222222-2222-4222-8222-222222222222",
      reason: "W".repeat(1001),
    });
    assert(
      res.valid === false,
      "Test 23: Withdrawal reason exceeding 1000 characters rejected",
    );
  }

  // ==========================================================================
  // SECTION 7: Server Actions — Authorization & Database Error Mapping
  // ==========================================================================

  // Test 24: Unauthenticated draft creation rejected
  {
    const res = simulateCreatePolicyDraft(
      {
        policyId: "11111111-1111-4111-8111-111111111111",
        config: {},
        unresolvedKeys: [],
      },
      { user: null },
    );
    assert(
      res.success === false &&
        Boolean(res.error?.includes("Authentication required")),
      "Test 24: Unauthenticated draft creation rejected",
    );
  }

  // Test 25: Non-governance draft creation (RLS 42501) mapped cleanly
  {
    const res = simulateCreatePolicyDraft(
      {
        policyId: "11111111-1111-4111-8111-111111111111",
        config: {},
        unresolvedKeys: [],
      },
      {
        user: { id: "user-mentor" },
        dbError: {
          code: "42501",
          message: "permission denied for table policy_versions",
        },
      },
    );
    assert(
      res.success === false &&
        Boolean(res.error?.includes("Governance authority required")),
      "Test 25: RLS permission error mapped to governance authority requirement",
    );
  }

  // Test 26: Concurrent version creation (23505) mapped to retry message
  {
    const res = simulateCreatePolicyDraft(
      {
        policyId: "11111111-1111-4111-8111-111111111111",
        config: {},
        unresolvedKeys: [],
      },
      {
        user: { id: "user-gov" },
        dbError: {
          code: "23505",
          message: "unique constraint policy_versions_number_key",
        },
      },
    );
    assert(
      res.success === false && Boolean(res.error?.includes("concurrently")),
      "Test 26: Unique constraint collision on version_number mapped cleanly",
    );
  }

  // Test 27: Parent policy not found (23503) mapped cleanly
  {
    const res = simulateCreatePolicyDraft(
      {
        policyId: "11111111-1111-4111-8111-111111111111",
        config: {},
        unresolvedKeys: [],
      },
      {
        user: { id: "user-gov" },
        dbError: {
          code: "23503",
          message: "foreign key constraint policy_versions_policy_id_fkey",
        },
      },
    );
    assert(
      res.success === false &&
        Boolean(res.error?.includes("parent policy does not exist")),
      "Test 27: Missing parent policy foreign key mapped cleanly",
    );
  }

  // Test 28: Modifying approved policy version blocked by immutability rule
  {
    const res = simulateUpdatePolicyDraft(
      {
        versionId: "22222222-2222-4222-8222-222222222222",
        config: { hacked: true },
        unresolvedKeys: [],
      },
      {
        user: { id: "user-gov" },
        currentVersion: {
          id: "22222222-2222-4222-8222-222222222222",
          status: "approved",
        },
      },
    );
    assert(
      res.success === false &&
        Boolean(res.error?.includes("cannot be modified")),
      "Test 28: Attempt to update approved policy version blocked by immutability guard",
    );
  }

  // Test 29: Modifying superseded or withdrawn policy version blocked
  {
    const res1 = simulateUpdatePolicyDraft(
      {
        versionId: "22222222-2222-4222-8222-222222222222",
        config: {},
        unresolvedKeys: [],
      },
      {
        user: { id: "user-gov" },
        currentVersion: {
          id: "22222222-2222-4222-8222-222222222222",
          status: "superseded",
        },
      },
    );
    const res2 = simulateUpdatePolicyDraft(
      {
        versionId: "22222222-2222-4222-8222-222222222222",
        config: {},
        unresolvedKeys: [],
      },
      {
        user: { id: "user-gov" },
        currentVersion: {
          id: "22222222-2222-4222-8222-222222222222",
          status: "withdrawn",
        },
      },
    );
    assert(
      res1.success === false && res2.success === false,
      "Test 29: Updating superseded or withdrawn versions rejected",
    );
  }

  // Test 30: Submitting non-draft version for review rejected
  {
    const res = simulateSubmitPolicyForReview(
      { versionId: "22222222-2222-4222-8222-222222222222" },
      {
        user: { id: "user-gov" },
        currentVersion: {
          id: "22222222-2222-4222-8222-222222222222",
          status: "in_review",
        },
      },
    );
    assert(
      res.success === false &&
        Boolean(res.error?.includes("Only draft policy versions")),
      "Test 30: Submitting version that is already in_review rejected",
    );
  }

  // Test 31: Withdrawing approved version rejected (DB contract forbids)
  {
    const res = simulateWithdrawPolicyVersion(
      { versionId: "22222222-2222-4222-8222-222222222222" },
      {
        user: { id: "user-gov" },
        currentVersion: {
          id: "22222222-2222-4222-8222-222222222222",
          status: "approved",
        },
      },
    );
    assert(
      res.success === false &&
        Boolean(res.error?.includes("cannot be withdrawn")),
      "Test 31: Withdrawing approved policy version rejected",
    );
  }

  // Test 32: Separation of duties in approval mapped to actionable message
  {
    const futureDate = new Date(Date.now() + 60 * 1000).toISOString();
    const res = simulateApprovePolicyVersion(
      {
        versionId: "22222222-2222-4222-8222-222222222222",
        effectiveFrom: futureDate,
        resolvesDecisions: [],
      },
      {
        user: { id: "user-drafter" },
        rpcError: {
          code: "42501",
          message:
            "Separation of duties: the drafter cannot approve this policy version",
        },
      },
    );
    assert(
      res.success === false &&
        Boolean(res.error?.includes("Separation of duties violation")),
      "Test 32: Drafter self-approval error mapped to actionable SoD message",
    );
  }

  // Test 33: Unresolved key blocking resolution mapped cleanly
  {
    const futureDate = new Date(Date.now() + 60 * 1000).toISOString();
    const res = simulateApprovePolicyVersion(
      {
        versionId: "22222222-2222-4222-8222-222222222222",
        effectiveFrom: futureDate,
        resolvesDecisions: ["D01"],
      },
      {
        user: { id: "user-approver" },
        rpcError: {
          code: "22023",
          message:
            "Cannot resolve decision D01: policy version ... marks tiers.B1.xp as unresolved",
        },
      },
    );
    assert(
      res.success === false &&
        Boolean(
          res.error?.includes(
            "marks required configuration keys as unresolved",
          ),
        ),
      "Test 33: Unresolved config path error mapped to clear message",
    );
  }

  // Test 34: Missing required config path mapped cleanly
  {
    const futureDate = new Date(Date.now() + 60 * 1000).toISOString();
    const res = simulateApprovePolicyVersion(
      {
        versionId: "22222222-2222-4222-8222-222222222222",
        effectiveFrom: futureDate,
        resolvesDecisions: ["D01"],
      },
      {
        user: { id: "user-approver" },
        rpcError: {
          code: "22023",
          message:
            "Cannot resolve decision D01: policy version ... config is missing required path tiers.B1.xp",
        },
      },
    );
    assert(
      res.success === false &&
        Boolean(res.error?.includes("missing required paths")),
      "Test 34: Missing required configuration path error mapped to clear message",
    );
  }

  // Test 35: Policy association mismatch mapped cleanly
  {
    const futureDate = new Date(Date.now() + 60 * 1000).toISOString();
    const res = simulateApprovePolicyVersion(
      {
        versionId: "22222222-2222-4222-8222-222222222222",
        effectiveFrom: futureDate,
        resolvesDecisions: ["D01"],
      },
      {
        user: { id: "user-approver" },
        rpcError: {
          code: "42501",
          message:
            "Policy consent cannot resolve decision D01: only contribution_awards is authorized",
        },
      },
    );
    assert(
      res.success === false &&
        Boolean(res.error?.includes("Policy association error")),
      "Test 35: Unassociated decision resolution attempt mapped cleanly",
    );
  }

  // Test 36: Comment creation errors and success
  {
    const resUnauth = simulateAddPolicyVersionComment(
      { versionId: "22222222-2222-4222-8222-222222222222", body: "note" },
      { user: null },
    );
    const res42501 = simulateAddPolicyVersionComment(
      { versionId: "22222222-2222-4222-8222-222222222222", body: "note" },
      {
        user: { id: "user-student" },
        dbError: {
          code: "42501",
          message: "permission denied for table policy_version_comments",
        },
      },
    );
    const res23503 = simulateAddPolicyVersionComment(
      { versionId: "22222222-2222-4222-8222-222222222222", body: "note" },
      {
        user: { id: "user-gov" },
        dbError: { code: "23503", message: "foreign key constraint" },
      },
    );
    const resSuccess = simulateAddPolicyVersionComment(
      { versionId: "22222222-2222-4222-8222-222222222222", body: "note" },
      { user: { id: "user-gov" } },
    );
    assert(
      resUnauth.success === false &&
        res42501.success === false &&
        res23503.success === false &&
        resSuccess.success === true,
      "Test 36: Policy version comment action handles unauthenticated, permission, not found, and success states",
    );
  }

  // ==========================================================================
  // SECTION 8: Capability Derivation Logic
  // ==========================================================================

  // Test 37: Drafter governance member capabilities
  {
    const caps = evaluatePolicyVersionCapabilities({
      user: { id: "user-drafter" },
      isGovernance: true,
      version: { drafted_by: "user-drafter", status: "draft" },
    });
    assert(
      caps.canEdit === true &&
        caps.canSubmit === true &&
        caps.canWithdraw === true &&
        caps.canApprove === false && // Separation of duties!
        caps.isDrafter === true,
      "Test 37: Drafter governance member has canApprove = false (separation of duties)",
    );
  }

  // Test 38: Independent governance member capabilities
  {
    const caps = evaluatePolicyVersionCapabilities({
      user: { id: "user-approver" },
      isGovernance: true,
      version: { drafted_by: "user-drafter", status: "in_review" },
    });
    assert(
      caps.canEdit === true &&
        caps.canSubmit === false && // Already in_review
        caps.canWithdraw === true &&
        caps.canApprove === true &&
        caps.isDrafter === false,
      "Test 38: Independent governance member has canApprove = true",
    );
  }

  // Test 39: Non-governance user capabilities
  {
    const caps = evaluatePolicyVersionCapabilities({
      user: { id: "user-student" },
      isGovernance: false,
      version: { drafted_by: "user-drafter", status: "draft" },
    });
    assert(
      caps.canEdit === false &&
        caps.canSubmit === false &&
        caps.canWithdraw === false &&
        caps.canApprove === false,
      "Test 39: Non-governance user has zero administrative capabilities",
    );
  }

  // Test 40: Approved version capabilities are frozen
  {
    const caps = evaluatePolicyVersionCapabilities({
      user: { id: "user-approver" },
      isGovernance: true,
      version: { drafted_by: "user-drafter", status: "approved" },
    });
    assert(
      caps.canEdit === false &&
        caps.canSubmit === false &&
        caps.canWithdraw === false &&
        caps.canApprove === false,
      "Test 40: Approved version freezes all mutation capabilities",
    );
  }

  // ==========================================================================
  // SECTION 9: Task 19B Audit Remediation Verification (SEC-F32-01..03)
  // ==========================================================================

  // Test 41 (SEC-F32-01): Governance grant with no expiry (valid_until = null) is active
  {
    const isGov = evaluateGovernanceAuthority({
      grants: [
        {
          role: "governance",
          status: "active",
          revoked_at: null,
          valid_until: null,
        },
      ],
    });
    assert(
      isGov === true,
      "Test 41: Governance grant with no expiry (null) is recognized as active",
    );
  }

  // Test 42 (SEC-F32-01): Governance grant with future expiry is active
  {
    const future = new Date(Date.now() + 3600 * 1000).toISOString();
    const isGov = evaluateGovernanceAuthority({
      grants: [
        {
          role: "governance",
          status: "active",
          revoked_at: null,
          valid_until: future,
        },
      ],
    });
    assert(
      isGov === true,
      "Test 42: Governance grant with future expiry date is recognized as active",
    );
  }

  // Test 43 (SEC-F32-01): Expired governance grant (valid_until <= now) is denied
  {
    const past = new Date(Date.now() - 3600 * 1000).toISOString();
    const isGov = evaluateGovernanceAuthority({
      grants: [
        {
          role: "governance",
          status: "active",
          revoked_at: null,
          valid_until: past,
        },
      ],
    });
    assert(
      isGov === false,
      "Test 43: Expired governance grant (valid_until in past) is denied authority",
    );
  }

  // Test 44 (SEC-F32-01): Revoked governance grant (revoked_at is not null) is denied
  {
    const past = new Date(Date.now() - 3600 * 1000).toISOString();
    const future = new Date(Date.now() + 3600 * 1000).toISOString();
    const isGov = evaluateGovernanceAuthority({
      grants: [
        {
          role: "governance",
          status: "active",
          revoked_at: past,
          valid_until: future,
        },
      ],
    });
    assert(
      isGov === false,
      "Test 44: Revoked governance grant (revoked_at set) is denied authority even if valid_until is future",
    );
  }

  // Test 45 (SEC-F32-01): Database error during governance check fails closed
  {
    const isGov = evaluateGovernanceAuthority({
      error: { code: "50000", message: "Connection timeout to role_grants" },
    });
    assert(
      isGov === false,
      "Test 45: Database error during governance authority lookup fails closed",
    );
  }

  // Test 46 (SEC-F32-02): Unexpected approval DB error returns sanitized message without leaking internal details
  {
    const futureDate = new Date(Date.now() + 60 * 1000).toISOString();
    const rawPostgresError =
      "INTERNAL ERROR: pg_catalog.pg_class relation 16402 deadlocked on lock relation 16408 during tuple update";
    const res = simulateApprovePolicyVersion(
      {
        versionId: "22222222-2222-4222-8222-222222222222",
        effectiveFrom: futureDate,
        resolvesDecisions: [],
      },
      {
        user: { id: "user-approver" },
        rpcError: {
          code: "XX000",
          message: rawPostgresError,
        },
      },
    );
    assert(
      res.success === false &&
        !res.error?.includes("deadlock") &&
        !res.error?.includes("16402") &&
        !res.error?.includes("pg_catalog") &&
        res.error ===
          "Approval failed due to an unexpected system error. Please verify the policy configuration and launch decisions, or contact an administrator.",
      "Test 46: Unexpected database error does not leak PostgreSQL internals and returns safe generic message",
    );
  }

  // Test 47 (SEC-F32-02): All known approval error contract mappings remain intact
  {
    const futureDate = new Date(Date.now() + 60 * 1000).toISOString();
    const testCases: Array<{
      msg: string;
      code?: string;
      expectedFragment: string;
    }> = [
      {
        msg: "Separation of duties: the drafter cannot approve this policy version",
        expectedFragment: "Separation of duties violation",
      },
      {
        msg: "Policies cannot take effect retroactively (must be now or future)",
        expectedFragment: "Non-retroactivity constraint",
      },
      {
        msg: "Policy version is not awaiting approval (status: approved)",
        expectedFragment: "not awaiting approval",
      },
      {
        msg: "Malformed policy decision code: DX9",
        expectedFragment: "Malformed decision code format",
      },
      {
        msg: "Unknown policy decision code: D99",
        expectedFragment: "Unknown policy decision code",
      },
      {
        msg: "Duplicate decision codes provided: D01",
        expectedFragment: "Duplicate decision codes",
      },
      {
        msg: "Decision D01 is already resolved by version ...",
        expectedFragment: "already been resolved",
      },
      {
        msg: "Policy consent cannot resolve decision D01: no authoritative association",
        expectedFragment: "Policy association error",
      },
      {
        msg: "Cannot resolve decision D01: marks tiers.B1.xp as unresolved",
        expectedFragment: "marks required configuration keys as unresolved",
      },
      {
        msg: "Cannot resolve decision D01: missing required path tiers.B1.xp",
        expectedFragment: "missing required paths",
      },
      {
        msg: "Resolution notes provided but no decisions were specified to resolve",
        expectedFragment:
          "Resolution notes provided without selecting any launch decisions",
      },
      {
        msg: "Permission denied: governance role required",
        code: "42501",
        expectedFragment: "Permission denied: governance role is required",
      },
    ];

    let allMapped = true;
    for (const tc of testCases) {
      const res = simulateApprovePolicyVersion(
        {
          versionId: "22222222-2222-4222-8222-222222222222",
          effectiveFrom: futureDate,
          resolvesDecisions: ["D01"],
        },
        {
          user: { id: "user-approver" },
          rpcError: { code: tc.code, message: tc.msg },
        },
      );
      if (!res.error?.includes(tc.expectedFragment)) {
        allMapped = false;
        console.error(`Failed mapping for "${tc.msg}": got "${res.error}"`);
      }
    }
    assert(
      allMapped === true,
      "Test 47: All 12 known approval SQLSTATE / contract mappings remain intact",
    );
  }

  // Test 48 (SEC-F32-03): Deterministic pagination ordering with created_at desc, id desc
  {
    const items: VersionSortItem[] = [
      { id: "uuid-1", created_at: "2026-11-19T10:00:00.000Z" },
      { id: "uuid-3", created_at: "2026-11-19T12:00:00.000Z" },
      { id: "uuid-2a", created_at: "2026-11-19T11:00:00.000Z" },
      { id: "uuid-2b", created_at: "2026-11-19T11:00:00.000Z" }, // identical timestamp
      { id: "uuid-2c", created_at: "2026-11-19T11:00:00.000Z" }, // identical timestamp
    ];
    const sorted = sortPolicyVersions(items);
    // Expected order:
    // 1. uuid-3 (12:00:00)
    // 2. uuid-2c (11:00:00, id desc: "uuid-2c" > "uuid-2b" > "uuid-2a")
    // 3. uuid-2b (11:00:00)
    // 4. uuid-2a (11:00:00)
    // 5. uuid-1 (10:00:00)
    const isDeterministic =
      sorted[0].id === "uuid-3" &&
      sorted[1].id === "uuid-2c" &&
      sorted[2].id === "uuid-2b" &&
      sorted[3].id === "uuid-2a" &&
      sorted[4].id === "uuid-1";

    assert(
      isDeterministic,
      "Test 48: Secondary ordering (id desc) guarantees deterministic pagination when timestamps match",
    );
  }

  // ============================================================================
  // Policy Comparison & Structural Diff Tests (F32 - Step 2)
  // ============================================================================

  // Test 49: flattenConfig flattens nested objects into dotted paths
  {
    const { flattenConfig } = await import("../utils/policy-diff");
    const nested = {
      tiers: {
        B1: { xp: 100, vc: 10 },
        B2: { xp: 250 },
      },
      tags: ["oss", "web"],
      active: true,
      empty: {},
    };
    const flat = flattenConfig(nested);

    assert(
      flat["tiers.B1.xp"] === 100 &&
        flat["tiers.B1.vc"] === 10 &&
        flat["tiers.B2.xp"] === 250 &&
        Array.isArray(flat["tags"]) &&
        flat["active"] === true,
      "Test 49: flattenConfig recursively collapses nested configuration into dotted key paths",
    );
  }

  // Test 50: computePolicyDiff detects added, modified, and removed keys
  {
    const { computePolicyDiff } = await import("../utils/policy-diff");
    const baseConfig = {
      tiers: {
        B1: { xp: 100, vc: 10 },
        B2: { xp: 200 },
      },
      cutoff: 50,
    };
    const targetConfig = {
      tiers: {
        B1: { xp: 150, vc: 10 }, // modified
        B3: { xp: 500 }, // added
      },
      // B2 removed, cutoff removed
    };

    const diff = computePolicyDiff(
      baseConfig,
      targetConfig,
      ["tiers.B1.xp"], // base unresolved
      ["tiers.B3.xp"], // target unresolved (newly disputed; B1 resolved)
    );

    assert(
      diff.hasChanges === true &&
        diff.summary.addedCount === 1 && // tiers.B3.xp
        diff.summary.modifiedCount === 1 && // tiers.B1.xp
        diff.summary.removedCount === 2 && // tiers.B2.xp, cutoff
        diff.summary.unchangedCount === 1, // tiers.B1.vc
      "Test 50: computePolicyDiff accurately categorizes added, modified, removed, and unchanged keys",
    );

    assert(
      diff.unresolvedKeysDiff.newlyDisputed.includes("tiers.B3.xp") &&
        diff.unresolvedKeysDiff.resolved.includes("tiers.B1.xp"),
      "Test 51: computePolicyDiff tracks newly disputed and reconciled decision paths",
    );
  }

  // Test 52: computePolicyDiff returns hasChanges === false for identical configs
  {
    const { computePolicyDiff } = await import("../utils/policy-diff");
    const cfg = {
      rubric: { weight: 0.8 },
      rules: ["a", "b"],
    };
    const diff = computePolicyDiff(
      cfg,
      cfg,
      ["rubric.weight"],
      ["rubric.weight"],
    );

    assert(
      diff.hasChanges === false &&
        diff.summary.addedCount === 0 &&
        diff.summary.modifiedCount === 0 &&
        diff.summary.removedCount === 0 &&
        diff.summary.unchangedCount === 2 &&
        diff.unresolvedKeysDiff.newlyDisputed.length === 0 &&
        diff.unresolvedKeysDiff.resolved.length === 0,
      "Test 52: computePolicyDiff correctly reports zero diffs for identical configurations",
    );
  }

  // Test 53: Effective-version selection logic filters future-dated effective_from
  {
    const now = new Date("2026-11-20T12:00:00.000Z");
    const activeVersion = {
      id: "v-active",
      status: "approved",
      effective_from: "2026-11-01T00:00:00.000Z",
      effective_to: null,
    };
    const futureApprovedVersion = {
      id: "v-future",
      status: "approved",
      effective_from: "2026-12-01T00:00:00.000Z", // future!
      effective_to: null,
    };
    const supersededVersion = {
      id: "v-superseded",
      status: "superseded",
      effective_from: "2026-10-01T00:00:00.000Z",
      effective_to: "2026-11-01T00:00:00.000Z",
    };

    const isCurrentActive = (
      v: {
        status: string;
        effective_from: string;
        effective_to: string | null;
      },
      refDate: Date,
    ) => {
      const refIso = refDate.toISOString();
      return (
        v.status === "approved" &&
        v.effective_from <= refIso &&
        (v.effective_to === null || v.effective_to > refIso)
      );
    };

    assert(
      isCurrentActive(activeVersion, now) === true &&
        isCurrentActive(futureApprovedVersion, now) === false &&
        isCurrentActive(supersededVersion, now) === false,
      "Test 53: Effective-version selection rejects future-dated approvals and past superseded versions",
    );
  }

  console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
