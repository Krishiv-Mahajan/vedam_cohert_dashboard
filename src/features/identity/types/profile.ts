import type { Database } from "@/types/database";

export type IdentityLinkStatus =
  Database["public"]["Enums"]["identity_link_status"];
export type GitHubAccountStatus =
  Database["public"]["Enums"]["github_account_status"];
export type MembershipStatus = Database["public"]["Enums"]["membership_status"];
export type AppRole = Database["public"]["Enums"]["app_role"];
export type GrantScopeType = Database["public"]["Enums"]["grant_scope_type"];

/**
 * Categorization of profile and identity attributes for security boundaries:
 * - canonical: Unique identity anchors issued by authentication providers (immutable)
 * - editable: User-managed presentation attributes (self-service updates)
 * - system_derived: Student cohort enrolment and academic progress (managed by admissions/curriculum)
 * - restricted: Privileged governance and staff authority (managed exclusively by role grants/approvals)
 */
export type ProfileFieldCategory =
  "canonical" | "editable" | "system_derived" | "restricted";

export const PROFILE_FIELD_CLASSIFICATIONS: Record<
  string,
  ProfileFieldCategory
> = {
  // Canonical Identity Anchors
  id: "canonical",
  email: "canonical",
  github_user_id: "canonical",
  institutional_subject: "canonical",

  // User-Editable Profile Information
  full_name: "editable",
  display_name: "editable",
  avatar_url: "editable",
  bio: "editable",
  phone: "editable",
  personal_email: "editable",
  share_with_pod: "editable",

  // System-Derived Student Enrolment
  cohort_id: "system_derived",
  academic_year: "system_derived",
  membership_status: "system_derived",
  joined_at: "system_derived",
  graduated_at: "system_derived",

  // Restricted Operational & Governance Role Grants
  roles: "restricted",
  scope_type: "restricted",
  scope_id: "restricted",
  role_status: "restricted",
};

export interface UserProfile {
  id: string;
  email: string;
  full_name: string;
  display_name: string | null;
  avatar_url: string | null;
  bio: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfileContactDetails {
  user_id: string;
  phone: string | null;
  personal_email: string | null;
  share_with_pod: boolean;
  created_at: string;
  updated_at: string;
}

export interface StudentIdentitySummary {
  membershipId: string;
  cohortId: string;
  cohortName: string;
  cohortCode: string;
  academicYear: number;
  status: MembershipStatus;
  joinedAt: string;
  graduatedAt: string | null;
}

export interface StaffRoleSummary {
  id: string;
  role: AppRole;
  roleLabel: string;
  scopeType: GrantScopeType;
  scopeId: string | null;
  status: string;
  isSenior?: boolean;
  validFrom: string;
  validUntil: string | null;
}

/**
 * Composite projection of a person's complete identity under the approved invariant:
 * "One identity. One student profile. Multiple additive roles."
 */
export interface CanonicalIdentityProfile {
  profile: UserProfile;
  contactDetails: ProfileContactDetails | null;
  studentIdentity: StudentIdentitySummary | null;
  staffRoles: StaffRoleSummary[];
  effectiveRoleLabel: string;
  isStudent: boolean;
  isStaff: boolean;
}

export interface InstitutionalIdentity {
  id: string;
  user_id: string;
  provider: string;
  subject: string;
  email: string;
  institution_name: string | null;
  status: IdentityLinkStatus;
  verified_at: string | null;
  revoked_at: string | null;
  revoke_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface GitHubAccount {
  id: string;
  user_id: string;
  github_user_id: number;
  login: string;
  status: GitHubAccountStatus;
  linked_at: string;
  unlinked_at: string | null;
  unlink_reason: string | null;
  created_at: string;
  updated_at: string;
  login_history?: Array<{
    login: string;
    observed_at: string;
  }>;
}

export interface UpdateProfileInput {
  full_name: string;
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
  phone?: string | null;
  personal_email?: string | null;
  share_with_pod?: boolean;
}

export interface UpdateProfileResult {
  success: boolean;
  data?: UserProfile;
  contactDetails?: ProfileContactDetails | null;
  error?: string;
  fieldErrors?: Record<string, string>;
}

/**
 * Validates user-controlled profile inputs against schema constraints.
 * - full_name: max 200 chars (required, defaults to '')
 * - display_name: between 1 and 80 chars if provided
 * - avatar_url: max 2048 chars if provided
 * - bio: max 2000 chars if provided
 * - phone: max 32 chars if provided
 * - personal_email: valid email format, max 320 chars if provided
 * - share_with_pod: boolean
 */
export function validateProfileInput(input: unknown): {
  valid: boolean;
  data?: UpdateProfileInput;
  fieldErrors?: Record<string, string>;
} {
  const fieldErrors: Record<string, string> = {};

  if (!input || typeof input !== "object") {
    return {
      valid: false,
      fieldErrors: { form: "Invalid profile update payload." },
    };
  }

  const raw = input as Record<string, unknown>;

  // 1. Full name validation (max 200 chars)
  let full_name = "";
  if (raw.full_name !== undefined && raw.full_name !== null) {
    if (typeof raw.full_name !== "string") {
      fieldErrors.full_name = "Full name must be text.";
    } else {
      full_name = raw.full_name.trim();
      if (full_name.length > 200) {
        fieldErrors.full_name = "Full name cannot exceed 200 characters.";
      }
    }
  }

  // 2. Display name validation (between 1 and 80 chars if provided)
  let display_name: string | null = null;
  if (raw.display_name !== undefined && raw.display_name !== null) {
    if (typeof raw.display_name !== "string") {
      fieldErrors.display_name = "Display name must be text.";
    } else {
      const trimmed = raw.display_name.trim();
      if (trimmed.length > 80) {
        fieldErrors.display_name = "Display name cannot exceed 80 characters.";
      } else if (trimmed.length > 0) {
        display_name = trimmed;
      }
    }
  }

  // 3. Bio validation (max 2000 chars if provided)
  let bio: string | null = null;
  if (raw.bio !== undefined && raw.bio !== null) {
    if (typeof raw.bio !== "string") {
      fieldErrors.bio = "Bio must be text.";
    } else {
      const trimmed = raw.bio.trim();
      if (trimmed.length > 2000) {
        fieldErrors.bio = "Bio cannot exceed 2,000 characters.";
      } else if (trimmed.length > 0) {
        bio = trimmed;
      }
    }
  }

  // 4. Avatar URL validation (max 2048 chars if provided)
  let avatar_url: string | null = null;
  if (raw.avatar_url !== undefined && raw.avatar_url !== null) {
    if (typeof raw.avatar_url !== "string") {
      fieldErrors.avatar_url = "Avatar URL must be text.";
    } else {
      const trimmed = raw.avatar_url.trim();
      if (trimmed.length > 2048) {
        fieldErrors.avatar_url = "Avatar URL cannot exceed 2,048 characters.";
      } else if (trimmed.length > 0) {
        // Enforce safe http/https protocol
        if (
          !trimmed.startsWith("http://") &&
          !trimmed.startsWith("https://") &&
          !trimmed.startsWith("/")
        ) {
          fieldErrors.avatar_url = "Avatar URL must use http:// or https://.";
        } else {
          avatar_url = trimmed;
        }
      }
    }
  }

  // 5. Phone validation (max 32 chars if provided)
  let phone: string | null | undefined = undefined;
  if (raw.phone !== undefined) {
    if (raw.phone === null) {
      phone = null;
    } else if (typeof raw.phone !== "string") {
      fieldErrors.phone = "Phone number must be text.";
    } else {
      const trimmed = raw.phone.trim();
      if (trimmed.length > 32) {
        fieldErrors.phone = "Phone number cannot exceed 32 characters.";
      } else if (trimmed.length > 0) {
        const phoneRegex = /^[+]?[\d\s().-]{7,32}$/;
        if (!phoneRegex.test(trimmed)) {
          fieldErrors.phone = "Please enter a valid phone number.";
        } else {
          phone = trimmed;
        }
      } else {
        phone = null;
      }
    }
  }

  // 6. Personal email validation (max 320 chars, valid email format)
  let personal_email: string | null | undefined = undefined;
  if (raw.personal_email !== undefined) {
    if (raw.personal_email === null) {
      personal_email = null;
    } else if (typeof raw.personal_email !== "string") {
      fieldErrors.personal_email = "Personal email must be text.";
    } else {
      const trimmed = raw.personal_email.trim();
      if (trimmed.length > 320) {
        fieldErrors.personal_email =
          "Personal email cannot exceed 320 characters.";
      } else if (trimmed.length > 0) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(trimmed)) {
          fieldErrors.personal_email = "Please enter a valid email address.";
        } else {
          personal_email = trimmed.toLowerCase();
        }
      } else {
        personal_email = null;
      }
    }
  }

  // 7. Share with pod validation (boolean)
  let share_with_pod: boolean | undefined = undefined;
  if (raw.share_with_pod !== undefined && raw.share_with_pod !== null) {
    if (typeof raw.share_with_pod !== "boolean") {
      fieldErrors.share_with_pod = "Share with pod setting must be a boolean.";
    } else {
      share_with_pod = raw.share_with_pod;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { valid: false, fieldErrors };
  }

  return {
    valid: true,
    data: {
      full_name,
      display_name,
      bio,
      avatar_url,
      phone,
      personal_email,
      share_with_pod,
    },
  };
}
