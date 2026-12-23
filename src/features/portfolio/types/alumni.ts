import { z } from "zod";

export interface GraduationRecordDetail {
  id: string;
  membershipId: string;
  cohortId: string;
  cohortCode: string;
  cohortName: string;
  academicYear: number;
  learningOutcome: string;
  handoverCompletedAt: string;
  transcriptSummary: string | null;
  signedBy: string;
  signedByName: string | null;
  policyVersionId: string | null;
  policyVersionNumber: number | null;
  graduatedAt: string;
  createdAt: string;
}

export interface AlumniMembershipDetail {
  id: string;
  userId: string;
  membershipId: string;
  termsPolicyVersionId: string;
  status: "active" | "inactive";
  directoryOptIn: boolean;
  joinedAt: string;
  endedAt: string | null;
  redemptionWindowDays: number | null;
  benefits: string[];
  vcRetention: string | null;
}

export interface GraduateBalances {
  walletId: string | null;
  lifetimeXp: number;
  postedVc: number;
  activeHoldsVc: number;
  availableVc: number;
}

export interface PublishedAlumniTerms {
  policyId: string;
  policyKey: string;
  versionId: string;
  versionNumber: number;
  status: string;
  effectiveFrom: string;
  redemptionWindowDays: number | null;
  benefits: string[];
  vcRetention: string | null;
  publicSummary: string | null;
  isD12Resolved: boolean;
}

export interface CohortEnrollmentSummary {
  id: string;
  cohortId: string;
  cohortCode: string;
  cohortName: string;
  academicYear: number;
  status: "active" | "paused" | "withdrawn" | "graduated" | "exited";
  joinedAt: string;
  graduatedAt: string | null;
}

export interface AlumniStatusResponse {
  isGraduated: boolean;
  graduationRecord: GraduationRecordDetail | null;
  alumniMembership: AlumniMembershipDetail | null;
  balances: GraduateBalances;
  publishedTerms: PublishedAlumniTerms | null;
  cohortEnrollment: CohortEnrollmentSummary | null;
  hasMentorRole: boolean;
}

// ---------------------------------------------------------------------------
// Zod Schemas
// ---------------------------------------------------------------------------

export const completeGraduationSchema = z.object({
  membershipId: z.string().uuid("Invalid membership ID"),
  learningOutcome: z
    .string()
    .trim()
    .min(10, "Learning outcome must be substantive (at least 10 characters)")
    .max(2000, "Learning outcome cannot exceed 2000 characters"),
  handoverCompletedAt: z
    .string()
    .refine((val) => !isNaN(Date.parse(val)), "Invalid handover date")
    .refine(
      (val) => new Date(val).getTime() <= Date.now() + 60000,
      "Handover completion timestamp cannot be in the future",
    ),
  transcriptSummary: z
    .string()
    .trim()
    .max(5000, "Transcript summary cannot exceed 5000 characters")
    .optional()
    .nullable(),
});

export type CompleteGraduationInput = z.infer<typeof completeGraduationSchema>;

export const directoryOptInSchema = z.object({
  alumniMembershipId: z.string().uuid("Invalid alumni membership ID"),
  directoryOptIn: z.boolean(),
});

export type DirectoryOptInInput = z.infer<typeof directoryOptInSchema>;

export interface CompleteGraduationResult {
  success: boolean;
  graduationId?: string;
  error?: string;
}

export interface UpdateDirectoryOptInResult {
  success: boolean;
  directoryOptIn?: boolean;
  error?: string;
}
