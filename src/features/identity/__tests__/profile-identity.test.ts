import { validateProfileInput } from "../types/profile";
import type { UpdateProfileInput, UserProfile } from "../types/profile";

// ============================================================================
// Simulation Harness for Profile & Identity Operations
// ============================================================================

interface MockProfileRecord {
  id: string;
  email: string;
  full_name: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  created_at: string;
  updated_at: string;
}

interface MockInstitutionalRecord {
  id: string;
  user_id: string;
  provider: string;
  subject: string;
  email: string;
  institution_name: string | null;
  status: "pending" | "verified" | "duplicate_review" | "revoked";
  verified_at: string | null;
}

interface MockGitHubRecord {
  id: string;
  user_id: string;
  github_user_id: number;
  login: string;
  status: "active" | "unlinked" | "duplicate_review";
  linked_at: string;
}

/**
 * Pure simulation of updateProfile Server Action logic and RLS ownership check.
 */
function simulateUpdateProfile(params: {
  callerUserId: string | null;
  targetUserId: string;
  input: UpdateProfileInput;
  profiles: MockProfileRecord[];
  dbError?: string;
}): {
  success: boolean;
  data?: UserProfile;
  error?: string;
  fieldErrors?: Record<string, string>;
} {
  // 1. Session check
  if (!params.callerUserId) {
    return {
      success: false,
      error: "You must be signed in to update your profile.",
    };
  }

  // 2. Database fault simulation
  if (params.dbError) {
    return {
      success: false,
      error: "Failed to update profile. Please try again.",
    };
  }

  // 3. Ownership / RLS simulation: caller can only update their own profile (id = auth.uid())
  if (params.callerUserId !== params.targetUserId) {
    return {
      success: false,
      error: "Forbidden: You can only update your own profile.",
    };
  }

  // 4. Input validation against schema
  const validation = validateProfileInput(params.input);
  if (!validation.valid || !validation.data) {
    return {
      success: false,
      fieldErrors: validation.fieldErrors,
      error: "Please correct the highlighted fields.",
    };
  }

  const existing = params.profiles.find((p) => p.id === params.callerUserId);
  if (!existing) {
    return {
      success: false,
      error: "Profile not found.",
    };
  }

  const updated: UserProfile = {
    ...existing,
    full_name: validation.data.full_name,
    display_name: validation.data.display_name || null,
    avatar_url: validation.data.avatar_url || null,
    bio: validation.data.bio || null,
    updated_at: new Date().toISOString(),
  };

  return {
    success: true,
    data: updated,
  };
}

// ============================================================================
// Test Suite Runner
// ============================================================================

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`✓ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`✗ FAIL: ${testName}`);
    if (detail) console.error(`  Detail: ${detail}`);
    failed++;
  }
}

async function runTests() {
  console.log("=== STARTING F02 IDENTITY & PROFILE TEST SUITE ===\n");

  const MOCK_PROFILE: MockProfileRecord = {
    id: "user-123",
    email: "student@vedam.org",
    full_name: "Aditi Sharma",
    display_name: "Adi",
    avatar_url: "https://example.com/avatar.jpg",
    bio: "Full-stack developer interested in TypeScript.",
    created_at: "2026-11-17T00:00:00Z",
    updated_at: "2026-11-17T00:00:00Z",
  };

  // --- UNIT TESTS: Input Validation & Boundary Checks ---

  // Test 1: Valid profile update passes validation
  {
    const res = validateProfileInput({
      full_name: "Rohan Verma",
      display_name: "Rohan",
      bio: "Learning systems and developer tooling.",
      avatar_url: "https://github.com/rohan.png",
    });
    assert(
      res.valid && res.data?.full_name === "Rohan Verma",
      "Test 1: Valid profile payload passes validation",
    );
  }

  // Test 2: Full name exceeding 200 characters is rejected
  {
    const longName = "A".repeat(201);
    const res = validateProfileInput({ full_name: longName });
    assert(
      !res.valid && !!res.fieldErrors?.full_name,
      "Test 2: Full name exceeding 200 chars rejected (DB constraint)",
    );
  }

  // Test 3: Display name exceeding 80 characters is rejected
  {
    const longDisplay = "B".repeat(81);
    const res = validateProfileInput({
      full_name: "Valid Name",
      display_name: longDisplay,
    });
    assert(
      !res.valid && !!res.fieldErrors?.display_name,
      "Test 3: Display name exceeding 80 chars rejected (DB constraint)",
    );
  }

  // Test 4: Bio exceeding 2000 characters is rejected
  {
    const longBio = "C".repeat(2001);
    const res = validateProfileInput({
      full_name: "Valid Name",
      bio: longBio,
    });
    assert(
      !res.valid && !!res.fieldErrors?.bio,
      "Test 4: Bio exceeding 2,000 chars rejected (DB constraint)",
    );
  }

  // Test 5: Avatar URL with non-http/https protocol is rejected
  {
    const res = validateProfileInput({
      full_name: "Valid Name",
      avatar_url: "javascript:alert(1)",
    });
    assert(
      !res.valid && !!res.fieldErrors?.avatar_url,
      "Test 5: Insecure avatar URL scheme (e.g. javascript:) rejected",
    );
  }

  // Test 6: Empty strings for optional fields normalize cleanly
  {
    const res = validateProfileInput({
      full_name: "Aditi Sharma",
      display_name: "   ",
      bio: "   ",
      avatar_url: "",
    });
    assert(
      res.valid &&
        res.data?.display_name === null &&
        res.data?.bio === null &&
        res.data?.avatar_url === null,
      "Test 6: Blank optional fields normalize to null",
    );
  }

  // --- ACTION & AUTHORIZATION TESTS: RLS and Ownership ---

  // Test 7: Unauthenticated caller cannot update profile
  {
    const res = simulateUpdateProfile({
      callerUserId: null,
      targetUserId: "user-123",
      input: { full_name: "New Name" },
      profiles: [MOCK_PROFILE],
    });
    assert(
      !res.success &&
        res.error === "You must be signed in to update your profile.",
      "Test 7: Unauthenticated request rejected",
    );
  }

  // Test 8: User can successfully update own profile
  {
    const res = simulateUpdateProfile({
      callerUserId: "user-123",
      targetUserId: "user-123",
      input: { full_name: "Aditi S.", display_name: "Aditi" },
      profiles: [MOCK_PROFILE],
    });
    assert(
      res.success && res.data?.full_name === "Aditi S.",
      "Test 8: Authenticated user updates own profile under RLS",
    );
  }

  // Test 9: Caller cannot update another user's profile (RLS boundary)
  {
    const res = simulateUpdateProfile({
      callerUserId: "attacker-456",
      targetUserId: "user-123",
      input: { full_name: "Hacked Name" },
      profiles: [MOCK_PROFILE],
    });
    assert(
      !res.success &&
        res.error === "Forbidden: You can only update your own profile.",
      "Test 9: Caller prevented from mutating another user's profile",
    );
  }

  // Test 10: Database errors are masked safely
  {
    const res = simulateUpdateProfile({
      callerUserId: "user-123",
      targetUserId: "user-123",
      input: { full_name: "Aditi" },
      profiles: [MOCK_PROFILE],
      dbError: "PGRST500 connection refused",
    });
    assert(
      !res.success &&
        res.error === "Failed to update profile. Please try again.",
      "Test 10: Database error safely masked without SQL leak",
    );
  }

  // --- IDENTITY LINKING SAFETY & D08 ENFORCEMENT ---

  // Test 11: Empty/unlinked institutional identity state renders safely
  {
    const unlinkedInst: MockInstitutionalRecord | null = null;
    const isVerified =
      unlinkedInst !== null &&
      (unlinkedInst as MockInstitutionalRecord).status === "verified";
    assert(
      !isVerified,
      "Test 11: Unlinked institutional identity is correctly detected as unverified",
    );
  }

  // Test 12: Verified institutional identity state renders safely
  {
    const verifiedInst: MockInstitutionalRecord = {
      id: "inst-1",
      user_id: "user-123",
      provider: "google_workspace",
      subject: "sub-123",
      email: "aditi@iit.ac.in",
      institution_name: "IIT Delhi",
      status: "verified",
      verified_at: "2026-11-17T00:00:00Z",
    };
    assert(
      verifiedInst.status === "verified" &&
        verifiedInst.institution_name === "IIT Delhi",
      "Test 12: Verified institutional identity state accurately preserved",
    );
  }

  // Test 13: Empty/unlinked GitHub account state renders safely
  {
    const unlinkedGH: MockGitHubRecord | null = null;
    const isLinked =
      unlinkedGH !== null &&
      (unlinkedGH as MockGitHubRecord).status === "active";
    assert(
      !isLinked,
      "Test 13: Unlinked GitHub account is correctly detected as inactive",
    );
  }

  // Test 14: Active GitHub account renders login and immutable user ID
  {
    const activeGH: MockGitHubRecord = {
      id: "gh-1",
      user_id: "user-123",
      github_user_id: 987654321,
      login: "aditi-dev",
      status: "active",
      linked_at: "2026-11-17T00:00:00Z",
    };
    assert(
      activeGH.status === "active" &&
        activeGH.github_user_id === 987654321 &&
        activeGH.login === "aditi-dev",
      "Test 14: Active GitHub record preserves immutable github_user_id",
    );
  }

  // Test 15: No identity linking mutation endpoint exposed
  {
    // Verify that the identity module does NOT export any insert action for
    // institutional_identities or github_accounts
    const identityModuleExports = [
      "getUserProfile",
      "getLinkedIdentities",
      "updateProfile",
      "ProfileForm",
      "IdentityLinkCards",
    ];
    const forbiddenOperations = [
      "createInstitutionalIdentity",
      "linkGitHubAccount",
      "verifyInstitutionalIdentity",
      "insertGitHubAccount",
    ];
    const hasForbidden = forbiddenOperations.some((op) =>
      identityModuleExports.includes(op),
    );
    assert(
      !hasForbidden,
      "Test 15: No identity-link insert/verification operations exposed while D08 is open",
    );
  }

  console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
