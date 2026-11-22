import { createClient } from "@/lib/supabase/server";
import type {
  UserProfile,
  CanonicalIdentityProfile,
  ProfileContactDetails,
  StudentIdentitySummary,
  StaffRoleSummary,
} from "../types/profile";
import { getUserAuthorization } from "./get-user-authorization";

function formatRoleDisplay(role: string): string {
  const map: Record<string, string> = {
    platform_admin: "Platform Admin",
    governance: "Governance",
    finance_lead: "Finance Lead",
    curriculum_lead: "Cohort Lead",
    track_lead: "Track Lead",
    technical_lead: "Technical Lead",
    verification_lead: "Verification Lead",
    appeals_panel: "Appeals Panel",
    rewards_custodian: "Rewards Custodian",
    event_operations: "Event Ops",
    community_publisher: "Community Publisher",
    scorer: "Scorer",
    mentor: "Mentor",
    integration_worker: "Integration Worker",
  };
  return (
    map[role] ||
    role
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join(" ")
  );
}

/**
 * Retrieves the current user's profile from public.profiles under Row Level Security.
 * Scoped to authenticated user unless explicitly authorized.
 * Returns null if user is unauthenticated or profile does not exist.
 */
export async function getUserProfile(
  userId?: string,
): Promise<{ profile: UserProfile | null; error?: string }> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return { profile: null, error: "Unauthenticated" };
    }

    const targetUserId = userId || user.id;

    // Security Scoping Guard: If querying a foreign userId, caller must be authorized staff
    if (userId && userId !== user.id) {
      const auth = await getUserAuthorization(supabase, user.id);
      if (!auth.isStaff) {
        return {
          profile: null,
          error:
            "Permission denied: Profile access is scoped to the authenticated user.",
        };
      }
    }

    const email = targetUserId === user.id ? user.email || "" : "";

    const { data: profileRow, error: profileError } = await supabase
      .from("profiles")
      .select(
        "id, full_name, display_name, avatar_url, bio, created_at, updated_at",
      )
      .eq("id", targetUserId)
      .single();

    if (profileError) {
      // If row not found, return empty profile shape with user email
      if (profileError.code === "PGRST116") {
        return {
          profile: {
            id: targetUserId,
            email,
            full_name: "",
            display_name: null,
            avatar_url: null,
            bio: null,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          },
        };
      }
      console.error("[GET_USER_PROFILE_ERROR]", profileError.message);
      return { profile: null, error: "Failed to load user profile." };
    }

    return {
      profile: {
        id: profileRow.id,
        email,
        full_name: profileRow.full_name,
        display_name: profileRow.display_name,
        avatar_url: profileRow.avatar_url,
        bio: profileRow.bio,
        created_at: profileRow.created_at,
        updated_at: profileRow.updated_at,
      },
    };
  } catch (err) {
    console.error("[GET_USER_PROFILE_UNEXPECTED]", err);
    return { profile: null, error: "An unexpected error occurred." };
  }
}

/**
 * Retrieves the composite Canonical Identity Profile of a person under the approved invariant:
 * "One identity. One student profile. Multiple additive roles."
 *
 * Scoped to the authenticated user unless called by an authorized staff workflow.
 */
export async function getCanonicalIdentityProfile(
  userId?: string,
): Promise<{ data: CanonicalIdentityProfile | null; error?: string }> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return { data: null, error: "Unauthenticated" };
    }

    const targetUserId = userId || user.id;

    // Security Scoping Guard
    if (userId && userId !== user.id) {
      const auth = await getUserAuthorization(supabase, user.id);
      if (!auth.isStaff) {
        return {
          data: null,
          error:
            "Permission denied: Identity profile access is scoped to the authenticated user.",
        };
      }
    }

    // 1. Fetch user profile
    const { profile, error: profileErr } = await getUserProfile(targetUserId);
    if (profileErr || !profile) {
      return { data: null, error: profileErr || "Failed to load profile." };
    }

    // 2. Fetch contact details under RLS
    const { data: contactRow } = await supabase
      .from("profile_contact_details")
      .select(
        "user_id, phone, personal_email, share_with_pod, created_at, updated_at",
      )
      .eq("user_id", targetUserId)
      .maybeSingle();

    const contactDetails: ProfileContactDetails | null = contactRow
      ? {
          user_id: contactRow.user_id,
          phone: contactRow.phone,
          personal_email: contactRow.personal_email,
          share_with_pod: contactRow.share_with_pod,
          created_at: contactRow.created_at,
          updated_at: contactRow.updated_at,
        }
      : null;

    // 3. Fetch student cohort membership (baseline student identity)
    const { data: memberRows } = await supabase
      .from("cohort_memberships")
      .select(
        "id, cohort_id, academic_year, status, joined_at, graduated_at, cohorts ( name, code )",
      )
      .eq("user_id", targetUserId)
      .in("status", ["active", "paused", "graduated"])
      .order("created_at", { ascending: false })
      .limit(1);

    let studentIdentity: StudentIdentitySummary | null = null;
    const memberRow = memberRows?.[0];

    if (memberRow) {
      const cohortData = memberRow.cohorts as unknown as {
        name?: string;
        code?: string;
      } | null;
      studentIdentity = {
        membershipId: memberRow.id,
        cohortId: memberRow.cohort_id,
        cohortName: cohortData?.name || "Enrolled Cohort",
        cohortCode: cohortData?.code || "COHORT",
        academicYear: memberRow.academic_year,
        status: memberRow.status,
        joinedAt: memberRow.joined_at,
        graduatedAt: memberRow.graduated_at,
      };
    }

    // 4. Fetch active role grants (additive staff capabilities)
    const now = new Date().toISOString();
    const { data: roleRows } = await supabase
      .from("role_grants")
      .select(
        "id, role, scope_type, scope_id, is_senior, status, valid_from, valid_until",
      )
      .eq("user_id", targetUserId)
      .eq("status", "active")
      .lte("valid_from", now);

    const staffRoles: StaffRoleSummary[] = (roleRows || []).map((r) => ({
      id: r.id,
      role: r.role,
      roleLabel: formatRoleDisplay(r.role),
      scopeType: r.scope_type,
      scopeId: r.scope_id,
      status: r.status,
      isSenior: r.is_senior,
      validFrom: r.valid_from,
      validUntil: r.valid_until,
    }));

    // 5. Compute additive effective role label
    const isStudent = Boolean(studentIdentity);
    const isStaff = staffRoles.length > 0;

    let effectiveRoleLabel = "Student";
    if (isStudent && isStaff) {
      const parts = staffRoles.map((r) => r.roleLabel);
      const uniqueParts = Array.from(new Set(parts));
      const base =
        studentIdentity?.status === "graduated" ? "Graduate" : "Student";
      effectiveRoleLabel = `${base} + ${uniqueParts.join(" + ")}`;
    } else if (isStudent) {
      effectiveRoleLabel =
        studentIdentity?.status === "graduated"
          ? "Graduate · Alumni"
          : "Student";
    } else if (isStaff) {
      const parts = staffRoles.map((r) => r.roleLabel);
      const uniqueParts = Array.from(new Set(parts));
      effectiveRoleLabel = `Staff · ${uniqueParts.join(" + ")}`;
    } else {
      effectiveRoleLabel = "Participant";
    }

    return {
      data: {
        profile,
        contactDetails,
        studentIdentity,
        staffRoles,
        effectiveRoleLabel,
        isStudent,
        isStaff,
      },
    };
  } catch (err) {
    console.error("[GET_CANONICAL_IDENTITY_PROFILE_UNEXPECTED]", err);
    return {
      data: null,
      error: "An unexpected error occurred loading identity profile.",
    };
  }
}
