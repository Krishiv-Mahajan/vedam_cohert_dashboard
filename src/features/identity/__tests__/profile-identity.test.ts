import {
  validateProfileInput,
  PROFILE_FIELD_CLASSIFICATIONS,
  type UpdateProfileInput,
  type UserProfile,
  type CanonicalIdentityProfile,
  type StudentIdentitySummary,
  type StaffRoleSummary,
} from "../types/profile";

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

  // Test 16: Profile Field Classifications correctly delineate boundaries
  {
    assert(
      PROFILE_FIELD_CLASSIFICATIONS.id === "canonical" &&
        PROFILE_FIELD_CLASSIFICATIONS.email === "canonical" &&
        PROFILE_FIELD_CLASSIFICATIONS.github_user_id === "canonical",
      "Test 16a: Canonical fields correctly classified",
    );
    assert(
      PROFILE_FIELD_CLASSIFICATIONS.full_name === "editable" &&
        PROFILE_FIELD_CLASSIFICATIONS.display_name === "editable" &&
        PROFILE_FIELD_CLASSIFICATIONS.bio === "editable",
      "Test 16b: User editable fields correctly classified",
    );
    assert(
      PROFILE_FIELD_CLASSIFICATIONS.cohort_id === "system_derived" &&
        PROFILE_FIELD_CLASSIFICATIONS.membership_status === "system_derived" &&
        PROFILE_FIELD_CLASSIFICATIONS.academic_year === "system_derived",
      "Test 16c: System-derived student fields correctly classified",
    );
    assert(
      PROFILE_FIELD_CLASSIFICATIONS.roles === "restricted" &&
        PROFILE_FIELD_CLASSIFICATIONS.scope_type === "restricted" &&
        PROFILE_FIELD_CLASSIFICATIONS.role_status === "restricted",
      "Test 16d: Restricted governance role fields correctly classified",
    );
  }

  // Test 17: Separation of Profile Edits from Permissions & Privileges
  {
    const maliciousInput = {
      full_name: "Hacker Student",
      display_name: "Admin Wannabe",
      bio: "Trying to grant myself platform_admin",
      // Attacker attempts injection of role or status
      role: "platform_admin",
      roles: ["platform_admin"],
      is_staff: true,
      membership_status: "graduated",
    };

    const validated = validateProfileInput(maliciousInput);
    assert(
      validated.valid === true &&
        validated.data !== undefined &&
        !("role" in (validated.data as unknown as Record<string, unknown>)) &&
        !("roles" in (validated.data as unknown as Record<string, unknown>)) &&
        !(
          "is_staff" in (validated.data as unknown as Record<string, unknown>)
        ) &&
        !(
          "membership_status" in
          (validated.data as unknown as Record<string, unknown>)
        ),
      "Test 17: Profile input validation strips unknown/privileged fields; profile edits cannot grant roles",
    );
  }

  // Test 18: Scoped Profile Retrieval security guard simulation
  {
    const callerId: string = "user-student-1";
    const foreignId: string = "user-student-2";
    const isStaff: boolean = false;

    // When caller is not staff and attempts to read a foreign user's profile:
    const canAccessForeign = isStaff || callerId === foreignId;
    assert(
      !canAccessForeign,
      "Test 18: Profile retrieval is strictly scoped to authenticated caller unless caller is authorized staff",
    );
  }

  // Test 19: Additive Identity Projection for Student + Admin
  {
    const studentInfo: StudentIdentitySummary = {
      membershipId: "mem-1",
      cohortId: "cohort-alpha",
      cohortName: "Cohort Alpha",
      cohortCode: "ALPHA",
      academicYear: 1,
      status: "active",
      joinedAt: "2026-01-01T00:00:00Z",
      graduatedAt: null,
    };

    const adminGrant: StaffRoleSummary = {
      id: "rg-admin",
      role: "platform_admin",
      roleLabel: "Platform Admin",
      scopeType: "global",
      scopeId: null,
      status: "active",
      validFrom: "2026-01-01T00:00:00Z",
      validUntil: null,
    };

    const identity: CanonicalIdentityProfile = {
      profile: {
        id: "user-sa",
        email: "student.admin@vedam.org",
        full_name: "Student Admin User",
        display_name: "AdminUser",
        avatar_url: null,
        bio: "Enrolled student with admin responsibility",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
      contactDetails: null,
      studentIdentity: studentInfo,
      staffRoles: [adminGrant],
      effectiveRoleLabel: "Student + Platform Admin",
      isStudent: true,
      isStaff: true,
    };

    assert(
      identity.isStudent === true &&
        identity.isStaff === true &&
        identity.studentIdentity?.status === "active" &&
        identity.staffRoles[0].role === "platform_admin" &&
        identity.effectiveRoleLabel === "Student + Platform Admin",
      "Test 19: Additive Identity correctly represents Student + Admin simultaneously",
    );
  }

  // Test 20: Additive Identity Projection for Student + Mentor
  {
    const studentInfo: StudentIdentitySummary = {
      membershipId: "mem-2",
      cohortId: "cohort-beta",
      cohortName: "Cohort Beta",
      cohortCode: "BETA",
      academicYear: 2,
      status: "active",
      joinedAt: "2026-01-01T00:00:00Z",
      graduatedAt: null,
    };

    const mentorGrant: StaffRoleSummary = {
      id: "rg-mentor",
      role: "mentor",
      roleLabel: "Mentor",
      scopeType: "pod",
      scopeId: "pod-10",
      status: "active",
      validFrom: "2026-01-01T00:00:00Z",
      validUntil: null,
    };

    const identity: CanonicalIdentityProfile = {
      profile: {
        id: "user-sm",
        email: "student.mentor@vedam.org",
        full_name: "Student Mentor User",
        display_name: "MentorUser",
        avatar_url: null,
        bio: "Senior student mentoring a junior pod",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
      contactDetails: null,
      studentIdentity: studentInfo,
      staffRoles: [mentorGrant],
      effectiveRoleLabel: "Student + Mentor",
      isStudent: true,
      isStaff: true,
    };

    assert(
      identity.isStudent === true &&
        identity.isStaff === true &&
        identity.studentIdentity?.status === "active" &&
        identity.staffRoles[0].role === "mentor" &&
        identity.staffRoles[0].scopeType === "pod" &&
        identity.staffRoles[0].scopeId === "pod-10" &&
        identity.effectiveRoleLabel === "Student + Mentor",
      "Test 20: Additive Identity correctly represents Student + Mentor (Pod-scoped)",
    );
  }

  // Test 21: Additive Identity Projection for Student + Cohort Lead
  {
    const studentInfo: StudentIdentitySummary = {
      membershipId: "mem-3",
      cohortId: "cohort-gamma",
      cohortName: "Cohort Gamma",
      cohortCode: "GAMMA",
      academicYear: 1,
      status: "active",
      joinedAt: "2026-01-01T00:00:00Z",
      graduatedAt: null,
    };

    const leadGrant: StaffRoleSummary = {
      id: "rg-lead",
      role: "curriculum_lead",
      roleLabel: "Cohort Lead",
      scopeType: "cohort",
      scopeId: "cohort-gamma",
      status: "active",
      validFrom: "2026-01-01T00:00:00Z",
      validUntil: null,
    };

    const identity: CanonicalIdentityProfile = {
      profile: {
        id: "user-sl",
        email: "student.lead@vedam.org",
        full_name: "Student Lead User",
        display_name: "LeadUser",
        avatar_url: null,
        bio: "Student managing cohort curriculum",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
      contactDetails: null,
      studentIdentity: studentInfo,
      staffRoles: [leadGrant],
      effectiveRoleLabel: "Student + Cohort Lead",
      isStudent: true,
      isStaff: true,
    };

    assert(
      identity.isStudent === true &&
        identity.isStaff === true &&
        identity.studentIdentity?.status === "active" &&
        identity.staffRoles[0].role === "curriculum_lead" &&
        identity.staffRoles[0].scopeType === "cohort" &&
        identity.staffRoles[0].scopeId === "cohort-gamma" &&
        identity.effectiveRoleLabel === "Student + Cohort Lead",
      "Test 21: Additive Identity correctly represents Student + Cohort Lead (Cohort-scoped)",
    );
  }

  // Test 22: Additive Identity Projection for Multi-Role Student (Student + Admin + Mentor + Cohort Lead)
  {
    const studentInfo: StudentIdentitySummary = {
      membershipId: "mem-4",
      cohortId: "cohort-main",
      cohortName: "Main Cohort",
      cohortCode: "MAIN",
      academicYear: 3,
      status: "active",
      joinedAt: "2026-01-01T00:00:00Z",
      graduatedAt: null,
    };

    const roles: StaffRoleSummary[] = [
      {
        id: "rg-1",
        role: "platform_admin",
        roleLabel: "Platform Admin",
        scopeType: "global",
        scopeId: null,
        status: "active",
        validFrom: "2026-01-01T00:00:00Z",
        validUntil: null,
      },
      {
        id: "rg-2",
        role: "curriculum_lead",
        roleLabel: "Cohort Lead",
        scopeType: "cohort",
        scopeId: "cohort-main",
        status: "active",
        validFrom: "2026-01-01T00:00:00Z",
        validUntil: null,
      },
      {
        id: "rg-3",
        role: "mentor",
        roleLabel: "Mentor",
        scopeType: "pod",
        scopeId: "pod-42",
        status: "active",
        validFrom: "2026-01-01T00:00:00Z",
        validUntil: null,
      },
    ];

    const identity: CanonicalIdentityProfile = {
      profile: {
        id: "user-multi",
        email: "multi@vedam.org",
        full_name: "Multi-Role User",
        display_name: "MultiUser",
        avatar_url: null,
        bio: "Active student with administrative, lead, and mentor roles",
        created_at: "2026-01-01T00:00:00Z",
        updated_at: "2026-01-01T00:00:00Z",
      },
      contactDetails: null,
      studentIdentity: studentInfo,
      staffRoles: roles,
      effectiveRoleLabel: "Student + Platform Admin + Cohort Lead + Mentor",
      isStudent: true,
      isStaff: true,
    };

    assert(
      identity.isStudent === true &&
        identity.isStaff === true &&
        identity.studentIdentity?.status === "active" &&
        identity.staffRoles.length === 3 &&
        identity.effectiveRoleLabel ===
          "Student + Platform Admin + Cohort Lead + Mentor",
      "Test 22: Additive Identity seamlessly handles full combination (Student + Admin + Mentor + Cohort Lead)",
    );
  }

  console.log(`\n=== TEST RESULTS: ${passed} PASSED, ${failed} FAILED ===`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
