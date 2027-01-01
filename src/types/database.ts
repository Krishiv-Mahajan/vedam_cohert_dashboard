export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      inventory_counts: {
        Row: {
          check_notes: string | null;
          checked_at: string | null;
          checked_by: string | null;
          counted_at: string;
          counted_by: string;
          id: string;
          observed_quantity: number;
          reason: string;
          status: Database["public"]["Enums"]["inventory_count_status"];
          stock_snapshot: NonNullable<Json>;
          supersedes_id: string | null;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          check_notes?: string | null;
          checked_at?: string | null;
          checked_by?: string | null;
          counted_at?: string;
          counted_by: string;
          id: string;
          observed_quantity: number;
          reason: string;
          status?: Database["public"]["Enums"]["inventory_count_status"];
          stock_snapshot: NonNullable<Json>;
          supersedes_id?: string | null;
          variant_id: string;
        };
        Update: {
          check_notes?: string | null;
          checked_at?: string | null;
          checked_by?: string | null;
          counted_at?: string;
          counted_by?: string;
          id?: string;
          observed_quantity?: number;
          reason?: string;
          status?: Database["public"]["Enums"]["inventory_count_status"];
          stock_snapshot?: NonNullable<Json>;
          supersedes_id?: string | null;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_counts_checked_by_fkey";
            columns: ["checked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_counts_counted_by_fkey";
            columns: ["counted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_counts_supersedes_id_fkey";
            columns: ["supersedes_id"];
            isOneToOne: true;
            referencedRelation: "inventory_counts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_counts_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "reward_variants";
            referencedColumns: ["id"];
          },
        ];
      };

      allowed_students: {
        Row: {
          academic_year: number;
          cohort_id: string | null;
          created_at: string;
          email: string;
          id: string;
          is_active: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year: number;
          cohort_id?: string | null;
          created_at?: string;
          email: string;
          id?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Update: {
          academic_year?: number;
          cohort_id?: string | null;
          created_at?: string;
          email?: string;
          id?: string;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "allowed_students_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
        ];
      };
      alumni_memberships: {
        Row: {
          directory_opt_in: boolean;
          ended_at: string | null;
          id: string;
          joined_at: string;
          membership_id: string;
          status: Database["public"]["Enums"]["alumni_status"];
          terms_policy_version_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          directory_opt_in?: boolean;
          ended_at?: string | null;
          id?: string;
          joined_at?: string;
          membership_id: string;
          status?: Database["public"]["Enums"]["alumni_status"];
          terms_policy_version_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          directory_opt_in?: boolean;
          ended_at?: string | null;
          id?: string;
          joined_at?: string;
          membership_id?: string;
          status?: Database["public"]["Enums"]["alumni_status"];
          terms_policy_version_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "alumni_memberships_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: true;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "alumni_memberships_terms_policy_version_id_fkey";
            columns: ["terms_policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "alumni_memberships_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      appeal_decisions: {
        Row: {
          appeal_id: string;
          created_at: string;
          decided_by: string;
          id: string;
          outcome: Database["public"]["Enums"]["appeal_outcome"];
          reason: string;
          remedy_summary: string | null;
        };
        ComputedFields: never;
        Insert: {
          appeal_id: string;
          created_at?: string;
          decided_by: string;
          id?: string;
          outcome: Database["public"]["Enums"]["appeal_outcome"];
          reason: string;
          remedy_summary?: string | null;
        };
        Update: {
          appeal_id?: string;
          created_at?: string;
          decided_by?: string;
          id?: string;
          outcome?: Database["public"]["Enums"]["appeal_outcome"];
          reason?: string;
          remedy_summary?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "appeal_decisions_appeal_id_fkey";
            columns: ["appeal_id"];
            isOneToOne: true;
            referencedRelation: "appeals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appeal_decisions_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      appeal_panel_assignments: {
        Row: {
          appeal_id: string;
          assigned_at: string;
          assigned_by: string;
          end_reason: string | null;
          ended_at: string | null;
          id: string;
          panelist_id: string;
        };
        ComputedFields: never;
        Insert: {
          appeal_id: string;
          assigned_at?: string;
          assigned_by: string;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          panelist_id: string;
        };
        Update: {
          appeal_id?: string;
          assigned_at?: string;
          assigned_by?: string;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          panelist_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appeal_panel_assignments_appeal_id_fkey";
            columns: ["appeal_id"];
            isOneToOne: false;
            referencedRelation: "appeals";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appeal_panel_assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appeal_panel_assignments_panelist_id_fkey";
            columns: ["panelist_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      appeals: {
        Row: {
          acknowledged_at: string | null;
          acknowledged_by: string | null;
          additional_evidence: string | null;
          appellant_id: string;
          claim_decision_id: string;
          claim_id: string;
          created_at: string;
          delay_reason: string | null;
          grounds: string;
          id: string;
          status: Database["public"]["Enums"]["appeal_status"];
          submitted_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          acknowledged_at?: string | null;
          acknowledged_by?: string | null;
          additional_evidence?: string | null;
          appellant_id: string;
          claim_decision_id: string;
          claim_id: string;
          created_at?: string;
          delay_reason?: string | null;
          grounds: string;
          id?: string;
          status?: Database["public"]["Enums"]["appeal_status"];
          submitted_at?: string | null;
          updated_at?: string;
        };
        Update: {
          acknowledged_at?: string | null;
          acknowledged_by?: string | null;
          additional_evidence?: string | null;
          appellant_id?: string;
          claim_decision_id?: string;
          claim_id?: string;
          created_at?: string;
          delay_reason?: string | null;
          grounds?: string;
          id?: string;
          status?: Database["public"]["Enums"]["appeal_status"];
          submitted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "appeals_acknowledged_by_fkey";
            columns: ["acknowledged_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appeals_appellant_id_fkey";
            columns: ["appellant_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appeals_claim_decision_id_fkey";
            columns: ["claim_decision_id"];
            isOneToOne: false;
            referencedRelation: "claim_decisions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "appeals_claim_id_fkey";
            columns: ["claim_id"];
            isOneToOne: false;
            referencedRelation: "contribution_claims";
            referencedColumns: ["id"];
          },
        ];
      };
      application_status_events: {
        Row: {
          actor_id: string | null;
          application_id: string;
          created_at: string;
          from_status: Database["public"]["Enums"]["application_status"] | null;
          id: string;
          reason: string | null;
          to_status: Database["public"]["Enums"]["application_status"];
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          application_id: string;
          created_at?: string;
          from_status?:
            Database["public"]["Enums"]["application_status"] | null;
          id?: string;
          reason?: string | null;
          to_status: Database["public"]["Enums"]["application_status"];
        };
        Update: {
          actor_id?: string | null;
          application_id?: string;
          created_at?: string;
          from_status?:
            Database["public"]["Enums"]["application_status"] | null;
          id?: string;
          reason?: string | null;
          to_status?: Database["public"]["Enums"]["application_status"];
        };
        Relationships: [
          {
            foreignKeyName: "application_status_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "application_status_events_application_id_fkey";
            columns: ["application_id"];
            isOneToOne: false;
            referencedRelation: "applications";
            referencedColumns: ["id"];
          },
        ];
      };
      applications: {
        Row: {
          academic_year: number;
          applicant_id: string;
          cohort_id: string;
          consent_given_at: string | null;
          consent_policy_version_id: string | null;
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_reason: string | null;
          id: string;
          institution_name: string | null;
          institutional_identity_id: string | null;
          programme_of_study: string | null;
          statement: string | null;
          status: Database["public"]["Enums"]["application_status"];
          submitted_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year: number;
          applicant_id: string;
          cohort_id: string;
          consent_given_at?: string | null;
          consent_policy_version_id?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          id?: string;
          institution_name?: string | null;
          institutional_identity_id?: string | null;
          programme_of_study?: string | null;
          statement?: string | null;
          status?: Database["public"]["Enums"]["application_status"];
          submitted_at?: string | null;
          updated_at?: string;
        };
        Update: {
          academic_year?: number;
          applicant_id?: string;
          cohort_id?: string;
          consent_given_at?: string | null;
          consent_policy_version_id?: string | null;
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          id?: string;
          institution_name?: string | null;
          institutional_identity_id?: string | null;
          programme_of_study?: string | null;
          statement?: string | null;
          status?: Database["public"]["Enums"]["application_status"];
          submitted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "applications_applicant_id_fkey";
            columns: ["applicant_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "applications_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "applications_consent_policy_version_id_fkey";
            columns: ["consent_policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "applications_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "applications_institutional_identity_id_fkey";
            columns: ["institutional_identity_id"];
            isOneToOne: false;
            referencedRelation: "institutional_identities";
            referencedColumns: ["id"];
          },
        ];
      };
      approval_decisions: {
        Row: {
          created_at: string;
          decided_by: string;
          decision: Database["public"]["Enums"]["approval_decision_value"];
          id: string;
          reason: string;
          request_id: string;
          request_version: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decided_by: string;
          decision: Database["public"]["Enums"]["approval_decision_value"];
          id?: string;
          reason: string;
          request_id: string;
          request_version: number;
        };
        Update: {
          created_at?: string;
          decided_by?: string;
          decision?: Database["public"]["Enums"]["approval_decision_value"];
          id?: string;
          reason?: string;
          request_id?: string;
          request_version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "approval_decisions_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "approval_decisions_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "approval_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      approval_requests: {
        Row: {
          approver_role: Database["public"]["Enums"]["app_role"];
          cohort_id: string | null;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["approval_kind"];
          payload: NonNullable<Json>;
          request_version: number;
          requested_by: string;
          status: Database["public"]["Enums"]["approval_status"];
          subject_id: string | null;
          subject_table: string | null;
          summary: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          approver_role?: Database["public"]["Enums"]["app_role"];
          cohort_id?: string | null;
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["approval_kind"];
          payload?: NonNullable<Json>;
          request_version?: number;
          requested_by: string;
          status?: Database["public"]["Enums"]["approval_status"];
          subject_id?: string | null;
          subject_table?: string | null;
          summary?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          approver_role?: Database["public"]["Enums"]["app_role"];
          cohort_id?: string | null;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["approval_kind"];
          payload?: NonNullable<Json>;
          request_version?: number;
          requested_by?: string;
          status?: Database["public"]["Enums"]["approval_status"];
          subject_id?: string | null;
          subject_table?: string | null;
          summary?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "approval_requests_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "approval_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      assessment_definitions: {
        Row: {
          code: string;
          cohort_id: string;
          created_at: string;
          day_number: number;
          evidence_expectations: string | null;
          id: string;
          kind: Database["public"]["Enums"]["assessment_kind"];
          published_at: string | null;
          published_by: string | null;
          rubric: NonNullable<Json>;
          status: Database["public"]["Enums"]["assessment_definition_status"];
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          cohort_id: string;
          created_at?: string;
          day_number: number;
          evidence_expectations?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["assessment_kind"];
          published_at?: string | null;
          published_by?: string | null;
          rubric?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["assessment_definition_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          cohort_id?: string;
          created_at?: string;
          day_number?: number;
          evidence_expectations?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["assessment_kind"];
          published_at?: string | null;
          published_by?: string | null;
          rubric?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["assessment_definition_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assessment_definitions_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_definitions_day_fkey";
            columns: ["cohort_id", "day_number"];
            isOneToOne: false;
            referencedRelation: "cohort_days";
            referencedColumns: ["cohort_id", "day_number"];
          },
          {
            foreignKeyName: "assessment_definitions_published_by_fkey";
            columns: ["published_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      assessment_evaluations: {
        Row: {
          evaluator_id: string;
          failure_evidence: string | null;
          feedback: string;
          id: string;
          individual_explanation: string | null;
          outcome: Database["public"]["Enums"]["assessment_outcome"];
          remediation_plan: string | null;
          rubric_scores: NonNullable<Json>;
          signed_at: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          evaluator_id: string;
          failure_evidence?: string | null;
          feedback: string;
          id?: string;
          individual_explanation?: string | null;
          outcome: Database["public"]["Enums"]["assessment_outcome"];
          remediation_plan?: string | null;
          rubric_scores?: NonNullable<Json>;
          signed_at?: string;
          submission_id: string;
        };
        Update: {
          evaluator_id?: string;
          failure_evidence?: string | null;
          feedback?: string;
          id?: string;
          individual_explanation?: string | null;
          outcome?: Database["public"]["Enums"]["assessment_outcome"];
          remediation_plan?: string | null;
          rubric_scores?: NonNullable<Json>;
          signed_at?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assessment_evaluations_evaluator_id_fkey";
            columns: ["evaluator_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_evaluations_submission_id_fkey";
            columns: ["submission_id"];
            isOneToOne: false;
            referencedRelation: "assessment_submissions";
            referencedColumns: ["id"];
          },
        ];
      };
      assessment_evaluator_assignments: {
        Row: {
          assigned_at: string;
          assigned_by: string;
          end_reason: string | null;
          ended_at: string | null;
          evaluator_id: string;
          id: string;
          submission_id: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_at?: string;
          assigned_by: string;
          end_reason?: string | null;
          ended_at?: string | null;
          evaluator_id: string;
          id?: string;
          submission_id: string;
        };
        Update: {
          assigned_at?: string;
          assigned_by?: string;
          end_reason?: string | null;
          ended_at?: string | null;
          evaluator_id?: string;
          id?: string;
          submission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assessment_evaluator_assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_evaluator_assignments_evaluator_id_fkey";
            columns: ["evaluator_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_evaluator_assignments_submission_id_fkey";
            columns: ["submission_id"];
            isOneToOne: false;
            referencedRelation: "assessment_submissions";
            referencedColumns: ["id"];
          },
        ];
      };
      assessment_submissions: {
        Row: {
          attempt_number: number;
          created_at: string;
          definition_id: string;
          evidence: string | null;
          id: string;
          links: NonNullable<Json>;
          membership_id: string;
          previous_attempt_id: string | null;
          status: Database["public"]["Enums"]["assessment_submission_status"];
          submitted_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attempt_number: number;
          created_at?: string;
          definition_id: string;
          evidence?: string | null;
          id?: string;
          links?: NonNullable<Json>;
          membership_id: string;
          previous_attempt_id?: string | null;
          status?: Database["public"]["Enums"]["assessment_submission_status"];
          submitted_at?: string | null;
          updated_at?: string;
        };
        Update: {
          attempt_number?: number;
          created_at?: string;
          definition_id?: string;
          evidence?: string | null;
          id?: string;
          links?: NonNullable<Json>;
          membership_id?: string;
          previous_attempt_id?: string | null;
          status?: Database["public"]["Enums"]["assessment_submission_status"];
          submitted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "assessment_submissions_definition_id_fkey";
            columns: ["definition_id"];
            isOneToOne: false;
            referencedRelation: "assessment_definitions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_submissions_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "assessment_submissions_previous_attempt_id_fkey";
            columns: ["previous_attempt_id"];
            isOneToOne: true;
            referencedRelation: "assessment_submissions";
            referencedColumns: ["id"];
          },
        ];
      };
      audit_events: {
        Row: {
          action: string;
          actor_id: string | null;
          actor_role: string;
          cohort_id: string | null;
          entity_id: string | null;
          entity_key: string | null;
          entity_table: string;
          id: number;
          metadata: NonNullable<Json>;
          occurred_at: string;
          policy_version_id: string | null;
          reason: string | null;
          request_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          actor_role?: string;
          cohort_id?: string | null;
          entity_id?: string | null;
          entity_key?: string | null;
          entity_table: string;
          id?: never;
          metadata?: NonNullable<Json>;
          occurred_at?: string;
          policy_version_id?: string | null;
          reason?: string | null;
          request_id?: string | null;
        };
        Update: {
          action?: string;
          actor_id?: string | null;
          actor_role?: string;
          cohort_id?: string | null;
          entity_id?: string | null;
          entity_key?: string | null;
          entity_table?: string;
          id?: never;
          metadata?: NonNullable<Json>;
          occurred_at?: string;
          policy_version_id?: string | null;
          reason?: string | null;
          request_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_events_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_events_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      award_corrections: {
        Row: {
          appeal_decision_id: string | null;
          award_id: string;
          created_at: string;
          created_by: string;
          id: string;
          new_tier: Database["public"]["Enums"]["contribution_tier"] | null;
          policy_version_id: string | null;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          appeal_decision_id?: string | null;
          award_id: string;
          created_at?: string;
          created_by: string;
          id?: string;
          new_tier?: Database["public"]["Enums"]["contribution_tier"] | null;
          policy_version_id?: string | null;
          reason: string;
        };
        Update: {
          appeal_decision_id?: string | null;
          award_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          new_tier?: Database["public"]["Enums"]["contribution_tier"] | null;
          policy_version_id?: string | null;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: "award_corrections_appeal_decision_id_fkey";
            columns: ["appeal_decision_id"];
            isOneToOne: false;
            referencedRelation: "appeal_decisions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "award_corrections_award_id_fkey";
            columns: ["award_id"];
            isOneToOne: false;
            referencedRelation: "contribution_awards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "award_corrections_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "award_corrections_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      blocker_updates: {
        Row: {
          author_id: string;
          blocker_id: string;
          body: string;
          created_at: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          blocker_id: string;
          body: string;
          created_at?: string;
          id?: string;
        };
        Update: {
          author_id?: string;
          blocker_id?: string;
          body?: string;
          created_at?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blocker_updates_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blocker_updates_blocker_id_fkey";
            columns: ["blocker_id"];
            isOneToOne: false;
            referencedRelation: "blockers";
            referencedColumns: ["id"];
          },
        ];
      };
      blockers: {
        Row: {
          closed_at: string | null;
          created_at: string;
          description: string | null;
          escalated_at: string | null;
          escalation_owner_id: string | null;
          id: string;
          learner_confirmed_at: string | null;
          membership_id: string;
          next_action: string | null;
          owner_id: string | null;
          pod_id: string;
          status: Database["public"]["Enums"]["blocker_status"];
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string | null;
          created_at?: string;
          description?: string | null;
          escalated_at?: string | null;
          escalation_owner_id?: string | null;
          id?: string;
          learner_confirmed_at?: string | null;
          membership_id: string;
          next_action?: string | null;
          owner_id?: string | null;
          pod_id: string;
          status?: Database["public"]["Enums"]["blocker_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          closed_at?: string | null;
          created_at?: string;
          description?: string | null;
          escalated_at?: string | null;
          escalation_owner_id?: string | null;
          id?: string;
          learner_confirmed_at?: string | null;
          membership_id?: string;
          next_action?: string | null;
          owner_id?: string | null;
          pod_id?: string;
          status?: Database["public"]["Enums"]["blocker_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "blockers_escalation_owner_id_fkey";
            columns: ["escalation_owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blockers_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blockers_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "blockers_pod_id_fkey";
            columns: ["pod_id"];
            isOneToOne: false;
            referencedRelation: "pods";
            referencedColumns: ["id"];
          },
        ];
      };
      budget_lines: {
        Row: {
          approval_request_id: string | null;
          approved_amount: number | null;
          category: Database["public"]["Enums"]["budget_category"];
          cohort_id: string | null;
          created_at: string;
          created_by: string;
          currency: string;
          description: string;
          id: string;
          proposed_amount: number;
          session_id: string | null;
          status: Database["public"]["Enums"]["budget_status"];
          proposal_revision: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          approval_request_id?: string | null;
          approved_amount?: number | null;
          category: Database["public"]["Enums"]["budget_category"];
          cohort_id?: string | null;
          created_at?: string;
          created_by: string;
          currency: string;
          description: string;
          id?: string;
          proposed_amount: number;
          session_id?: string | null;
          status?: Database["public"]["Enums"]["budget_status"];
          proposal_revision?: number | null;
          updated_at?: string;
        };
        Update: {
          approval_request_id?: string | null;
          approved_amount?: number | null;
          category?: Database["public"]["Enums"]["budget_category"];
          cohort_id?: string | null;
          created_at?: string;
          created_by?: string;
          currency?: string;
          description?: string;
          id?: string;
          proposed_amount?: number;
          session_id?: string | null;
          status?: Database["public"]["Enums"]["budget_status"];
          proposal_revision?: number | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "budget_lines_approval_request_id_fkey";
            columns: ["approval_request_id"];
            isOneToOne: false;
            referencedRelation: "approval_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "budget_lines_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "budget_lines_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "budget_lines_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      claim_decisions: {
        Row: {
          claim_id: string;
          created_at: string;
          decided_by: string;
          decision: Database["public"]["Enums"]["claim_decision"];
          id: string;
          policy_version_id: string | null;
          rationale: string;
          safe_explanation: string;
          supersedes_decision_id: string | null;
          tier: Database["public"]["Enums"]["contribution_tier"] | null;
        };
        ComputedFields: never;
        Insert: {
          claim_id: string;
          created_at?: string;
          decided_by: string;
          decision: Database["public"]["Enums"]["claim_decision"];
          id?: string;
          policy_version_id?: string | null;
          rationale: string;
          safe_explanation: string;
          supersedes_decision_id?: string | null;
          tier?: Database["public"]["Enums"]["contribution_tier"] | null;
        };
        Update: {
          claim_id?: string;
          created_at?: string;
          decided_by?: string;
          decision?: Database["public"]["Enums"]["claim_decision"];
          id?: string;
          policy_version_id?: string | null;
          rationale?: string;
          safe_explanation?: string;
          supersedes_decision_id?: string | null;
          tier?: Database["public"]["Enums"]["contribution_tier"] | null;
        };
        Relationships: [
          {
            foreignKeyName: "claim_decisions_claim_id_fkey";
            columns: ["claim_id"];
            isOneToOne: false;
            referencedRelation: "contribution_claims";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claim_decisions_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claim_decisions_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claim_decisions_supersedes_decision_id_fkey";
            columns: ["supersedes_decision_id"];
            isOneToOne: true;
            referencedRelation: "claim_decisions";
            referencedColumns: ["id"];
          },
        ];
      };
      claim_evidence_checks: {
        Row: {
          check_type: Database["public"]["Enums"]["evidence_check_type"];
          checked_by: string | null;
          claim_id: string;
          created_at: string;
          id: string;
          notes: string | null;
          result: Database["public"]["Enums"]["evidence_check_result"];
        };
        ComputedFields: never;
        Insert: {
          check_type: Database["public"]["Enums"]["evidence_check_type"];
          checked_by?: string | null;
          claim_id: string;
          created_at?: string;
          id?: string;
          notes?: string | null;
          result: Database["public"]["Enums"]["evidence_check_result"];
        };
        Update: {
          check_type?: Database["public"]["Enums"]["evidence_check_type"];
          checked_by?: string | null;
          claim_id?: string;
          created_at?: string;
          id?: string;
          notes?: string | null;
          result?: Database["public"]["Enums"]["evidence_check_result"];
        };
        Relationships: [
          {
            foreignKeyName: "claim_evidence_checks_checked_by_fkey";
            columns: ["checked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claim_evidence_checks_claim_id_fkey";
            columns: ["claim_id"];
            isOneToOne: false;
            referencedRelation: "contribution_claims";
            referencedColumns: ["id"];
          },
        ];
      };
      claim_internal_notes: {
        Row: {
          author_id: string;
          body: string;
          claim_id: string;
          created_at: string;
          id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          body: string;
          claim_id: string;
          created_at?: string;
          id?: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          claim_id?: string;
          created_at?: string;
          id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "claim_internal_notes_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claim_internal_notes_claim_id_fkey";
            columns: ["claim_id"];
            isOneToOne: false;
            referencedRelation: "contribution_claims";
            referencedColumns: ["id"];
          },
        ];
      };
      claim_review_scores: {
        Row: {
          criterion_key: string;
          max_score: number;
          reason: string;
          review_id: string;
          score: number;
        };
        ComputedFields: never;
        Insert: {
          criterion_key: string;
          max_score: number;
          reason: string;
          review_id: string;
          score: number;
        };
        Update: {
          criterion_key?: string;
          max_score?: number;
          reason?: string;
          review_id?: string;
          score?: number;
        };
        Relationships: [
          {
            foreignKeyName: "claim_review_scores_review_id_fkey";
            columns: ["review_id"];
            isOneToOne: false;
            referencedRelation: "claim_reviews";
            referencedColumns: ["id"];
          },
        ];
      };
      claim_reviewer_assignments: {
        Row: {
          assigned_at: string;
          assigned_by: string;
          claim_id: string;
          end_reason: string | null;
          ended_at: string | null;
          id: string;
          review_kind: Database["public"]["Enums"]["review_kind"];
          reviewer_id: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_at?: string;
          assigned_by: string;
          claim_id: string;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          review_kind: Database["public"]["Enums"]["review_kind"];
          reviewer_id: string;
        };
        Update: {
          assigned_at?: string;
          assigned_by?: string;
          claim_id?: string;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          review_kind?: Database["public"]["Enums"]["review_kind"];
          reviewer_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "claim_reviewer_assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claim_reviewer_assignments_claim_id_fkey";
            columns: ["claim_id"];
            isOneToOne: false;
            referencedRelation: "contribution_claims";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claim_reviewer_assignments_reviewer_id_fkey";
            columns: ["reviewer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      claim_reviews: {
        Row: {
          assignment_id: string;
          claim_id: string;
          created_at: string;
          critical_failure: boolean;
          critical_failure_notes: string | null;
          id: string;
          pass_threshold: number;
          passed: boolean;
          policy_version_id: string;
          rationale: string;
          recommendation: Database["public"]["Enums"]["review_recommendation"];
          recommended_tier:
            Database["public"]["Enums"]["contribution_tier"] | null;
          review_kind: Database["public"]["Enums"]["review_kind"];
          reviewer_id: string;
          total_score: number;
        };
        ComputedFields: never;
        Insert: {
          assignment_id: string;
          claim_id: string;
          created_at?: string;
          critical_failure?: boolean;
          critical_failure_notes?: string | null;
          id?: string;
          pass_threshold: number;
          passed: boolean;
          policy_version_id: string;
          rationale: string;
          recommendation: Database["public"]["Enums"]["review_recommendation"];
          recommended_tier?:
            Database["public"]["Enums"]["contribution_tier"] | null;
          review_kind: Database["public"]["Enums"]["review_kind"];
          reviewer_id: string;
          total_score: number;
        };
        Update: {
          assignment_id?: string;
          claim_id?: string;
          created_at?: string;
          critical_failure?: boolean;
          critical_failure_notes?: string | null;
          id?: string;
          pass_threshold?: number;
          passed?: boolean;
          policy_version_id?: string;
          rationale?: string;
          recommendation?: Database["public"]["Enums"]["review_recommendation"];
          recommended_tier?:
            Database["public"]["Enums"]["contribution_tier"] | null;
          review_kind?: Database["public"]["Enums"]["review_kind"];
          reviewer_id?: string;
          total_score?: number;
        };
        Relationships: [
          {
            foreignKeyName: "claim_reviews_assignment_id_fkey";
            columns: ["assignment_id"];
            isOneToOne: true;
            referencedRelation: "claim_reviewer_assignments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claim_reviews_claim_id_fkey";
            columns: ["claim_id"];
            isOneToOne: false;
            referencedRelation: "contribution_claims";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claim_reviews_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claim_reviews_reviewer_id_fkey";
            columns: ["reviewer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      claim_status_events: {
        Row: {
          actor_id: string | null;
          claim_id: string;
          created_at: string;
          from_status:
            Database["public"]["Enums"]["contribution_claim_status"] | null;
          id: string;
          safe_explanation: string | null;
          to_status: Database["public"]["Enums"]["contribution_claim_status"];
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          claim_id: string;
          created_at?: string;
          from_status?:
            Database["public"]["Enums"]["contribution_claim_status"] | null;
          id?: string;
          safe_explanation?: string | null;
          to_status: Database["public"]["Enums"]["contribution_claim_status"];
        };
        Update: {
          actor_id?: string | null;
          claim_id?: string;
          created_at?: string;
          from_status?:
            Database["public"]["Enums"]["contribution_claim_status"] | null;
          id?: string;
          safe_explanation?: string | null;
          to_status?: Database["public"]["Enums"]["contribution_claim_status"];
        };
        Relationships: [
          {
            foreignKeyName: "claim_status_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "claim_status_events_claim_id_fkey";
            columns: ["claim_id"];
            isOneToOne: false;
            referencedRelation: "contribution_claims";
            referencedColumns: ["id"];
          },
        ];
      };
      cohort_calendar_pauses: {
        Row: {
          calendar_version_id: string;
          created_at: string;
          created_by: string;
          id: string;
          paused_dates: unknown;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          calendar_version_id: string;
          created_at?: string;
          created_by: string;
          id?: string;
          paused_dates: unknown;
          reason: string;
        };
        Update: {
          calendar_version_id?: string;
          created_at?: string;
          created_by?: string;
          id?: string;
          paused_dates?: unknown;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cohort_calendar_pauses_calendar_version_id_fkey";
            columns: ["calendar_version_id"];
            isOneToOne: false;
            referencedRelation: "cohort_calendar_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cohort_calendar_pauses_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      cohort_calendar_versions: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          change_reason: string;
          cohort_id: string;
          created_at: string;
          drafted_by: string;
          id: string;
          start_date: string;
          status: Database["public"]["Enums"]["calendar_version_status"];
          timezone: string;
          updated_at: string;
          version_number: number;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          change_reason: string;
          cohort_id: string;
          created_at?: string;
          drafted_by: string;
          id?: string;
          start_date: string;
          status?: Database["public"]["Enums"]["calendar_version_status"];
          timezone: string;
          updated_at?: string;
          version_number: number;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          change_reason?: string;
          cohort_id?: string;
          created_at?: string;
          drafted_by?: string;
          id?: string;
          start_date?: string;
          status?: Database["public"]["Enums"]["calendar_version_status"];
          timezone?: string;
          updated_at?: string;
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "cohort_calendar_versions_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cohort_calendar_versions_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cohort_calendar_versions_drafted_by_fkey";
            columns: ["drafted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      cohort_days: {
        Row: {
          cohort_id: string;
          created_at: string;
          day_number: number;
          id: string;
          notes: string | null;
          phase_id: string | null;
          planned_minutes: number;
          source_import_job_id: string | null;
          title: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cohort_id: string;
          created_at?: string;
          day_number: number;
          id?: string;
          notes?: string | null;
          phase_id?: string | null;
          planned_minutes: number;
          source_import_job_id?: string | null;
          title?: string | null;
          updated_at?: string;
        };
        Update: {
          cohort_id?: string;
          created_at?: string;
          day_number?: number;
          id?: string;
          notes?: string | null;
          phase_id?: string | null;
          planned_minutes?: number;
          source_import_job_id?: string | null;
          title?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cohort_days_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cohort_days_phase_id_fkey";
            columns: ["phase_id"];
            isOneToOne: false;
            referencedRelation: "cohort_phases";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cohort_days_source_import_job_id_fkey";
            columns: ["source_import_job_id"];
            isOneToOne: false;
            referencedRelation: "import_jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      cohort_memberships: {
        Row: {
          academic_year: number;
          application_id: string | null;
          cohort_id: string;
          created_at: string;
          graduated_at: string | null;
          id: string;
          joined_at: string;
          roster_entry_id: string | null;
          status: Database["public"]["Enums"]["membership_status"];
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          academic_year: number;
          application_id?: string | null;
          cohort_id: string;
          created_at?: string;
          graduated_at?: string | null;
          id?: string;
          joined_at?: string;
          roster_entry_id?: string | null;
          status?: Database["public"]["Enums"]["membership_status"];
          updated_at?: string;
          user_id: string;
        };
        Update: {
          academic_year?: number;
          application_id?: string | null;
          cohort_id?: string;
          created_at?: string;
          graduated_at?: string | null;
          id?: string;
          joined_at?: string;
          roster_entry_id?: string | null;
          status?: Database["public"]["Enums"]["membership_status"];
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cohort_memberships_application_id_fkey";
            columns: ["application_id"];
            isOneToOne: true;
            referencedRelation: "applications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cohort_memberships_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cohort_memberships_roster_entry_id_fkey";
            columns: ["roster_entry_id"];
            isOneToOne: true;
            referencedRelation: "allowed_students";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cohort_memberships_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      cohort_phases: {
        Row: {
          cohort_id: string;
          created_at: string;
          end_day: number;
          id: string;
          name: string;
          sequence: number;
          start_day: number;
          summary: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          cohort_id: string;
          created_at?: string;
          end_day: number;
          id?: string;
          name: string;
          sequence: number;
          start_day: number;
          summary?: string | null;
          updated_at?: string;
        };
        Update: {
          cohort_id?: string;
          created_at?: string;
          end_day?: number;
          id?: string;
          name?: string;
          sequence?: number;
          start_day?: number;
          summary?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cohort_phases_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
        ];
      };
      cohort_tracks: {
        Row: {
          capacity: number | null;
          cohort_id: string;
          created_at: string;
          id: string;
          status: Database["public"]["Enums"]["cohort_track_status"];
          track_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          capacity?: number | null;
          cohort_id: string;
          created_at?: string;
          id?: string;
          status?: Database["public"]["Enums"]["cohort_track_status"];
          track_id: string;
          updated_at?: string;
        };
        Update: {
          capacity?: number | null;
          cohort_id?: string;
          created_at?: string;
          id?: string;
          status?: Database["public"]["Enums"]["cohort_track_status"];
          track_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cohort_tracks_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cohort_tracks_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      cohorts: {
        Row: {
          code: string;
          created_at: string;
          created_by: string | null;
          eligible_academic_years: number[];
          id: string;
          intake_number: number;
          name: string;
          planned_days: number;
          planned_sessions: number;
          status: Database["public"]["Enums"]["cohort_status"];
          summary: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          created_by?: string | null;
          eligible_academic_years: number[];
          id?: string;
          intake_number: number;
          name: string;
          planned_days?: number;
          planned_sessions?: number;
          status?: Database["public"]["Enums"]["cohort_status"];
          summary?: string | null;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          created_by?: string | null;
          eligible_academic_years?: number[];
          id?: string;
          intake_number?: number;
          name?: string;
          planned_days?: number;
          planned_sessions?: number;
          status?: Database["public"]["Enums"]["cohort_status"];
          summary?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cohorts_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      conflict_declarations: {
        Row: {
          declared_at: string;
          declared_by: string;
          id: string;
          project_id: string | null;
          reason: string;
          repository_id: string | null;
          subject_user_id: string | null;
          user_id: string;
          withdrawn_at: string | null;
          withdrawn_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          declared_at?: string;
          declared_by: string;
          id?: string;
          project_id?: string | null;
          reason: string;
          repository_id?: string | null;
          subject_user_id?: string | null;
          user_id: string;
          withdrawn_at?: string | null;
          withdrawn_by?: string | null;
        };
        Update: {
          declared_at?: string;
          declared_by?: string;
          id?: string;
          project_id?: string | null;
          reason?: string;
          repository_id?: string | null;
          subject_user_id?: string | null;
          user_id?: string;
          withdrawn_at?: string | null;
          withdrawn_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "conflict_declarations_declared_by_fkey";
            columns: ["declared_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conflict_declarations_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conflict_declarations_repository_id_fkey";
            columns: ["repository_id"];
            isOneToOne: false;
            referencedRelation: "repositories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conflict_declarations_subject_user_id_fkey";
            columns: ["subject_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conflict_declarations_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "conflict_declarations_withdrawn_by_fkey";
            columns: ["withdrawn_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      content_items: {
        Row: {
          audience: Database["public"]["Enums"]["content_audience"];
          cohort_id: string | null;
          created_at: string;
          first_published_at: string | null;
          id: string;
          kind: Database["public"]["Enums"]["content_kind"];
          owner_id: string;
          slug: string;
          status: Database["public"]["Enums"]["content_status"];
          updated_at: string;
          withdrawn_at: string | null;
          withdrawn_reason: string | null;
        };
        ComputedFields: never;
        Insert: {
          audience: Database["public"]["Enums"]["content_audience"];
          cohort_id?: string | null;
          created_at?: string;
          first_published_at?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["content_kind"];
          owner_id: string;
          slug: string;
          status?: Database["public"]["Enums"]["content_status"];
          updated_at?: string;
          withdrawn_at?: string | null;
          withdrawn_reason?: string | null;
        };
        Update: {
          audience?: Database["public"]["Enums"]["content_audience"];
          cohort_id?: string | null;
          created_at?: string;
          first_published_at?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["content_kind"];
          owner_id?: string;
          slug?: string;
          status?: Database["public"]["Enums"]["content_status"];
          updated_at?: string;
          withdrawn_at?: string | null;
          withdrawn_reason?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "content_items_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_items_owner_id_fkey";
            columns: ["owner_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      content_versions: {
        Row: {
          attachment_paths: string[];
          body: string | null;
          change_summary: string | null;
          content_item_id: string;
          created_at: string;
          drafted_by: string;
          id: string;
          published_at: string | null;
          published_by: string | null;
          status: Database["public"]["Enums"]["content_version_status"];
          title: string;
          updated_at: string;
          version_number: number;
        };
        ComputedFields: never;
        Insert: {
          attachment_paths?: string[];
          body?: string | null;
          change_summary?: string | null;
          content_item_id: string;
          created_at?: string;
          drafted_by: string;
          id?: string;
          published_at?: string | null;
          published_by?: string | null;
          status?: Database["public"]["Enums"]["content_version_status"];
          title: string;
          updated_at?: string;
          version_number: number;
        };
        Update: {
          attachment_paths?: string[];
          body?: string | null;
          change_summary?: string | null;
          content_item_id?: string;
          created_at?: string;
          drafted_by?: string;
          id?: string;
          published_at?: string | null;
          published_by?: string | null;
          status?: Database["public"]["Enums"]["content_version_status"];
          title?: string;
          updated_at?: string;
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "content_versions_content_item_id_fkey";
            columns: ["content_item_id"];
            isOneToOne: false;
            referencedRelation: "content_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_versions_drafted_by_fkey";
            columns: ["drafted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "content_versions_published_by_fkey";
            columns: ["published_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contribution_award_shares: {
        Row: {
          award_id: string;
          id: string;
          share_bps: number;
          user_id: string;
          vc_amount: number;
          xp_amount: number;
        };
        ComputedFields: never;
        Insert: {
          award_id: string;
          id?: string;
          share_bps: number;
          user_id: string;
          vc_amount: number;
          xp_amount: number;
        };
        Update: {
          award_id?: string;
          id?: string;
          share_bps?: number;
          user_id?: string;
          vc_amount?: number;
          xp_amount?: number;
        };
        Relationships: [
          {
            foreignKeyName: "contribution_award_shares_award_id_fkey";
            columns: ["award_id"];
            isOneToOne: false;
            referencedRelation: "contribution_awards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contribution_award_shares_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      commitment_requests: {
        Row: {
          amount: number;
          approval_request_id: string;
          budget_line_id: string;
          currency: string;
          id: string;
          intent: NonNullable<Json>;
          quote_id: string;
          requested_by: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          approval_request_id: string;
          budget_line_id: string;
          currency: string;
          id: string;
          intent: NonNullable<Json>;
          quote_id: string;
          requested_by: string;
        };
        Update: {
          amount?: number;
          approval_request_id?: string;
          budget_line_id?: string;
          currency?: string;
          id?: string;
          intent?: NonNullable<Json>;
          quote_id?: string;
          requested_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "commitment_requests_approval_request_id_fkey";
            columns: ["approval_request_id"];
            isOneToOne: true;
            referencedRelation: "approval_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commitment_requests_budget_line_id_fkey";
            columns: ["budget_line_id"];
            isOneToOne: false;
            referencedRelation: "budget_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commitment_requests_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "commitment_requests_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contribution_awards: {
        Row: {
          claim_decision_id: string;
          claim_id: string;
          id: string;
          issued_at: string;
          issued_by: string;
          policy_version_id: string;
          pull_request_id: string;
          tier: Database["public"]["Enums"]["contribution_tier"];
          total_vc: number;
          total_xp: number;
        };
        ComputedFields: never;
        Insert: {
          claim_decision_id: string;
          claim_id: string;
          id?: string;
          issued_at?: string;
          issued_by: string;
          policy_version_id: string;
          pull_request_id: string;
          tier: Database["public"]["Enums"]["contribution_tier"];
          total_vc: number;
          total_xp: number;
        };
        Update: {
          claim_decision_id?: string;
          claim_id?: string;
          id?: string;
          issued_at?: string;
          issued_by?: string;
          policy_version_id?: string;
          pull_request_id?: string;
          tier?: Database["public"]["Enums"]["contribution_tier"];
          total_vc?: number;
          total_xp?: number;
        };
        Relationships: [
          {
            foreignKeyName: "contribution_awards_claim_decision_id_fkey";
            columns: ["claim_decision_id"];
            isOneToOne: true;
            referencedRelation: "claim_decisions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contribution_awards_claim_id_fkey";
            columns: ["claim_id"];
            isOneToOne: true;
            referencedRelation: "contribution_claims";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contribution_awards_issued_by_fkey";
            columns: ["issued_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contribution_awards_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contribution_awards_pull_request_id_fkey";
            columns: ["pull_request_id"];
            isOneToOne: true;
            referencedRelation: "pull_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      contribution_claim_authors: {
        Row: {
          claim_id: string;
          created_at: string;
          github_account_id: string;
          id: string;
          role: Database["public"]["Enums"]["claim_author_role"];
          user_id: string;
          verified_at: string | null;
          verified_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          claim_id: string;
          created_at?: string;
          github_account_id: string;
          id?: string;
          role: Database["public"]["Enums"]["claim_author_role"];
          user_id: string;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Update: {
          claim_id?: string;
          created_at?: string;
          github_account_id?: string;
          id?: string;
          role?: Database["public"]["Enums"]["claim_author_role"];
          user_id?: string;
          verified_at?: string | null;
          verified_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "contribution_claim_authors_claim_id_fkey";
            columns: ["claim_id"];
            isOneToOne: false;
            referencedRelation: "contribution_claims";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contribution_claim_authors_github_account_id_fkey";
            columns: ["github_account_id"];
            isOneToOne: false;
            referencedRelation: "github_accounts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contribution_claim_authors_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contribution_claim_authors_verified_by_fkey";
            columns: ["verified_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      contribution_claims: {
        Row: {
          attribution_notes: string | null;
          claimant_membership_id: string;
          cohort_id: string;
          created_at: string;
          id: string;
          issue_context: string | null;
          issue_id: string | null;
          pull_request_id: string;
          safe_explanation: string | null;
          status: Database["public"]["Enums"]["contribution_claim_status"];
          submitted_at: string | null;
          test_notes: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attribution_notes?: string | null;
          claimant_membership_id: string;
          cohort_id: string;
          created_at?: string;
          id?: string;
          issue_context?: string | null;
          issue_id?: string | null;
          pull_request_id: string;
          safe_explanation?: string | null;
          status?: Database["public"]["Enums"]["contribution_claim_status"];
          submitted_at?: string | null;
          test_notes?: string | null;
          updated_at?: string;
        };
        Update: {
          attribution_notes?: string | null;
          claimant_membership_id?: string;
          cohort_id?: string;
          created_at?: string;
          id?: string;
          issue_context?: string | null;
          issue_id?: string | null;
          pull_request_id?: string;
          safe_explanation?: string | null;
          status?: Database["public"]["Enums"]["contribution_claim_status"];
          submitted_at?: string | null;
          test_notes?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "contribution_claims_claimant_membership_id_fkey";
            columns: ["claimant_membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contribution_claims_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contribution_claims_issue_id_fkey";
            columns: ["issue_id"];
            isOneToOne: false;
            referencedRelation: "curated_issues";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "contribution_claims_pull_request_id_fkey";
            columns: ["pull_request_id"];
            isOneToOne: true;
            referencedRelation: "pull_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      curated_issues: {
        Row: {
          acceptance_criteria: string | null;
          created_at: string;
          curated_by: string | null;
          difficulty: Database["public"]["Enums"]["mission_difficulty"] | null;
          github_issue_number: number;
          html_url: string;
          id: string;
          last_checked_at: string | null;
          repository_id: string;
          scope_notes: string | null;
          setup_notes: string | null;
          status: Database["public"]["Enums"]["curated_issue_status"];
          title: string;
          track_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          acceptance_criteria?: string | null;
          created_at?: string;
          curated_by?: string | null;
          difficulty?: Database["public"]["Enums"]["mission_difficulty"] | null;
          github_issue_number: number;
          html_url: string;
          id?: string;
          last_checked_at?: string | null;
          repository_id: string;
          scope_notes?: string | null;
          setup_notes?: string | null;
          status?: Database["public"]["Enums"]["curated_issue_status"];
          title: string;
          track_id?: string | null;
          updated_at?: string;
        };
        Update: {
          acceptance_criteria?: string | null;
          created_at?: string;
          curated_by?: string | null;
          difficulty?: Database["public"]["Enums"]["mission_difficulty"] | null;
          github_issue_number?: number;
          html_url?: string;
          id?: string;
          last_checked_at?: string | null;
          repository_id?: string;
          scope_notes?: string | null;
          setup_notes?: string | null;
          status?: Database["public"]["Enums"]["curated_issue_status"];
          title?: string;
          track_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "curated_issues_curated_by_fkey";
            columns: ["curated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "curated_issues_repository_id_fkey";
            columns: ["repository_id"];
            isOneToOne: false;
            referencedRelation: "repositories";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "curated_issues_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      deadline_extensions: {
        Row: {
          created_at: string;
          extended_due_at: string;
          granted_by: string;
          id: string;
          membership_id: string;
          mission_id: string;
          revoked_at: string | null;
          revoked_by: string | null;
          support_case_id: string | null;
          visible_reason: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          extended_due_at: string;
          granted_by: string;
          id?: string;
          membership_id: string;
          mission_id: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          support_case_id?: string | null;
          visible_reason?: string;
        };
        Update: {
          created_at?: string;
          extended_due_at?: string;
          granted_by?: string;
          id?: string;
          membership_id?: string;
          mission_id?: string;
          revoked_at?: string | null;
          revoked_by?: string | null;
          support_case_id?: string | null;
          visible_reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: "deadline_extensions_granted_by_fkey";
            columns: ["granted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deadline_extensions_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deadline_extensions_mission_id_fkey";
            columns: ["mission_id"];
            isOneToOne: false;
            referencedRelation: "missions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deadline_extensions_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "deadline_extensions_support_case_id_fkey";
            columns: ["support_case_id"];
            isOneToOne: false;
            referencedRelation: "support_cases";
            referencedColumns: ["id"];
          },
        ];
      };
      diagnostic_attempts: {
        Row: {
          assessed_at: string | null;
          assessed_by: string | null;
          attempt_number: number;
          code_evidence: string | null;
          created_at: string;
          debugging_evidence: string | null;
          feedback: string | null;
          git_evidence: string | null;
          id: string;
          membership_id: string;
          reattempt_plan: string | null;
          recommended_pathway:
            Database["public"]["Enums"]["readiness_pathway"] | null;
          status: Database["public"]["Enums"]["diagnostic_status"];
          submitted_at: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assessed_at?: string | null;
          assessed_by?: string | null;
          attempt_number: number;
          code_evidence?: string | null;
          created_at?: string;
          debugging_evidence?: string | null;
          feedback?: string | null;
          git_evidence?: string | null;
          id?: string;
          membership_id: string;
          reattempt_plan?: string | null;
          recommended_pathway?:
            Database["public"]["Enums"]["readiness_pathway"] | null;
          status?: Database["public"]["Enums"]["diagnostic_status"];
          submitted_at?: string | null;
          updated_at?: string;
        };
        Update: {
          assessed_at?: string | null;
          assessed_by?: string | null;
          attempt_number?: number;
          code_evidence?: string | null;
          created_at?: string;
          debugging_evidence?: string | null;
          feedback?: string | null;
          git_evidence?: string | null;
          id?: string;
          membership_id?: string;
          reattempt_plan?: string | null;
          recommended_pathway?:
            Database["public"]["Enums"]["readiness_pathway"] | null;
          status?: Database["public"]["Enums"]["diagnostic_status"];
          submitted_at?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "diagnostic_attempts_assessed_by_fkey";
            columns: ["assessed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "diagnostic_attempts_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
        ];
      };
      expenditures: {
        Row: {
          amount: number;
          approval_request_id: string | null;
          budget_line_id: string;
          commitment_id: string | null;
          currency: string;
          id: string;
          invoice_reference: string | null;
          kind: Database["public"]["Enums"]["expenditure_kind"];
          quote_id: string | null;
          recorded_at: string;
          recorded_by: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          approval_request_id?: string | null;
          budget_line_id: string;
          commitment_id?: string | null;
          currency: string;
          id?: string;
          invoice_reference?: string | null;
          kind: Database["public"]["Enums"]["expenditure_kind"];
          quote_id?: string | null;
          recorded_at?: string;
          recorded_by: string;
        };
        Update: {
          amount?: number;
          approval_request_id?: string | null;
          budget_line_id?: string;
          commitment_id?: string | null;
          currency?: string;
          id?: string;
          invoice_reference?: string | null;
          kind?: Database["public"]["Enums"]["expenditure_kind"];
          quote_id?: string | null;
          recorded_at?: string;
          recorded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "expenditures_approval_request_id_fkey";
            columns: ["approval_request_id"];
            isOneToOne: false;
            referencedRelation: "approval_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenditures_budget_line_id_fkey";
            columns: ["budget_line_id"];
            isOneToOne: false;
            referencedRelation: "budget_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenditures_commitment_id_fkey";
            columns: ["commitment_id"];
            isOneToOne: false;
            referencedRelation: "expenditures";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenditures_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "expenditures_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      first_merge_bonuses: {
        Row: {
          award_id: string;
          created_at: string;
          held_reason: string | null;
          id: string;
          policy_version_id: string | null;
          status: Database["public"]["Enums"]["bonus_status"];
          updated_at: string;
          user_id: string;
          vc_transaction_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          award_id: string;
          created_at?: string;
          held_reason?: string | null;
          id?: string;
          policy_version_id?: string | null;
          status: Database["public"]["Enums"]["bonus_status"];
          updated_at?: string;
          user_id: string;
          vc_transaction_id?: string | null;
        };
        Update: {
          award_id?: string;
          created_at?: string;
          held_reason?: string | null;
          id?: string;
          policy_version_id?: string | null;
          status?: Database["public"]["Enums"]["bonus_status"];
          updated_at?: string;
          user_id?: string;
          vc_transaction_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "first_merge_bonuses_award_id_fkey";
            columns: ["award_id"];
            isOneToOne: false;
            referencedRelation: "contribution_awards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "first_merge_bonuses_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "first_merge_bonuses_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "first_merge_bonuses_vc_transaction_id_fkey";
            columns: ["vc_transaction_id"];
            isOneToOne: true;
            referencedRelation: "vc_transactions";
            referencedColumns: ["id"];
          },
        ];
      };
      github_accounts: {
        Row: {
          created_at: string;
          github_user_id: number;
          id: string;
          linked_at: string;
          login: string;
          status: Database["public"]["Enums"]["github_account_status"];
          unlink_reason: string | null;
          unlinked_at: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          github_user_id: number;
          id?: string;
          linked_at?: string;
          login: string;
          status?: Database["public"]["Enums"]["github_account_status"];
          unlink_reason?: string | null;
          unlinked_at?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          github_user_id?: number;
          id?: string;
          linked_at?: string;
          login?: string;
          status?: Database["public"]["Enums"]["github_account_status"];
          unlink_reason?: string | null;
          unlinked_at?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "github_accounts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      github_login_history: {
        Row: {
          github_account_id: string;
          id: string;
          login: string;
          observed_at: string;
        };
        ComputedFields: never;
        Insert: {
          github_account_id: string;
          id?: string;
          login: string;
          observed_at?: string;
        };
        Update: {
          github_account_id?: string;
          id?: string;
          login?: string;
          observed_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "github_login_history_github_account_id_fkey";
            columns: ["github_account_id"];
            isOneToOne: false;
            referencedRelation: "github_accounts";
            referencedColumns: ["id"];
          },
        ];
      };
      github_webhook_deliveries: {
        Row: {
          action: string | null;
          attempts: number;
          delivery_id: string;
          event: string;
          id: string;
          last_error: string | null;
          payload: NonNullable<Json>;
          processed_at: string | null;
          received_at: string;
          signature_verified: boolean;
          status: Database["public"]["Enums"]["delivery_status"];
        };
        ComputedFields: never;
        Insert: {
          action?: string | null;
          attempts?: number;
          delivery_id: string;
          event: string;
          id?: string;
          last_error?: string | null;
          payload: NonNullable<Json>;
          processed_at?: string | null;
          received_at?: string;
          signature_verified: boolean;
          status?: Database["public"]["Enums"]["delivery_status"];
        };
        Update: {
          action?: string | null;
          attempts?: number;
          delivery_id?: string;
          event?: string;
          id?: string;
          last_error?: string | null;
          payload?: NonNullable<Json>;
          processed_at?: string | null;
          received_at?: string;
          signature_verified?: boolean;
          status?: Database["public"]["Enums"]["delivery_status"];
        };
        Relationships: [];
      };
      graduation_records: {
        Row: {
          handover_completed_at: string;
          id: string;
          learning_outcome: string;
          membership_id: string;
          policy_version_id: string | null;
          signed_at: string;
          signed_by: string;
          transcript_summary: string | null;
        };
        ComputedFields: never;
        Insert: {
          handover_completed_at: string;
          id?: string;
          learning_outcome: string;
          membership_id: string;
          policy_version_id?: string | null;
          signed_at?: string;
          signed_by: string;
          transcript_summary?: string | null;
        };
        Update: {
          handover_completed_at?: string;
          id?: string;
          learning_outcome?: string;
          membership_id?: string;
          policy_version_id?: string | null;
          signed_at?: string;
          signed_by?: string;
          transcript_summary?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "graduation_records_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: true;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "graduation_records_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "graduation_records_signed_by_fkey";
            columns: ["signed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      import_job_rows: {
        Row: {
          action: Database["public"]["Enums"]["import_row_action"];
          error: string | null;
          id: string;
          job_id: string;
          payload: NonNullable<Json>;
          row_number: number;
          source_key: string | null;
          status: Database["public"]["Enums"]["import_row_status"];
          target_id: string | null;
          target_table: string | null;
        };
        ComputedFields: never;
        Insert: {
          action: Database["public"]["Enums"]["import_row_action"];
          error?: string | null;
          id?: string;
          job_id: string;
          payload?: NonNullable<Json>;
          row_number: number;
          source_key?: string | null;
          status?: Database["public"]["Enums"]["import_row_status"];
          target_id?: string | null;
          target_table?: string | null;
        };
        Update: {
          action?: Database["public"]["Enums"]["import_row_action"];
          error?: string | null;
          id?: string;
          job_id?: string;
          payload?: NonNullable<Json>;
          row_number?: number;
          source_key?: string | null;
          status?: Database["public"]["Enums"]["import_row_status"];
          target_id?: string | null;
          target_table?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "import_job_rows_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "import_jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      import_jobs: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          checkpoint: NonNullable<Json>;
          cohort_id: string | null;
          created_at: string;
          error_summary: string | null;
          finished_at: string | null;
          id: string;
          import_type: Database["public"]["Enums"]["import_type"];
          preview: NonNullable<Json>;
          requested_by: string;
          source_checksum: string | null;
          source_reference: string;
          started_at: string | null;
          status: Database["public"]["Enums"]["import_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          checkpoint?: NonNullable<Json>;
          cohort_id?: string | null;
          created_at?: string;
          error_summary?: string | null;
          finished_at?: string | null;
          id?: string;
          import_type: Database["public"]["Enums"]["import_type"];
          preview?: NonNullable<Json>;
          requested_by: string;
          source_checksum?: string | null;
          source_reference: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["import_status"];
          updated_at?: string;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          checkpoint?: NonNullable<Json>;
          cohort_id?: string | null;
          created_at?: string;
          error_summary?: string | null;
          finished_at?: string | null;
          id?: string;
          import_type?: Database["public"]["Enums"]["import_type"];
          preview?: NonNullable<Json>;
          requested_by?: string;
          source_checksum?: string | null;
          source_reference?: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["import_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "import_jobs_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "import_jobs_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "import_jobs_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      institutional_identities: {
        Row: {
          created_at: string;
          email: string;
          id: string;
          institution_name: string | null;
          provider: string;
          revoke_reason: string | null;
          revoked_at: string | null;
          status: Database["public"]["Enums"]["identity_link_status"];
          subject: string;
          updated_at: string;
          user_id: string;
          verified_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          id?: string;
          institution_name?: string | null;
          provider: string;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          status?: Database["public"]["Enums"]["identity_link_status"];
          subject: string;
          updated_at?: string;
          user_id: string;
          verified_at?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string;
          id?: string;
          institution_name?: string | null;
          provider?: string;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          status?: Database["public"]["Enums"]["identity_link_status"];
          subject?: string;
          updated_at?: string;
          user_id?: string;
          verified_at?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "institutional_identities_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      integration_sync_states: {
        Row: {
          integration: string;
          last_attempt_at: string | null;
          last_error: string | null;
          last_success_at: string | null;
          status: Database["public"]["Enums"]["sync_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          integration: string;
          last_attempt_at?: string | null;
          last_error?: string | null;
          last_success_at?: string | null;
          status?: Database["public"]["Enums"]["sync_status"];
          updated_at?: string;
        };
        Update: {
          integration?: string;
          last_attempt_at?: string | null;
          last_error?: string | null;
          last_success_at?: string | null;
          status?: Database["public"]["Enums"]["sync_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      inventory_plans: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          notes: string | null;
          proposed_quantity: number;
          proposed_unit_cost: number | null;
          source_import_job_id: string | null;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          notes?: string | null;
          proposed_quantity: number;
          proposed_unit_cost?: number | null;
          source_import_job_id?: string | null;
          variant_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          notes?: string | null;
          proposed_quantity?: number;
          proposed_unit_cost?: number | null;
          source_import_job_id?: string | null;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_plans_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_plans_source_import_job_id_fkey";
            columns: ["source_import_job_id"];
            isOneToOne: false;
            referencedRelation: "import_jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_plans_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "reward_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      inventory_receipts: {
        Row: {
          check_notes: string | null;
          checked_at: string | null;
          checked_by: string | null;
          id: string;
          inspection_notes: string | null;
          quantity_accepted: number;
          quantity_damaged: number;
          quantity_delivered: number;
          received_at: string;
          received_by: string;
          status: Database["public"]["Enums"]["receipt_status"];
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          check_notes?: string | null;
          checked_at?: string | null;
          checked_by?: string | null;
          id?: string;
          inspection_notes?: string | null;
          quantity_accepted: number;
          quantity_damaged?: number;
          quantity_delivered: number;
          received_at?: string;
          received_by: string;
          status?: Database["public"]["Enums"]["receipt_status"];
          variant_id: string;
        };
        Update: {
          check_notes?: string | null;
          checked_at?: string | null;
          checked_by?: string | null;
          id?: string;
          inspection_notes?: string | null;
          quantity_accepted?: number;
          quantity_damaged?: number;
          quantity_delivered?: number;
          received_at?: string;
          received_by?: string;
          status?: Database["public"]["Enums"]["receipt_status"];
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "inventory_receipts_checked_by_fkey";
            columns: ["checked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_receipts_received_by_fkey";
            columns: ["received_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "inventory_receipts_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "reward_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      issue_claims: {
        Row: {
          claimed_at: string;
          ended_at: string | null;
          expires_at: string;
          id: string;
          issue_id: string;
          membership_id: string;
          note: string | null;
          status: Database["public"]["Enums"]["issue_claim_status"];
        };
        ComputedFields: never;
        Insert: {
          claimed_at?: string;
          ended_at?: string | null;
          expires_at: string;
          id?: string;
          issue_id: string;
          membership_id: string;
          note?: string | null;
          status?: Database["public"]["Enums"]["issue_claim_status"];
        };
        Update: {
          claimed_at?: string;
          ended_at?: string | null;
          expires_at?: string;
          id?: string;
          issue_id?: string;
          membership_id?: string;
          note?: string | null;
          status?: Database["public"]["Enums"]["issue_claim_status"];
        };
        Relationships: [
          {
            foreignKeyName: "issue_claims_issue_id_fkey";
            columns: ["issue_id"];
            isOneToOne: false;
            referencedRelation: "curated_issues";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "issue_claims_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
        ];
      };
      learning_reviews: {
        Row: {
          created_at: string;
          decision: Database["public"]["Enums"]["learning_review_decision"];
          feedback: string;
          id: string;
          reviewer_id: string;
          submission_version_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decision: Database["public"]["Enums"]["learning_review_decision"];
          feedback: string;
          id?: string;
          reviewer_id: string;
          submission_version_id: string;
        };
        Update: {
          created_at?: string;
          decision?: Database["public"]["Enums"]["learning_review_decision"];
          feedback?: string;
          id?: string;
          reviewer_id?: string;
          submission_version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learning_reviews_reviewer_id_fkey";
            columns: ["reviewer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learning_reviews_submission_version_id_fkey";
            columns: ["submission_version_id"];
            isOneToOne: false;
            referencedRelation: "learning_submission_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      learning_submission_versions: {
        Row: {
          created_at: string;
          evidence_paths: string[];
          explanation: string | null;
          id: string;
          includes_private_repository: boolean;
          links: NonNullable<Json>;
          mission_version_id: string | null;
          status: Database["public"]["Enums"]["submission_version_status"];
          submission_id: string;
          submitted_at: string | null;
          test_evidence: string | null;
          updated_at: string;
          version_number: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          evidence_paths?: string[];
          explanation?: string | null;
          id?: string;
          includes_private_repository?: boolean;
          links?: NonNullable<Json>;
          mission_version_id?: string | null;
          status?: Database["public"]["Enums"]["submission_version_status"];
          submission_id: string;
          submitted_at?: string | null;
          test_evidence?: string | null;
          updated_at?: string;
          version_number: number;
        };
        Update: {
          created_at?: string;
          evidence_paths?: string[];
          explanation?: string | null;
          id?: string;
          includes_private_repository?: boolean;
          links?: NonNullable<Json>;
          mission_version_id?: string | null;
          status?: Database["public"]["Enums"]["submission_version_status"];
          submission_id?: string;
          submitted_at?: string | null;
          test_evidence?: string | null;
          updated_at?: string;
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "learning_submission_versions_mission_version_id_fkey";
            columns: ["mission_version_id"];
            isOneToOne: false;
            referencedRelation: "mission_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learning_submission_versions_submission_id_fkey";
            columns: ["submission_id"];
            isOneToOne: false;
            referencedRelation: "learning_submissions";
            referencedColumns: ["id"];
          },
        ];
      };
      learning_submissions: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          current_version_number: number | null;
          id: string;
          membership_id: string;
          mission_id: string;
          status: Database["public"]["Enums"]["learning_submission_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          current_version_number?: number | null;
          id?: string;
          membership_id: string;
          mission_id: string;
          status?: Database["public"]["Enums"]["learning_submission_status"];
          updated_at?: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          current_version_number?: number | null;
          id?: string;
          membership_id?: string;
          mission_id?: string;
          status?: Database["public"]["Enums"]["learning_submission_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "learning_submissions_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "learning_submissions_mission_id_fkey";
            columns: ["mission_id"];
            isOneToOne: false;
            referencedRelation: "missions";
            referencedColumns: ["id"];
          },
        ];
      };
      membership_status_events: {
        Row: {
          actor_id: string | null;
          created_at: string;
          from_status: Database["public"]["Enums"]["membership_status"] | null;
          id: string;
          membership_id: string;
          reason: string | null;
          to_status: Database["public"]["Enums"]["membership_status"];
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["membership_status"] | null;
          id?: string;
          membership_id: string;
          reason?: string | null;
          to_status: Database["public"]["Enums"]["membership_status"];
        };
        Update: {
          actor_id?: string | null;
          created_at?: string;
          from_status?: Database["public"]["Enums"]["membership_status"] | null;
          id?: string;
          membership_id?: string;
          reason?: string | null;
          to_status?: Database["public"]["Enums"]["membership_status"];
        };
        Relationships: [
          {
            foreignKeyName: "membership_status_events_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "membership_status_events_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
        ];
      };
      mission_prerequisites: {
        Row: {
          created_at: string;
          mission_id: string;
          prerequisite_mission_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          mission_id: string;
          prerequisite_mission_id: string;
        };
        Update: {
          created_at?: string;
          mission_id?: string;
          prerequisite_mission_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "mission_prerequisites_mission_id_fkey";
            columns: ["mission_id"];
            isOneToOne: false;
            referencedRelation: "missions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mission_prerequisites_prerequisite_mission_id_fkey";
            columns: ["prerequisite_mission_id"];
            isOneToOne: false;
            referencedRelation: "missions";
            referencedColumns: ["id"];
          },
        ];
      };
      mission_versions: {
        Row: {
          build_target: string | null;
          change_reason: string | null;
          created_at: string;
          difficulty: Database["public"]["Enums"]["mission_difficulty"];
          drafted_by: string;
          due_day_number: number | null;
          estimated_minutes: number | null;
          evidence_requirements: string | null;
          failure_case: string | null;
          id: string;
          mission_id: string;
          objective: string | null;
          published_at: string | null;
          published_by: string | null;
          starter_url: string | null;
          status: Database["public"]["Enums"]["mission_version_status"];
          title: string;
          updated_at: string;
          version_number: number;
        };
        ComputedFields: never;
        Insert: {
          build_target?: string | null;
          change_reason?: string | null;
          created_at?: string;
          difficulty?: Database["public"]["Enums"]["mission_difficulty"];
          drafted_by: string;
          due_day_number?: number | null;
          estimated_minutes?: number | null;
          evidence_requirements?: string | null;
          failure_case?: string | null;
          id?: string;
          mission_id: string;
          objective?: string | null;
          published_at?: string | null;
          published_by?: string | null;
          starter_url?: string | null;
          status?: Database["public"]["Enums"]["mission_version_status"];
          title: string;
          updated_at?: string;
          version_number: number;
        };
        Update: {
          build_target?: string | null;
          change_reason?: string | null;
          created_at?: string;
          difficulty?: Database["public"]["Enums"]["mission_difficulty"];
          drafted_by?: string;
          due_day_number?: number | null;
          estimated_minutes?: number | null;
          evidence_requirements?: string | null;
          failure_case?: string | null;
          id?: string;
          mission_id?: string;
          objective?: string | null;
          published_at?: string | null;
          published_by?: string | null;
          starter_url?: string | null;
          status?: Database["public"]["Enums"]["mission_version_status"];
          title?: string;
          updated_at?: string;
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "mission_versions_drafted_by_fkey";
            columns: ["drafted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mission_versions_mission_id_fkey";
            columns: ["mission_id"];
            isOneToOne: false;
            referencedRelation: "missions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "mission_versions_published_by_fkey";
            columns: ["published_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      missions: {
        Row: {
          code: string;
          cohort_id: string;
          created_at: string;
          created_by: string | null;
          day_number: number;
          id: string;
          kind: Database["public"]["Enums"]["mission_kind"];
          session_id: string | null;
          track_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          cohort_id: string;
          created_at?: string;
          created_by?: string | null;
          day_number: number;
          id?: string;
          kind?: Database["public"]["Enums"]["mission_kind"];
          session_id?: string | null;
          track_id?: string | null;
          updated_at?: string;
        };
        Update: {
          code?: string;
          cohort_id?: string;
          created_at?: string;
          created_by?: string | null;
          day_number?: number;
          id?: string;
          kind?: Database["public"]["Enums"]["mission_kind"];
          session_id?: string | null;
          track_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "missions_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "missions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "missions_day_fkey";
            columns: ["cohort_id", "day_number"];
            isOneToOne: false;
            referencedRelation: "cohort_days";
            referencedColumns: ["cohort_id", "day_number"];
          },
          {
            foreignKeyName: "missions_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "missions_track_fkey";
            columns: ["cohort_id", "track_id"];
            isOneToOne: false;
            referencedRelation: "cohort_tracks";
            referencedColumns: ["cohort_id", "track_id"];
          },
          {
            foreignKeyName: "missions_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_deliveries: {
        Row: {
          attempts: number;
          channel: Database["public"]["Enums"]["notification_channel"];
          created_at: string;
          id: string;
          last_error: string | null;
          recipient_id: string;
          sent_at: string | null;
          status: Database["public"]["Enums"]["notification_delivery_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          attempts?: number;
          channel: Database["public"]["Enums"]["notification_channel"];
          created_at?: string;
          id?: string;
          last_error?: string | null;
          recipient_id: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["notification_delivery_status"];
          updated_at?: string;
        };
        Update: {
          attempts?: number;
          channel?: Database["public"]["Enums"]["notification_channel"];
          created_at?: string;
          id?: string;
          last_error?: string | null;
          recipient_id?: string;
          sent_at?: string | null;
          status?: Database["public"]["Enums"]["notification_delivery_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_deliveries_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "notification_recipients";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_preferences: {
        Row: {
          category: string;
          email_enabled: boolean;
          in_app_enabled: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          email_enabled?: boolean;
          in_app_enabled?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          category?: string;
          email_enabled?: boolean;
          in_app_enabled?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_recipients: {
        Row: {
          created_at: string;
          id: string;
          notification_id: string;
          read_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          notification_id: string;
          read_at?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          notification_id?: string;
          read_at?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notification_recipients_notification_id_fkey";
            columns: ["notification_id"];
            isOneToOne: false;
            referencedRelation: "notifications";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "notification_recipients_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notifications: {
        Row: {
          body: string | null;
          category: string;
          cohort_id: string | null;
          created_at: string;
          deep_link: string | null;
          entity_id: string | null;
          entity_table: string | null;
          event_key: string;
          id: string;
          is_required: boolean;
          neutral_preview: string;
          sensitivity: Database["public"]["Enums"]["notification_sensitivity"];
          title: string;
        };
        ComputedFields: never;
        Insert: {
          body?: string | null;
          category: string;
          cohort_id?: string | null;
          created_at?: string;
          deep_link?: string | null;
          entity_id?: string | null;
          entity_table?: string | null;
          event_key: string;
          id?: string;
          is_required?: boolean;
          neutral_preview: string;
          sensitivity?: Database["public"]["Enums"]["notification_sensitivity"];
          title: string;
        };
        Update: {
          body?: string | null;
          category?: string;
          cohort_id?: string | null;
          created_at?: string;
          deep_link?: string | null;
          entity_id?: string | null;
          entity_table?: string | null;
          event_key?: string;
          id?: string;
          is_required?: boolean;
          neutral_preview?: string;
          sensitivity?: Database["public"]["Enums"]["notification_sensitivity"];
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "notifications_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
        ];
      };
      office_hour_bookings: {
        Row: {
          created_at: string;
          id: string;
          membership_id: string;
          office_hour_id: string;
          status: Database["public"]["Enums"]["booking_status"];
          topic: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          membership_id: string;
          office_hour_id: string;
          status?: Database["public"]["Enums"]["booking_status"];
          topic?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          membership_id?: string;
          office_hour_id?: string;
          status?: Database["public"]["Enums"]["booking_status"];
          topic?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "office_hour_bookings_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "office_hour_bookings_office_hour_id_fkey";
            columns: ["office_hour_id"];
            isOneToOne: false;
            referencedRelation: "office_hours";
            referencedColumns: ["id"];
          },
        ];
      };
      office_hours: {
        Row: {
          capacity: number | null;
          created_at: string;
          ends_at: string;
          host_id: string;
          id: string;
          location: string | null;
          notes: string | null;
          pod_id: string;
          starts_at: string;
          status: Database["public"]["Enums"]["office_hour_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          capacity?: number | null;
          created_at?: string;
          ends_at: string;
          host_id: string;
          id?: string;
          location?: string | null;
          notes?: string | null;
          pod_id: string;
          starts_at: string;
          status?: Database["public"]["Enums"]["office_hour_status"];
          updated_at?: string;
        };
        Update: {
          capacity?: number | null;
          created_at?: string;
          ends_at?: string;
          host_id?: string;
          id?: string;
          location?: string | null;
          notes?: string | null;
          pod_id?: string;
          starts_at?: string;
          status?: Database["public"]["Enums"]["office_hour_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "office_hours_host_id_fkey";
            columns: ["host_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "office_hours_pod_id_fkey";
            columns: ["pod_id"];
            isOneToOne: false;
            referencedRelation: "pods";
            referencedColumns: ["id"];
          },
        ];
      };
      onboarding_step_completions: {
        Row: {
          completed_at: string;
          completed_by: string;
          id: string;
          membership_id: string;
          step_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string;
          completed_by: string;
          id?: string;
          membership_id: string;
          step_id: string;
        };
        Update: {
          completed_at?: string;
          completed_by?: string;
          id?: string;
          membership_id?: string;
          step_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "onboarding_step_completions_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "onboarding_step_completions_step_id_fkey";
            columns: ["step_id"];
            isOneToOne: false;
            referencedRelation: "onboarding_steps";
            referencedColumns: ["id"];
          },
        ];
      };
      onboarding_steps: {
        Row: {
          category: string;
          cohort_id: string | null;
          command_snippet: string | null;
          created_at: string;
          created_by: string | null;
          description: string;
          id: string;
          is_active: boolean;
          required: boolean;
          slug: string;
          sort_order: number;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category: string;
          cohort_id?: string | null;
          command_snippet?: string | null;
          created_at?: string;
          created_by?: string | null;
          description: string;
          id?: string;
          is_active?: boolean;
          required?: boolean;
          slug: string;
          sort_order?: number;
          title: string;
          updated_at?: string;
        };
        Update: {
          category?: string;
          cohort_id?: string | null;
          command_snippet?: string | null;
          created_at?: string;
          created_by?: string | null;
          description?: string;
          id?: string;
          is_active?: boolean;
          required?: boolean;
          slug?: string;
          sort_order?: number;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "onboarding_steps_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
        ];
      };
      pathway_assignments: {
        Row: {
          assigned_by: string;
          diagnostic_attempt_id: string | null;
          ended_at: string | null;
          id: string;
          membership_id: string;
          pathway: Database["public"]["Enums"]["readiness_pathway"];
          reason: string;
          started_at: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_by: string;
          diagnostic_attempt_id?: string | null;
          ended_at?: string | null;
          id?: string;
          membership_id: string;
          pathway: Database["public"]["Enums"]["readiness_pathway"];
          reason: string;
          started_at?: string;
        };
        Update: {
          assigned_by?: string;
          diagnostic_attempt_id?: string | null;
          ended_at?: string | null;
          id?: string;
          membership_id?: string;
          pathway?: Database["public"]["Enums"]["readiness_pathway"];
          reason?: string;
          started_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pathway_assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pathway_assignments_diagnostic_attempt_id_fkey";
            columns: ["diagnostic_attempt_id"];
            isOneToOne: false;
            referencedRelation: "diagnostic_attempts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pathway_assignments_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
        ];
      };
      pod_memberships: {
        Row: {
          assigned_by: string;
          assignment_reason: string;
          cohort_id: string;
          created_at: string;
          end_reason: string | null;
          ended_at: string | null;
          id: string;
          membership_id: string;
          pod_id: string;
          previous_pod_membership_id: string | null;
          responsibility: string | null;
          started_at: string;
          status: Database["public"]["Enums"]["placement_status"];
        };
        ComputedFields: never;
        Insert: {
          assigned_by: string;
          assignment_reason: string;
          cohort_id: string;
          created_at?: string;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          membership_id: string;
          pod_id: string;
          previous_pod_membership_id?: string | null;
          responsibility?: string | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["placement_status"];
        };
        Update: {
          assigned_by?: string;
          assignment_reason?: string;
          cohort_id?: string;
          created_at?: string;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          membership_id?: string;
          pod_id?: string;
          previous_pod_membership_id?: string | null;
          responsibility?: string | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["placement_status"];
        };
        Relationships: [
          {
            foreignKeyName: "pod_memberships_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pod_memberships_membership_fkey";
            columns: ["membership_id", "cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id", "cohort_id"];
          },
          {
            foreignKeyName: "pod_memberships_pod_fkey";
            columns: ["pod_id", "cohort_id"];
            isOneToOne: false;
            referencedRelation: "pods";
            referencedColumns: ["id", "cohort_id"];
          },
          {
            foreignKeyName: "pod_memberships_previous_pod_membership_id_fkey";
            columns: ["previous_pod_membership_id"];
            isOneToOne: false;
            referencedRelation: "pod_memberships";
            referencedColumns: ["id"];
          },
        ];
      };
      pods: {
        Row: {
          capacity: number | null;
          charter: string | null;
          cohort_id: string;
          cohort_track_id: string;
          created_at: string;
          created_by: string | null;
          id: string;
          name: string;
          status: Database["public"]["Enums"]["pod_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          capacity?: number | null;
          charter?: string | null;
          cohort_id: string;
          cohort_track_id: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name: string;
          status?: Database["public"]["Enums"]["pod_status"];
          updated_at?: string;
        };
        Update: {
          capacity?: number | null;
          charter?: string | null;
          cohort_id?: string;
          cohort_track_id?: string;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          name?: string;
          status?: Database["public"]["Enums"]["pod_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pods_cohort_track_fkey";
            columns: ["cohort_track_id", "cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohort_tracks";
            referencedColumns: ["id", "cohort_id"];
          },
          {
            foreignKeyName: "pods_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      policies: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          key: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          key: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          key?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "policies_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      policy_decisions: {
        Row: {
          code: string;
          created_at: string;
          description: string;
          required_control: string;
          resolution_notes: string | null;
          resolved_at: string | null;
          resolved_by: string | null;
          resolved_by_version_id: string | null;
          status: Database["public"]["Enums"]["policy_decision_status"];
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          description: string;
          required_control: string;
          resolution_notes?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          resolved_by_version_id?: string | null;
          status?: Database["public"]["Enums"]["policy_decision_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          description?: string;
          required_control?: string;
          resolution_notes?: string | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
          resolved_by_version_id?: string | null;
          status?: Database["public"]["Enums"]["policy_decision_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "policy_decisions_resolved_by_fkey";
            columns: ["resolved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "policy_decisions_resolved_by_version_id_fkey";
            columns: ["resolved_by_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      policy_version_comments: {
        Row: {
          author_id: string;
          body: string;
          created_at: string;
          id: string;
          policy_version_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          body: string;
          created_at?: string;
          id?: string;
          policy_version_id: string;
        };
        Update: {
          author_id?: string;
          body?: string;
          created_at?: string;
          id?: string;
          policy_version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "policy_version_comments_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "policy_version_comments_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      policy_versions: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          config: NonNullable<Json>;
          created_at: string;
          drafted_by: string;
          effective_from: string | null;
          effective_to: string | null;
          id: string;
          policy_id: string;
          public_summary: string | null;
          status: Database["public"]["Enums"]["policy_version_status"];
          unresolved_keys: string[];
          updated_at: string;
          version_number: number;
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          config?: NonNullable<Json>;
          created_at?: string;
          drafted_by: string;
          effective_from?: string | null;
          effective_to?: string | null;
          id?: string;
          policy_id: string;
          public_summary?: string | null;
          status?: Database["public"]["Enums"]["policy_version_status"];
          unresolved_keys?: string[];
          updated_at?: string;
          version_number: number;
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          config?: NonNullable<Json>;
          created_at?: string;
          drafted_by?: string;
          effective_from?: string | null;
          effective_to?: string | null;
          id?: string;
          policy_id?: string;
          public_summary?: string | null;
          status?: Database["public"]["Enums"]["policy_version_status"];
          unresolved_keys?: string[];
          updated_at?: string;
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "policy_versions_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "policy_versions_drafted_by_fkey";
            columns: ["drafted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "policy_versions_policy_id_fkey";
            columns: ["policy_id"];
            isOneToOne: false;
            referencedRelation: "policies";
            referencedColumns: ["id"];
          },
        ];
      };
      portfolio_items: {
        Row: {
          assessment_submission_id: string | null;
          contribution_award_id: string | null;
          created_at: string;
          id: string;
          learning_submission_id: string | null;
          portfolio_id: string;
          project_id: string | null;
          public_summary: string | null;
          public_title: string;
          sort_order: number;
          source_type: Database["public"]["Enums"]["portfolio_source_type"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          assessment_submission_id?: string | null;
          contribution_award_id?: string | null;
          created_at?: string;
          id?: string;
          learning_submission_id?: string | null;
          portfolio_id: string;
          project_id?: string | null;
          public_summary?: string | null;
          public_title: string;
          sort_order?: number;
          source_type: Database["public"]["Enums"]["portfolio_source_type"];
          updated_at?: string;
        };
        Update: {
          assessment_submission_id?: string | null;
          contribution_award_id?: string | null;
          created_at?: string;
          id?: string;
          learning_submission_id?: string | null;
          portfolio_id?: string;
          project_id?: string | null;
          public_summary?: string | null;
          public_title?: string;
          sort_order?: number;
          source_type?: Database["public"]["Enums"]["portfolio_source_type"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "portfolio_items_assessment_submission_id_fkey";
            columns: ["assessment_submission_id"];
            isOneToOne: false;
            referencedRelation: "assessment_submissions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "portfolio_items_contribution_award_id_fkey";
            columns: ["contribution_award_id"];
            isOneToOne: false;
            referencedRelation: "contribution_awards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "portfolio_items_learning_submission_id_fkey";
            columns: ["learning_submission_id"];
            isOneToOne: false;
            referencedRelation: "learning_submissions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "portfolio_items_portfolio_id_fkey";
            columns: ["portfolio_id"];
            isOneToOne: false;
            referencedRelation: "portfolios";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "portfolio_items_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
        ];
      };
      portfolio_publications: {
        Row: {
          approved_at: string | null;
          approved_by: string | null;
          consent_policy_version_id: string;
          consented_at: string;
          created_at: string;
          end_reason: string | null;
          ended_at: string | null;
          ended_by: string | null;
          id: string;
          portfolio_item_id: string;
          published_at: string | null;
          status: Database["public"]["Enums"]["publication_status"];
        };
        ComputedFields: never;
        Insert: {
          approved_at?: string | null;
          approved_by?: string | null;
          consent_policy_version_id: string;
          consented_at?: string;
          created_at?: string;
          end_reason?: string | null;
          ended_at?: string | null;
          ended_by?: string | null;
          id?: string;
          portfolio_item_id: string;
          published_at?: string | null;
          status?: Database["public"]["Enums"]["publication_status"];
        };
        Update: {
          approved_at?: string | null;
          approved_by?: string | null;
          consent_policy_version_id?: string;
          consented_at?: string;
          created_at?: string;
          end_reason?: string | null;
          ended_at?: string | null;
          ended_by?: string | null;
          id?: string;
          portfolio_item_id?: string;
          published_at?: string | null;
          status?: Database["public"]["Enums"]["publication_status"];
        };
        Relationships: [
          {
            foreignKeyName: "portfolio_publications_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "portfolio_publications_consent_policy_version_id_fkey";
            columns: ["consent_policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "portfolio_publications_ended_by_fkey";
            columns: ["ended_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "portfolio_publications_portfolio_item_id_fkey";
            columns: ["portfolio_item_id"];
            isOneToOne: false;
            referencedRelation: "portfolio_items";
            referencedColumns: ["id"];
          },
        ];
      };
      portfolios: {
        Row: {
          created_at: string;
          headline: string | null;
          id: string;
          public_display_name: string | null;
          public_slug: string | null;
          summary: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          headline?: string | null;
          id?: string;
          public_display_name?: string | null;
          public_slug?: string | null;
          summary?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          headline?: string | null;
          id?: string;
          public_display_name?: string | null;
          public_slug?: string | null;
          summary?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "portfolios_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profile_contact_details: {
        Row: {
          created_at: string;
          personal_email: string | null;
          phone: string | null;
          share_with_pod: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          personal_email?: string | null;
          phone?: string | null;
          share_with_pod?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          personal_email?: string | null;
          phone?: string | null;
          share_with_pod?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profile_contact_details_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          bio: string | null;
          created_at: string;
          display_name: string | null;
          full_name: string;
          id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string | null;
          full_name?: string;
          id: string;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          bio?: string | null;
          created_at?: string;
          display_name?: string | null;
          full_name?: string;
          id?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      project_members: {
        Row: {
          id: string;
          joined_at: string;
          left_at: string | null;
          project_id: string;
          role: Database["public"]["Enums"]["project_member_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          joined_at?: string;
          left_at?: string | null;
          project_id: string;
          role: Database["public"]["Enums"]["project_member_role"];
          user_id: string;
        };
        Update: {
          id?: string;
          joined_at?: string;
          left_at?: string | null;
          project_id?: string;
          role?: Database["public"]["Enums"]["project_member_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_members_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      project_reviews: {
        Row: {
          verification_round: number;
          created_at: string;
          decision: Database["public"]["Enums"]["project_review_decision"];
          id: string;
          notes: string;
          project_id: string;
          repository_confirmed: boolean;
          reviewer_id: string;
        };
        ComputedFields: never;
        Insert: {
          verification_round?: number;
          created_at?: string;
          decision: Database["public"]["Enums"]["project_review_decision"];
          id?: string;
          notes: string;
          project_id: string;
          repository_confirmed?: boolean;
          reviewer_id: string;
        };
        Update: {
          verification_round?: number;
          created_at?: string;
          decision?: Database["public"]["Enums"]["project_review_decision"];
          id?: string;
          notes?: string;
          project_id?: string;
          repository_confirmed?: boolean;
          reviewer_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "project_reviews_project_id_fkey";
            columns: ["project_id"];
            isOneToOne: false;
            referencedRelation: "projects";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "project_reviews_reviewer_id_fkey";
            columns: ["reviewer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      projects: {
        Row: {
          verification_round: number;
          cohort_id: string;
          contributor_docs_url: string | null;
          created_at: string;
          created_by: string;
          id: string;
          license: string | null;
          listed_at: string | null;
          name: string;
          purpose: string | null;
          repository_id: string | null;
          revoked_at: string | null;
          route: Database["public"]["Enums"]["project_route"];
          status: Database["public"]["Enums"]["project_status"];
          updated_at: string;
          verified_at: string | null;
          working_example_url: string | null;
        };
        ComputedFields: never;
        Insert: {
          verification_round?: number;
          cohort_id: string;
          contributor_docs_url?: string | null;
          created_at?: string;
          created_by: string;
          id?: string;
          license?: string | null;
          listed_at?: string | null;
          name: string;
          purpose?: string | null;
          repository_id?: string | null;
          revoked_at?: string | null;
          route: Database["public"]["Enums"]["project_route"];
          status?: Database["public"]["Enums"]["project_status"];
          updated_at?: string;
          verified_at?: string | null;
          working_example_url?: string | null;
        };
        Update: {
          verification_round?: number;
          cohort_id?: string;
          contributor_docs_url?: string | null;
          created_at?: string;
          created_by?: string;
          id?: string;
          license?: string | null;
          listed_at?: string | null;
          name?: string;
          purpose?: string | null;
          repository_id?: string | null;
          revoked_at?: string | null;
          route?: Database["public"]["Enums"]["project_route"];
          status?: Database["public"]["Enums"]["project_status"];
          updated_at?: string;
          verified_at?: string | null;
          working_example_url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "projects_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "projects_repository_id_fkey";
            columns: ["repository_id"];
            isOneToOne: false;
            referencedRelation: "repositories";
            referencedColumns: ["id"];
          },
        ];
      };
      pull_request_coauthors: {
        Row: {
          created_at: string;
          github_user_id: number;
          pull_request_id: string;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          github_user_id: number;
          pull_request_id: string;
          source: string;
        };
        Update: {
          created_at?: string;
          github_user_id?: number;
          pull_request_id?: string;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pull_request_coauthors_pull_request_id_fkey";
            columns: ["pull_request_id"];
            isOneToOne: false;
            referencedRelation: "pull_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      pull_requests: {
        Row: {
          author_github_user_id: number;
          closed_at: string | null;
          created_at: string;
          github_pr_id: number;
          html_url: string;
          id: string;
          last_sync_error: string | null;
          last_synced_at: string | null;
          linked_issue: Json | null;
          linked_issue_number: number | null;
          linked_issue_state: string | null;
          merge_commit_sha: string | null;
          merged_at: string | null;
          number: number;
          repository_id: string;
          state: Database["public"]["Enums"]["pull_request_state"];
          sync_status: Database["public"]["Enums"]["sync_status"];
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          author_github_user_id: number;
          closed_at?: string | null;
          created_at?: string;
          github_pr_id: number;
          html_url: string;
          id?: string;
          last_sync_error?: string | null;
          last_synced_at?: string | null;
          linked_issue?: Json | null;
          linked_issue_number?: number | null;
          linked_issue_state?: string | null;
          merge_commit_sha?: string | null;
          merged_at?: string | null;
          number: number;
          repository_id: string;
          state: Database["public"]["Enums"]["pull_request_state"];
          sync_status?: Database["public"]["Enums"]["sync_status"];
          title: string;
          updated_at?: string;
        };
        Update: {
          author_github_user_id?: number;
          closed_at?: string | null;
          created_at?: string;
          github_pr_id?: number;
          html_url?: string;
          id?: string;
          last_sync_error?: string | null;
          last_synced_at?: string | null;
          linked_issue?: Json | null;
          linked_issue_number?: number | null;
          linked_issue_state?: string | null;
          merge_commit_sha?: string | null;
          merged_at?: string | null;
          number?: number;
          repository_id?: string;
          state?: Database["public"]["Enums"]["pull_request_state"];
          sync_status?: Database["public"]["Enums"]["sync_status"];
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pull_requests_repository_id_fkey";
            columns: ["repository_id"];
            isOneToOne: false;
            referencedRelation: "repositories";
            referencedColumns: ["id"];
          },
        ];
      };
      quotes: {
        Row: {
          approval_request_id: string | null;
          budget_line_id: string;
          created_at: string;
          currency: string;
          id: string;
          line_items: NonNullable<Json>;
          status: Database["public"]["Enums"]["quote_status"];
          submitted_by: string;
          total_amount: number;
          proposal_revision: number | null;
          updated_at: string;
          vendor: string;
        };
        ComputedFields: never;
        Insert: {
          approval_request_id?: string | null;
          budget_line_id: string;
          created_at?: string;
          currency: string;
          id?: string;
          line_items?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["quote_status"];
          submitted_by: string;
          total_amount: number;
          proposal_revision?: number | null;
          updated_at?: string;
          vendor: string;
        };
        Update: {
          approval_request_id?: string | null;
          budget_line_id?: string;
          created_at?: string;
          currency?: string;
          id?: string;
          line_items?: NonNullable<Json>;
          status?: Database["public"]["Enums"]["quote_status"];
          submitted_by?: string;
          total_amount?: number;
          proposal_revision?: number | null;
          updated_at?: string;
          vendor?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quotes_approval_request_id_fkey";
            columns: ["approval_request_id"];
            isOneToOne: false;
            referencedRelation: "approval_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotes_budget_line_id_fkey";
            columns: ["budget_line_id"];
            isOneToOne: false;
            referencedRelation: "budget_lines";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotes_submitted_by_fkey";
            columns: ["submitted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      recognition_periods: {
        Row: {
          approved_by: string | null;
          audience: Database["public"]["Enums"]["recognition_audience"];
          cohort_id: string | null;
          created_at: string;
          drafted_by: string;
          ends_at: string;
          id: string;
          name: string;
          policy_version_id: string | null;
          published_at: string | null;
          published_by: string | null;
          starts_at: string;
          status: Database["public"]["Enums"]["recognition_period_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          approved_by?: string | null;
          audience: Database["public"]["Enums"]["recognition_audience"];
          cohort_id?: string | null;
          created_at?: string;
          drafted_by: string;
          ends_at: string;
          id?: string;
          name: string;
          policy_version_id?: string | null;
          published_at?: string | null;
          published_by?: string | null;
          starts_at: string;
          status?: Database["public"]["Enums"]["recognition_period_status"];
          updated_at?: string;
        };
        Update: {
          approved_by?: string | null;
          audience?: Database["public"]["Enums"]["recognition_audience"];
          cohort_id?: string | null;
          created_at?: string;
          drafted_by?: string;
          ends_at?: string;
          id?: string;
          name?: string;
          policy_version_id?: string | null;
          published_at?: string | null;
          published_by?: string | null;
          starts_at?: string;
          status?: Database["public"]["Enums"]["recognition_period_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recognition_periods_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recognition_periods_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recognition_periods_drafted_by_fkey";
            columns: ["drafted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recognition_periods_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recognition_periods_published_by_fkey";
            columns: ["published_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      recognition_preferences: {
        Row: {
          consent_policy_version_id: string | null;
          consented_at: string | null;
          public_identity_consent: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          consent_policy_version_id?: string | null;
          consented_at?: string | null;
          public_identity_consent?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          consent_policy_version_id?: string | null;
          consented_at?: string | null;
          public_identity_consent?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "recognition_preferences_consent_policy_version_id_fkey";
            columns: ["consent_policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "recognition_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      report_exports: {
        Row: {
          created_at: string;
          id: string;
          report_type: string;
          requested_by: string;
          row_count: number | null;
          scope: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          report_type: string;
          requested_by: string;
          row_count?: number | null;
          scope?: NonNullable<Json>;
        };
        Update: {
          created_at?: string;
          id?: string;
          report_type?: string;
          requested_by?: string;
          row_count?: number | null;
          scope?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "report_exports_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      github_import_requests: {
        Row: {
          cohort_id: string;
          requests: number;
          window_start: string;
        };
        Insert: {
          cohort_id: string;
          requests?: number;
          window_start: string;
        };
        Update: {
          cohort_id?: string;
          requests?: number;
          window_start?: string;
        };
        Relationships: [];
      };
      github_ingestion_requests: {
        Row: {
          requests: number;
          user_id: string;
          window_start: string;
        };
        Insert: {
          requests?: number;
          user_id: string;
          window_start: string;
        };
        Update: {
          requests?: number;
          user_id?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      repositories: {
        Row: {
          created_at: string;
          full_name: string;
          github_repo_id: number;
          html_url: string;
          id: string;
          is_archived: boolean;
          is_public: boolean;
          is_deleted: boolean;
          last_sync_error: string | null;
          last_synced_at: string | null;
          sync_status: Database["public"]["Enums"]["sync_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          full_name: string;
          github_repo_id: number;
          html_url: string;
          id?: string;
          is_archived?: boolean;
          is_public?: boolean;
          is_deleted?: boolean;
          last_sync_error?: string | null;
          last_synced_at?: string | null;
          sync_status?: Database["public"]["Enums"]["sync_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          full_name?: string;
          github_repo_id?: number;
          html_url?: string;
          id?: string;
          is_archived?: boolean;
          is_public?: boolean;
          is_deleted?: boolean;
          last_sync_error?: string | null;
          last_synced_at?: string | null;
          sync_status?: Database["public"]["Enums"]["sync_status"];
          updated_at?: string;
        };
        Relationships: [];
      };
      repository_classifications: {
        Row: {
          category: Database["public"]["Enums"]["repository_category"];
          created_at: string;
          decided_by: string;
          effective_period: unknown;
          end_reason: string | null;
          ended_by: string | null;
          id: string;
          is_revocation: boolean;
          policy_version_id: string | null;
          reason: string;
          repository_id: string;
        };
        ComputedFields: never;
        Insert: {
          category: Database["public"]["Enums"]["repository_category"];
          created_at?: string;
          decided_by: string;
          effective_period: unknown;
          end_reason?: string | null;
          ended_by?: string | null;
          id?: string;
          is_revocation?: boolean;
          policy_version_id?: string | null;
          reason: string;
          repository_id: string;
        };
        Update: {
          category?: Database["public"]["Enums"]["repository_category"];
          created_at?: string;
          decided_by?: string;
          effective_period?: unknown;
          end_reason?: string | null;
          ended_by?: string | null;
          id?: string;
          is_revocation?: boolean;
          policy_version_id?: string | null;
          reason?: string;
          repository_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "repository_classifications_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "repository_classifications_ended_by_fkey";
            columns: ["ended_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "repository_classifications_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "repository_classifications_repository_id_fkey";
            columns: ["repository_id"];
            isOneToOne: false;
            referencedRelation: "repositories";
            referencedColumns: ["id"];
          },
        ];
      };
      reward_items: {
        Row: {
          created_at: string;
          created_by: string | null;
          description: string | null;
          id: string;
          kind: Database["public"]["Enums"]["reward_kind"];
          name: string;
          offer_terms_id: string | null;
          provider_confirmed_at: string | null;
          provider_confirmed_by: string | null;
          status: Database["public"]["Enums"]["reward_item_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["reward_kind"];
          name: string;
          offer_terms_id?: string | null;
          provider_confirmed_at?: string | null;
          provider_confirmed_by?: string | null;
          status?: Database["public"]["Enums"]["reward_item_status"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          description?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["reward_kind"];
          name?: string;
          offer_terms_id?: string | null;
          provider_confirmed_at?: string | null;
          provider_confirmed_by?: string | null;
          status?: Database["public"]["Enums"]["reward_item_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reward_items_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_items_offer_terms_id_fkey";
            columns: ["offer_terms_id"];
            isOneToOne: false;
            referencedRelation: "reward_offer_terms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_items_provider_confirmed_by_fkey";
            columns: ["provider_confirmed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reward_offer_terms: {
        Row: {
          benefit_item_id: string | null;
          approved_at: string | null;
          approved_by: string | null;
          cancellation_terms: string;
          collection_window: string;
          created_at: string;
          drafted_by: string;
          exchange_rules: string;
          hold_duration: string;
          id: string;
          status: Database["public"]["Enums"]["offer_terms_status"];
          version_number: number;
        };
        ComputedFields: never;
        Insert: {
          benefit_item_id?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          cancellation_terms: string;
          collection_window: string;
          created_at?: string;
          drafted_by: string;
          exchange_rules: string;
          hold_duration: string;
          id?: string;
          status?: Database["public"]["Enums"]["offer_terms_status"];
          version_number: number;
        };
        Update: {
          benefit_item_id?: string | null;
          approved_at?: string | null;
          approved_by?: string | null;
          cancellation_terms?: string;
          collection_window?: string;
          created_at?: string;
          drafted_by?: string;
          exchange_rules?: string;
          hold_duration?: string;
          id?: string;
          status?: Database["public"]["Enums"]["offer_terms_status"];
          version_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "reward_offer_terms_benefit_item_id_fkey";
            columns: ["benefit_item_id"];
            isOneToOne: false;
            referencedRelation: "reward_items";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_offer_terms_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_offer_terms_drafted_by_fkey";
            columns: ["drafted_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      reward_reservations: {
        Row: {
          close_reason: string | null;
          closed_at: string | null;
          created_at: string;
          expires_at: string;
          fulfilled_at: string | null;
          fulfilled_by: string | null;
          fulfilled_variant_id: string | null;
          id: string;
          member_acknowledged_at: string | null;
          offer_terms_id: string;
          ready_at: string | null;
          refund_transaction_id: string | null;
          refunded_by: string | null;
          request_id: string;
          status: Database["public"]["Enums"]["reservation_status"];
          substitute_agreed_at: string | null;
          substitute_consent_version: number;
          substitute_variant_id: string | null;
          terms_snapshot: NonNullable<Json>;
          unit_disposition: string | null;
          updated_at: string;
          user_id: string;
          variant_id: string;
          vc_price: number;
          verification_note: string | null;
          wallet_id: string;
        };
        ComputedFields: never;
        Insert: {
          close_reason?: string | null;
          closed_at?: string | null;
          created_at?: string;
          expires_at: string;
          fulfilled_at?: string | null;
          fulfilled_by?: string | null;
          fulfilled_variant_id?: string | null;
          id?: string;
          member_acknowledged_at?: string | null;
          offer_terms_id: string;
          ready_at?: string | null;
          refund_transaction_id?: string | null;
          refunded_by?: string | null;
          request_id: string;
          status?: Database["public"]["Enums"]["reservation_status"];
          substitute_agreed_at?: string | null;
          substitute_consent_version?: number;
          substitute_variant_id?: string | null;
          terms_snapshot: NonNullable<Json>;
          unit_disposition?: string | null;
          updated_at?: string;
          user_id: string;
          variant_id: string;
          vc_price: number;
          verification_note?: string | null;
          wallet_id: string;
        };
        Update: {
          close_reason?: string | null;
          closed_at?: string | null;
          created_at?: string;
          expires_at?: string;
          fulfilled_at?: string | null;
          fulfilled_by?: string | null;
          fulfilled_variant_id?: string | null;
          id?: string;
          member_acknowledged_at?: string | null;
          offer_terms_id?: string;
          ready_at?: string | null;
          refund_transaction_id?: string | null;
          refunded_by?: string | null;
          request_id?: string;
          status?: Database["public"]["Enums"]["reservation_status"];
          substitute_agreed_at?: string | null;
          substitute_consent_version?: number;
          substitute_variant_id?: string | null;
          terms_snapshot?: NonNullable<Json>;
          unit_disposition?: string | null;
          updated_at?: string;
          user_id?: string;
          variant_id?: string;
          vc_price?: number;
          verification_note?: string | null;
          wallet_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "reward_reservations_fulfilled_by_fkey";
            columns: ["fulfilled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_reservations_fulfilled_variant_id_fkey";
            columns: ["fulfilled_variant_id"];
            isOneToOne: false;
            referencedRelation: "reward_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_reservations_offer_terms_id_fkey";
            columns: ["offer_terms_id"];
            isOneToOne: false;
            referencedRelation: "reward_offer_terms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_reservations_refund_transaction_id_fkey";
            columns: ["refund_transaction_id"];
            isOneToOne: true;
            referencedRelation: "vc_transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_reservations_refunded_by_fkey";
            columns: ["refunded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_reservations_substitute_variant_id_fkey";
            columns: ["substitute_variant_id"];
            isOneToOne: false;
            referencedRelation: "reward_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_reservations_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_reservations_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "reward_variants";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "reward_reservations_wallet_id_fkey";
            columns: ["wallet_id"];
            isOneToOne: false;
            referencedRelation: "wallet_balances";
            referencedColumns: ["wallet_id"];
          },
          {
            foreignKeyName: "reward_reservations_wallet_id_fkey";
            columns: ["wallet_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["id"];
          },
        ];
      };
      reward_variants: {
        Row: {
          available_qty: number | null;
          created_at: string;
          fulfilled_qty: number;
          id: string;
          item_id: string;
          label: string;
          quarantined_qty: number;
          received_qty: number;
          reconciliation_blocked: boolean;
          reserved_qty: number;
          sku: string;
          status: Database["public"]["Enums"]["reward_variant_status"];
          updated_at: string;
          vc_price: number | null;
        };
        ComputedFields: never;
        Insert: {
          available_qty?: never;
          created_at?: string;
          fulfilled_qty?: number;
          id?: string;
          item_id: string;
          label: string;
          quarantined_qty?: number;
          received_qty?: number;
          reconciliation_blocked?: boolean;
          reserved_qty?: number;
          sku: string;
          status?: Database["public"]["Enums"]["reward_variant_status"];
          updated_at?: string;
          vc_price?: number | null;
        };
        Update: {
          available_qty?: never;
          created_at?: string;
          fulfilled_qty?: number;
          id?: string;
          item_id?: string;
          label?: string;
          quarantined_qty?: number;
          received_qty?: number;
          reconciliation_blocked?: boolean;
          reserved_qty?: number;
          sku?: string;
          status?: Database["public"]["Enums"]["reward_variant_status"];
          updated_at?: string;
          vc_price?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "reward_variants_item_id_fkey";
            columns: ["item_id"];
            isOneToOne: false;
            referencedRelation: "reward_items";
            referencedColumns: ["id"];
          },
        ];
      };
      role_grants: {
        Row: {
          created_at: string;
          decided_at: string | null;
          decided_by: string | null;
          decision_reason: string | null;
          id: string;
          is_senior: boolean;
          reason: string;
          requested_by: string;
          revoke_reason: string | null;
          revoked_at: string | null;
          revoked_by: string | null;
          role: Database["public"]["Enums"]["app_role"];
          scope_id: string | null;
          scope_type: Database["public"]["Enums"]["grant_scope_type"];
          status: Database["public"]["Enums"]["role_grant_status"];
          updated_at: string;
          user_id: string;
          valid_from: string;
          valid_until: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          id?: string;
          is_senior?: boolean;
          reason: string;
          requested_by: string;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role: Database["public"]["Enums"]["app_role"];
          scope_id?: string | null;
          scope_type: Database["public"]["Enums"]["grant_scope_type"];
          status?: Database["public"]["Enums"]["role_grant_status"];
          updated_at?: string;
          user_id: string;
          valid_from?: string;
          valid_until?: string | null;
        };
        Update: {
          created_at?: string;
          decided_at?: string | null;
          decided_by?: string | null;
          decision_reason?: string | null;
          id?: string;
          is_senior?: boolean;
          reason?: string;
          requested_by?: string;
          revoke_reason?: string | null;
          revoked_at?: string | null;
          revoked_by?: string | null;
          role?: Database["public"]["Enums"]["app_role"];
          scope_id?: string | null;
          scope_type?: Database["public"]["Enums"]["grant_scope_type"];
          status?: Database["public"]["Enums"]["role_grant_status"];
          updated_at?: string;
          user_id?: string;
          valid_from?: string;
          valid_until?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "role_grants_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "role_grants_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "role_grants_revoked_by_fkey";
            columns: ["revoked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "role_grants_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      session_attendance: {
        Row: {
          id: string;
          membership_id: string;
          recorded_at: string;
          recorded_by: string;
          session_id: string;
          status: Database["public"]["Enums"]["attendance_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: string;
          membership_id: string;
          recorded_at?: string;
          recorded_by: string;
          session_id: string;
          status: Database["public"]["Enums"]["attendance_status"];
          updated_at?: string;
        };
        Update: {
          id?: string;
          membership_id?: string;
          recorded_at?: string;
          recorded_by?: string;
          session_id?: string;
          status?: Database["public"]["Enums"]["attendance_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_attendance_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_attendance_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_attendance_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      session_logistics: {
        Row: {
          accessibility_notes: string | null;
          av_requirements: string | null;
          backup_practical: string | null;
          created_at: string;
          payment_notes: string | null;
          session_id: string;
          speaker_contact: string | null;
          travel_notes: string | null;
          updated_at: string;
          updated_by: string | null;
          venue_details: string | null;
        };
        ComputedFields: never;
        Insert: {
          accessibility_notes?: string | null;
          av_requirements?: string | null;
          backup_practical?: string | null;
          created_at?: string;
          payment_notes?: string | null;
          session_id: string;
          speaker_contact?: string | null;
          travel_notes?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          venue_details?: string | null;
        };
        Update: {
          accessibility_notes?: string | null;
          av_requirements?: string | null;
          backup_practical?: string | null;
          created_at?: string;
          payment_notes?: string | null;
          session_id?: string;
          speaker_contact?: string | null;
          travel_notes?: string | null;
          updated_at?: string;
          updated_by?: string | null;
          venue_details?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "session_logistics_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: true;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_logistics_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      session_resources: {
        Row: {
          audience: Database["public"]["Enums"]["content_audience"];
          created_at: string;
          created_by: string | null;
          id: string;
          is_recording: boolean;
          published_at: string | null;
          recording_consent_confirmed_by: string | null;
          session_id: string;
          storage_path: string | null;
          title: string;
          url: string | null;
        };
        ComputedFields: never;
        Insert: {
          audience?: Database["public"]["Enums"]["content_audience"];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_recording?: boolean;
          published_at?: string | null;
          recording_consent_confirmed_by?: string | null;
          session_id: string;
          storage_path?: string | null;
          title: string;
          url?: string | null;
        };
        Update: {
          audience?: Database["public"]["Enums"]["content_audience"];
          created_at?: string;
          created_by?: string | null;
          id?: string;
          is_recording?: boolean;
          published_at?: string | null;
          recording_consent_confirmed_by?: string | null;
          session_id?: string;
          storage_path?: string | null;
          title?: string;
          url?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "session_resources_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_resources_recording_consent_confirmed_by_fkey";
            columns: ["recording_consent_confirmed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_resources_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      session_speakers: {
        Row: {
          confirmed_at: string | null;
          confirmed_by: string | null;
          created_at: string;
          display_name: string;
          id: string;
          is_backup: boolean;
          kind: Database["public"]["Enums"]["speaker_kind"];
          public_bio: string | null;
          session_id: string;
          status: Database["public"]["Enums"]["speaker_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          created_at?: string;
          display_name: string;
          id?: string;
          is_backup?: boolean;
          kind: Database["public"]["Enums"]["speaker_kind"];
          public_bio?: string | null;
          session_id: string;
          status?: Database["public"]["Enums"]["speaker_status"];
          updated_at?: string;
        };
        Update: {
          confirmed_at?: string | null;
          confirmed_by?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          is_backup?: boolean;
          kind?: Database["public"]["Enums"]["speaker_kind"];
          public_bio?: string | null;
          session_id?: string;
          status?: Database["public"]["Enums"]["speaker_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "session_speakers_confirmed_by_fkey";
            columns: ["confirmed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "session_speakers_session_id_fkey";
            columns: ["session_id"];
            isOneToOne: false;
            referencedRelation: "sessions";
            referencedColumns: ["id"];
          },
        ];
      };
      sessions: {
        Row: {
          async_alternative_url: string | null;
          audience: Database["public"]["Enums"]["content_audience"];
          change_reason: string | null;
          code: string;
          cohort_id: string;
          created_at: string;
          created_by: string | null;
          day_number: number;
          id: string;
          location_label: string | null;
          objectives: string | null;
          published_at: string | null;
          scheduled_end: string | null;
          scheduled_start: string | null;
          sequence: number;
          status: Database["public"]["Enums"]["session_status"];
          title: string;
          track_id: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          async_alternative_url?: string | null;
          audience?: Database["public"]["Enums"]["content_audience"];
          change_reason?: string | null;
          code: string;
          cohort_id: string;
          created_at?: string;
          created_by?: string | null;
          day_number: number;
          id?: string;
          location_label?: string | null;
          objectives?: string | null;
          published_at?: string | null;
          scheduled_end?: string | null;
          scheduled_start?: string | null;
          sequence: number;
          status?: Database["public"]["Enums"]["session_status"];
          title: string;
          track_id?: string | null;
          updated_at?: string;
        };
        Update: {
          async_alternative_url?: string | null;
          audience?: Database["public"]["Enums"]["content_audience"];
          change_reason?: string | null;
          code?: string;
          cohort_id?: string;
          created_at?: string;
          created_by?: string | null;
          day_number?: number;
          id?: string;
          location_label?: string | null;
          objectives?: string | null;
          published_at?: string | null;
          scheduled_end?: string | null;
          scheduled_start?: string | null;
          sequence?: number;
          status?: Database["public"]["Enums"]["session_status"];
          title?: string;
          track_id?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "sessions_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sessions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "sessions_day_fkey";
            columns: ["cohort_id", "day_number"];
            isOneToOne: false;
            referencedRelation: "cohort_days";
            referencedColumns: ["cohort_id", "day_number"];
          },
          {
            foreignKeyName: "sessions_track_fkey";
            columns: ["cohort_id", "track_id"];
            isOneToOne: false;
            referencedRelation: "cohort_tracks";
            referencedColumns: ["cohort_id", "track_id"];
          },
          {
            foreignKeyName: "sessions_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_adjustments: {
        Row: {
          adjustment_type: Database["public"]["Enums"]["stock_adjustment_type"];
          approval_request_id: string | null;
          check_notes: string | null;
          checked_at: string | null;
          checked_by: string | null;
          count_id: string | null;
          id: string;
          quantity: number;
          reason: string;
          requested_at: string;
          requested_by: string;
          status: Database["public"]["Enums"]["adjustment_status"];
          stock_snapshot: Json | null;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          adjustment_type: Database["public"]["Enums"]["stock_adjustment_type"];
          approval_request_id?: string | null;
          check_notes?: string | null;
          checked_at?: string | null;
          checked_by?: string | null;
          count_id?: string | null;
          id?: string;
          quantity: number;
          reason: string;
          requested_at?: string;
          requested_by: string;
          status?: Database["public"]["Enums"]["adjustment_status"];
          stock_snapshot?: Json | null;
          variant_id: string;
        };
        Update: {
          adjustment_type?: Database["public"]["Enums"]["stock_adjustment_type"];
          approval_request_id?: string | null;
          check_notes?: string | null;
          checked_at?: string | null;
          checked_by?: string | null;
          count_id?: string | null;
          id?: string;
          quantity?: number;
          reason?: string;
          requested_at?: string;
          requested_by?: string;
          status?: Database["public"]["Enums"]["adjustment_status"];
          stock_snapshot?: Json | null;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_adjustments_approval_request_id_fkey";
            columns: ["approval_request_id"];
            isOneToOne: true;
            referencedRelation: "approval_requests";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_adjustments_checked_by_fkey";
            columns: ["checked_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_adjustments_count_id_fkey";
            columns: ["count_id"];
            isOneToOne: false;
            referencedRelation: "inventory_counts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_adjustments_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_adjustments_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "reward_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      stock_movements: {
        Row: {
          actor_id: string | null;
          adjustment_id: string | null;
          created_at: string;
          id: number;
          movement: Database["public"]["Enums"]["stock_movement_type"];
          quantity: number;
          receipt_id: string | null;
          reservation_id: string | null;
          variant_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          adjustment_id?: string | null;
          created_at?: string;
          id?: never;
          movement: Database["public"]["Enums"]["stock_movement_type"];
          quantity: number;
          receipt_id?: string | null;
          reservation_id?: string | null;
          variant_id: string;
        };
        Update: {
          actor_id?: string | null;
          adjustment_id?: string | null;
          created_at?: string;
          id?: never;
          movement?: Database["public"]["Enums"]["stock_movement_type"];
          quantity?: number;
          receipt_id?: string | null;
          reservation_id?: string | null;
          variant_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "stock_movements_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_adjustment_id_fkey";
            columns: ["adjustment_id"];
            isOneToOne: false;
            referencedRelation: "stock_adjustments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_receipt_id_fkey";
            columns: ["receipt_id"];
            isOneToOne: false;
            referencedRelation: "inventory_receipts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_reservation_id_fkey";
            columns: ["reservation_id"];
            isOneToOne: false;
            referencedRelation: "reward_reservations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "stock_movements_variant_id_fkey";
            columns: ["variant_id"];
            isOneToOne: false;
            referencedRelation: "reward_variants";
            referencedColumns: ["id"];
          },
        ];
      };
      support_case_assignments: {
        Row: {
          assigned_at: string;
          assigned_by: string;
          assignee_id: string;
          case_id: string;
          end_reason: string | null;
          ended_at: string | null;
          id: string;
          reason: string;
        };
        ComputedFields: never;
        Insert: {
          assigned_at?: string;
          assigned_by: string;
          assignee_id: string;
          case_id: string;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          reason: string;
        };
        Update: {
          assigned_at?: string;
          assigned_by?: string;
          assignee_id?: string;
          case_id?: string;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          reason?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_case_assignments_assigned_by_fkey";
            columns: ["assigned_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_case_assignments_assignee_id_fkey";
            columns: ["assignee_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_case_assignments_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "support_cases";
            referencedColumns: ["id"];
          },
        ];
      };
      support_case_details: {
        Row: {
          case_id: string;
          contact_preference: string | null;
          created_at: string;
          description: string | null;
          summary: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          case_id: string;
          contact_preference?: string | null;
          created_at?: string;
          description?: string | null;
          summary: string;
          updated_at?: string;
        };
        Update: {
          case_id?: string;
          contact_preference?: string | null;
          created_at?: string;
          description?: string | null;
          summary?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_case_details_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: true;
            referencedRelation: "support_cases";
            referencedColumns: ["id"];
          },
        ];
      };
      support_case_notes: {
        Row: {
          author_id: string;
          body: string;
          case_id: string;
          created_at: string;
          id: string;
          visibility: Database["public"]["Enums"]["case_note_visibility"];
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          body: string;
          case_id: string;
          created_at?: string;
          id?: string;
          visibility?: Database["public"]["Enums"]["case_note_visibility"];
        };
        Update: {
          author_id?: string;
          body?: string;
          case_id?: string;
          created_at?: string;
          id?: string;
          visibility?: Database["public"]["Enums"]["case_note_visibility"];
        };
        Relationships: [
          {
            foreignKeyName: "support_case_notes_author_id_fkey";
            columns: ["author_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_case_notes_case_id_fkey";
            columns: ["case_id"];
            isOneToOne: false;
            referencedRelation: "support_cases";
            referencedColumns: ["id"];
          },
        ];
      };
      support_cases: {
        Row: {
          closed_at: string | null;
          cohort_id: string | null;
          created_at: string;
          id: string;
          kind: Database["public"]["Enums"]["support_case_kind"];
          membership_id: string | null;
          outcome: string | null;
          requester_id: string;
          status: Database["public"]["Enums"]["support_case_status"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string | null;
          cohort_id?: string | null;
          created_at?: string;
          id?: string;
          kind: Database["public"]["Enums"]["support_case_kind"];
          membership_id?: string | null;
          outcome?: string | null;
          requester_id: string;
          status?: Database["public"]["Enums"]["support_case_status"];
          updated_at?: string;
        };
        Update: {
          closed_at?: string | null;
          cohort_id?: string | null;
          created_at?: string;
          id?: string;
          kind?: Database["public"]["Enums"]["support_case_kind"];
          membership_id?: string | null;
          outcome?: string | null;
          requester_id?: string;
          status?: Database["public"]["Enums"]["support_case_status"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "support_cases_cohort_id_fkey";
            columns: ["cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohorts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_cases_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "support_cases_requester_id_fkey";
            columns: ["requester_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      system_setting_revisions: {
        Row: {
          changed_by: string | null;
          created_at: string;
          id: string;
          new_value: NonNullable<Json>;
          previous_value: Json | null;
          setting_key: string;
        };
        ComputedFields: never;
        Insert: {
          changed_by?: string | null;
          created_at?: string;
          id?: string;
          new_value: NonNullable<Json>;
          previous_value?: Json | null;
          setting_key: string;
        };
        Update: {
          changed_by?: string | null;
          created_at?: string;
          id?: string;
          new_value?: NonNullable<Json>;
          previous_value?: Json | null;
          setting_key?: string;
        };
        Relationships: [
          {
            foreignKeyName: "system_setting_revisions_changed_by_fkey";
            columns: ["changed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "system_setting_revisions_setting_key_fkey";
            columns: ["setting_key"];
            isOneToOne: false;
            referencedRelation: "system_settings";
            referencedColumns: ["key"];
          },
        ];
      };
      system_settings: {
        Row: {
          description: string | null;
          key: string;
          updated_at: string;
          updated_by: string | null;
          value: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          description?: string | null;
          key: string;
          updated_at?: string;
          updated_by?: string | null;
          value: NonNullable<Json>;
        };
        Update: {
          description?: string | null;
          key?: string;
          updated_at?: string;
          updated_by?: string | null;
          value?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "system_settings_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      track_placements: {
        Row: {
          cohort_id: string;
          cohort_track_id: string;
          created_at: string;
          decided_by: string;
          decision_reason: string;
          end_reason: string | null;
          ended_at: string | null;
          id: string;
          membership_id: string;
          previous_placement_id: string | null;
          readiness_summary: string | null;
          started_at: string;
          status: Database["public"]["Enums"]["placement_status"];
        };
        ComputedFields: never;
        Insert: {
          cohort_id: string;
          cohort_track_id: string;
          created_at?: string;
          decided_by: string;
          decision_reason: string;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          membership_id: string;
          previous_placement_id?: string | null;
          readiness_summary?: string | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["placement_status"];
        };
        Update: {
          cohort_id?: string;
          cohort_track_id?: string;
          created_at?: string;
          decided_by?: string;
          decision_reason?: string;
          end_reason?: string | null;
          ended_at?: string | null;
          id?: string;
          membership_id?: string;
          previous_placement_id?: string | null;
          readiness_summary?: string | null;
          started_at?: string;
          status?: Database["public"]["Enums"]["placement_status"];
        };
        Relationships: [
          {
            foreignKeyName: "track_placements_cohort_track_fkey";
            columns: ["cohort_track_id", "cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohort_tracks";
            referencedColumns: ["id", "cohort_id"];
          },
          {
            foreignKeyName: "track_placements_decided_by_fkey";
            columns: ["decided_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "track_placements_membership_fkey";
            columns: ["membership_id", "cohort_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id", "cohort_id"];
          },
          {
            foreignKeyName: "track_placements_previous_placement_id_fkey";
            columns: ["previous_placement_id"];
            isOneToOne: false;
            referencedRelation: "track_placements";
            referencedColumns: ["id"];
          },
        ];
      };
      track_preferences: {
        Row: {
          created_at: string;
          id: string;
          membership_id: string;
          preference_rank: number;
          track_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          membership_id: string;
          preference_rank: number;
          track_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          membership_id?: string;
          preference_rank?: number;
          track_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "track_preferences_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "track_preferences_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      track_trials: {
        Row: {
          created_at: string;
          evidence_url: string | null;
          id: string;
          membership_id: string;
          notes: string | null;
          submitted_at: string;
          track_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          evidence_url?: string | null;
          id?: string;
          membership_id: string;
          notes?: string | null;
          submitted_at?: string;
          track_id: string;
        };
        Update: {
          created_at?: string;
          evidence_url?: string | null;
          id?: string;
          membership_id?: string;
          notes?: string | null;
          submitted_at?: string;
          track_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "track_trials_membership_id_fkey";
            columns: ["membership_id"];
            isOneToOne: false;
            referencedRelation: "cohort_memberships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "track_trials_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      tracks: {
        Row: {
          code: string;
          created_at: string;
          id: string;
          is_active: boolean;
          name: string;
          sort_order: number;
          summary: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name: string;
          sort_order?: number;
          summary?: string | null;
          updated_at?: string;
        };
        Update: {
          code?: string;
          created_at?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          sort_order?: number;
          summary?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      vc_holds: {
        Row: {
          amount: number;
          closed_at: string | null;
          created_at: string;
          debit_transaction_id: string | null;
          id: string;
          reservation_id: string;
          status: Database["public"]["Enums"]["hold_status"];
          wallet_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          closed_at?: string | null;
          created_at?: string;
          debit_transaction_id?: string | null;
          id?: string;
          reservation_id: string;
          status?: Database["public"]["Enums"]["hold_status"];
          wallet_id: string;
        };
        Update: {
          amount?: number;
          closed_at?: string | null;
          created_at?: string;
          debit_transaction_id?: string | null;
          id?: string;
          reservation_id?: string;
          status?: Database["public"]["Enums"]["hold_status"];
          wallet_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "vc_holds_debit_transaction_id_fkey";
            columns: ["debit_transaction_id"];
            isOneToOne: true;
            referencedRelation: "vc_transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vc_holds_reservation_id_fkey";
            columns: ["reservation_id"];
            isOneToOne: true;
            referencedRelation: "reward_reservations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vc_holds_wallet_id_fkey";
            columns: ["wallet_id"];
            isOneToOne: false;
            referencedRelation: "wallet_balances";
            referencedColumns: ["wallet_id"];
          },
          {
            foreignKeyName: "vc_holds_wallet_id_fkey";
            columns: ["wallet_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["id"];
          },
        ];
      };
      vc_transactions: {
        Row: {
          amount: number;
          award_id: string | null;
          correction_id: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: Database["public"]["Enums"]["vc_transaction_kind"];
          policy_version_id: string | null;
          reason: string | null;
          reservation_id: string | null;
          reverses_transaction_id: string | null;
          wallet_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          award_id?: string | null;
          correction_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["vc_transaction_kind"];
          policy_version_id?: string | null;
          reason?: string | null;
          reservation_id?: string | null;
          reverses_transaction_id?: string | null;
          wallet_id: string;
        };
        Update: {
          amount?: number;
          award_id?: string | null;
          correction_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["vc_transaction_kind"];
          policy_version_id?: string | null;
          reason?: string | null;
          reservation_id?: string | null;
          reverses_transaction_id?: string | null;
          wallet_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "vc_transactions_award_id_fkey";
            columns: ["award_id"];
            isOneToOne: false;
            referencedRelation: "contribution_awards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vc_transactions_correction_id_fkey";
            columns: ["correction_id"];
            isOneToOne: false;
            referencedRelation: "award_corrections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vc_transactions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vc_transactions_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vc_transactions_reservation_id_fkey";
            columns: ["reservation_id"];
            isOneToOne: false;
            referencedRelation: "reward_reservations";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vc_transactions_reverses_transaction_id_fkey";
            columns: ["reverses_transaction_id"];
            isOneToOne: true;
            referencedRelation: "vc_transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "vc_transactions_wallet_id_fkey";
            columns: ["wallet_id"];
            isOneToOne: false;
            referencedRelation: "wallet_balances";
            referencedColumns: ["wallet_id"];
          },
          {
            foreignKeyName: "vc_transactions_wallet_id_fkey";
            columns: ["wallet_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["id"];
          },
        ];
      };
      wallets: {
        Row: {
          created_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      xp_transactions: {
        Row: {
          amount: number;
          award_id: string | null;
          correction_id: string | null;
          created_at: string;
          created_by: string | null;
          id: string;
          kind: Database["public"]["Enums"]["xp_transaction_kind"];
          policy_version_id: string | null;
          reason: string | null;
          reverses_transaction_id: string | null;
          wallet_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          award_id?: string | null;
          correction_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind: Database["public"]["Enums"]["xp_transaction_kind"];
          policy_version_id?: string | null;
          reason?: string | null;
          reverses_transaction_id?: string | null;
          wallet_id: string;
        };
        Update: {
          amount?: number;
          award_id?: string | null;
          correction_id?: string | null;
          created_at?: string;
          created_by?: string | null;
          id?: string;
          kind?: Database["public"]["Enums"]["xp_transaction_kind"];
          policy_version_id?: string | null;
          reason?: string | null;
          reverses_transaction_id?: string | null;
          wallet_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "xp_transactions_award_id_fkey";
            columns: ["award_id"];
            isOneToOne: false;
            referencedRelation: "contribution_awards";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "xp_transactions_correction_id_fkey";
            columns: ["correction_id"];
            isOneToOne: false;
            referencedRelation: "award_corrections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "xp_transactions_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "xp_transactions_policy_version_id_fkey";
            columns: ["policy_version_id"];
            isOneToOne: false;
            referencedRelation: "policy_versions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "xp_transactions_reverses_transaction_id_fkey";
            columns: ["reverses_transaction_id"];
            isOneToOne: true;
            referencedRelation: "xp_transactions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "xp_transactions_wallet_id_fkey";
            columns: ["wallet_id"];
            isOneToOne: false;
            referencedRelation: "wallet_balances";
            referencedColumns: ["wallet_id"];
          },
          {
            foreignKeyName: "xp_transactions_wallet_id_fkey";
            columns: ["wallet_id"];
            isOneToOne: false;
            referencedRelation: "wallets";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      wallet_balances: {
        Row: {
          user_id: string;
          vc_available: number | null;
          vc_held: number | null;
          vc_posted: number | null;
          wallet_id: string;
          xp_total: number | null;
        };
        ComputedFields: never;
        Insert: {
          user_id?: string | null;
          vc_available?: never;
          vc_held?: never;
          vc_posted?: never;
          wallet_id?: string | null;
          xp_total?: never;
        };
        Update: {
          user_id?: string | null;
          vc_available?: never;
          vc_held?: never;
          vc_posted?: never;
          wallet_id?: string | null;
          xp_total?: never;
        };
        Relationships: [
          {
            foreignKeyName: "wallets_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      assign_assessment_evaluator: {
        Args: { p_evaluator_id: string; p_submission_id: string };
        Returns: string;
      };
      end_assessment_evaluator: {
        Args: {
          p_assignment_id: string;
          p_reason: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      get_original_reservation_stock_suspension: {
        Args: { p_reservation_id: string };
        Returns: boolean;
      };
      get_procurement_current_reviews: {
        Args: { p_budget: string; p_requests: string[] };
        Returns: string[];
      };
      get_reservation_stock_suspension: {
        Args: { p_reservation_id: string };
        Returns: boolean;
      };
      reserve_github_import_slot: {
        Args: {
          p_cohort_id: string;
          p_limit?: number;
          p_window_minutes?: number;
        };
        Returns: boolean;
      };
      execute_github_repository_import: {
        Args: { p_job_id: string };
        Returns: Json;
      };
      reserve_github_ingestion_slot: {
        Args: {
          p_actor: string;
          p_limit?: number;
          p_window_minutes?: number;
        };
        Returns: boolean;
      };
      record_github_evidence: {
        Args: { p_pull_request: Json; p_repository: Json };
        Returns: {
          pull_request_id: string;
          repository_id: string;
        }[];
      };
      my_claim_decisions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          decision_id: string;
          claim_id: string;
          decision: Database["public"]["Enums"]["claim_decision"];
          tier: Database["public"]["Enums"]["contribution_tier"] | null;
          safe_explanation: string;
          decided_at: string;
          filing_deadline: string | null;
          appeal_id: string | null;
          appeal_status: Database["public"]["Enums"]["appeal_status"] | null;
          can_appeal: boolean;
        }[];
      };
      submit_contribution_appeal: {
        Args: {
          p_claim_decision_id: string;
          p_grounds: string;
          p_additional_evidence?: string;
        };
        Returns: string;
      };
      list_assessment_evaluators: {
        Args: { p_name?: string; p_submission_id: string };
        Returns: {
          display_name: string;
          evaluator_id: string;
        }[];
      };
      list_dispatchable_pods: {
        Args: { p_cohort_id?: string | null };
        Returns: {
          cohort_id: string;
          id: string;
          name: string;
          track_id: string;
        }[];
      };
      reconcile_stock_count: {
        Args: { p_count_id: string; p_notes: string };
        Returns: undefined;
      };

      request_stock_adjustment: {
        Args: {
          p_count_id?: string;
          p_expected_snapshot: Json;
          p_kind: Database["public"]["Enums"]["stock_adjustment_type"];
          p_quantity: number;
          p_reason: string;
          p_request_id: string;
          p_variant_id: string;
        };
        Returns: string;
      };

      record_procurement_spending: {
        Args: {
          p_amount: string;
          p_budget: string;
          p_id: string;
          p_invoice: string | null;
          p_kind: Database["public"]["Enums"]["expenditure_kind"];
          p_source: string;
        };
        Returns: string;
      };
      record_stock_count: {
        Args: {
          p_expected_snapshot: Json;
          p_observed: number;
          p_reason: string;
          p_request_id: string;
          p_supersedes_id?: string;
          p_variant_id: string;
        };
        Returns: string;
      };

      get_inventory_item_totals: {
        Args: { p_item_id: string };
        Returns: {
          available: string;
          fulfilled: string;
          quarantined: string;
          received: string;
          reserved: string;
        }[];
      };
      rollover_future_benefit_terms: {
        Args: {
          p_item_id: string;
          p_previous_terms_id: string;
          p_offer_terms_id: string;
        };
        Returns: Json;
      };
      rollover_merchandise_terms: {
        Args: {
          p_item_id: string;
          p_previous_terms_id: string;
          p_terms_id: string;
        };
        Returns: undefined;
      };
      publish_received_merchandise: {
        Args: {
          p_expected_vc_price: number;
          p_terms_id: string;
          p_variant_id: string;
        };
        Returns: undefined;
      };
      price_inventory_variant: {
        Args: { p_variant_id: string; p_vc_price: number };
        Returns: undefined;
      };
      record_inventory_delivery: {
        Args: {
          p_accepted: number;
          p_damaged: number;
          p_delivered: number;
          p_inspection_notes: string;
          p_request_id: string;
          p_variant_id: string;
        };
        Returns: string;
      };
      record_inventory_plan: {
        Args: {
          p_notes?: string;
          p_quantity: number;
          p_request_id: string;
          p_unit_cost?: number;
          p_variant_id: string;
        };
        Returns: string;
      };
      create_inventory_draft: {
        Args: {
          p_description?: string;
          p_item_id?: string;
          p_label: string;
          p_name?: string;
          p_request_id: string;
          p_sku: string;
          p_vc_price?: number;
        };
        Returns: Json;
      };
      acknowledge_appeal: {
        Args: { p_appeal_id: string; p_delay_reason?: string };
        Returns: undefined;
      };
      get_owned_reservation_item: {
        Args: { p_reservation_id: string };
        Returns: string | null;
      };
      agree_to_substitute: {
        Args: {
          p_reservation_id: string;
          p_substitute_variant_id: string;
          p_expected_consent_version?: number;
        };
        Returns: undefined;
      };
      approve_cohort_calendar: {
        Args: { p_calendar_version_id: string };
        Returns: undefined;
      };
      approve_import_job: { Args: { p_job_id: string }; Returns: undefined };
      approve_benefit_offer_terms: {
        Args: { p_id: string; p_expected: Json };
        Returns: undefined;
      };
      dispatch_notification: {
        Args: {
          p_audience_type: string;
          p_body: string;
          p_category: string;
          p_cohort_id?: string | null;
          p_deep_link?: string | null;
          p_pod_id?: string | null;
          p_request_id: string;
          p_title: string;
          p_track_id?: string | null;
        };
        Returns: Json;
      };
      draft_benefit_offer_terms: {
        Args: {
          p_id: string;
          p_item_id: string;
          p_hold_hours: number;
          p_collection: string;
          p_cancellation: string;
          p_exchange: string;
        };
        Returns: string;
      };
      list_eligible_claim_reviewers: {
        Args: {
          p_claim_id: string;
          p_kind?: Database["public"]["Enums"]["review_kind"];
        };
        Returns: {
          display_name: string;
          is_senior: boolean;
          scope_type: Database["public"]["Enums"]["grant_scope_type"];
          user_id: string;
        }[];
      };
      list_eligible_import_approvers: {
        Args: {
          p_job_id: string;
        };
        Returns: {
          display_name: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        }[];
      };
      approve_offer_terms: { Args: { p_terms_id: string }; Returns: undefined };
      draft_offer_terms: {
        Args: {
          p_cancellation: string;
          p_collection: string;
          p_exchange: string;
          p_hold_hours: number;
          p_id: string;
        };
        Returns: string;
      };
      approve_policy_version: {
        Args: {
          p_effective_from: string;
          p_resolution_notes?: string;
          p_resolves_decisions?: string[];
          p_version_id: string;
        };
        Returns: undefined;
      };
      approve_portfolio_publication: {
        Args: {
          p_approve: boolean;
          p_publication_id: string;
          p_reason?: string;
        };
        Returns: undefined;
      };
      assess_diagnostic_attempt: {
        Args: {
          p_attempt_id: string;
          p_feedback: string;
          p_pathway: Database["public"]["Enums"]["readiness_pathway"];
          p_reason?: string;
          p_reattempt_plan?: string;
        };
        Returns: Json;
      };
      assign_appeal_panelist: {
        Args: { p_appeal_id: string; p_panelist_id: string };
        Returns: string;
      };
      assign_claim_reviewer: {
        Args: {
          p_claim_id: string;
          p_kind: Database["public"]["Enums"]["review_kind"];
          p_reviewer_id: string;
        };
        Returns: string;
      };
      assign_pathway: {
        Args: {
          p_diagnostic_attempt_id?: string;
          p_membership_id: string;
          p_pathway: Database["public"]["Enums"]["readiness_pathway"];
          p_reason: string;
        };
        Returns: string;
      };
      create_onboarding_step: {
        Args: {
          p_category: string;
          p_cohort_id: string | null;
          p_command_snippet?: string | null;
          p_description: string;
          p_reason?: string | null;
          p_required?: boolean;
          p_sort_order?: number;
          p_title: string;
        };
        Returns: Json;
      };
      toggle_onboarding_step_completion: {
        Args: {
          p_completed: boolean;
          p_membership_id: string;
          p_step_id: string;
        };
        Returns: Json;
      };
      update_onboarding_step: {
        Args: {
          p_category: string;
          p_command_snippet?: string | null;
          p_description: string;
          p_is_active?: boolean;
          p_reason?: string | null;
          p_required?: boolean;
          p_sort_order?: number;
          p_step_id: string;
          p_title: string;
        };
        Returns: Json;
      };
      assign_pod: {
        Args: {
          p_membership_id: string;
          p_pod_id: string;
          p_reason: string;
          p_responsibility?: string;
        };
        Returns: string;
      };
      assign_support_case: {
        Args: { p_assignee_id: string; p_case_id: string; p_reason: string };
        Returns: string;
      };
      cancel_import_job: {
        Args: { p_job_id: string; p_reason?: string };
        Returns: undefined;
      };
      claim_issue: {
        Args: { p_issue_id: string; p_membership_id: string; p_note?: string };
        Returns: string;
      };
      approve_project_verification: {
        Args: {
          p_expected_round: number;
          p_project_id: string;
          p_reason: string;
        };
        Returns: string;
      };
      cancel_benefit_offer: {
        Args: { p_item_id: string; p_reason: string };
        Returns: string;
      };
      classify_repository: {
        Args: {
          p_category: Database["public"]["Enums"]["repository_category"];
          p_effective_from?: string;
          p_policy_version_id?: string;
          p_reason: string;
          p_repository_id: string;
        };
        Returns: string;
      };
      cohort_programme_day: {
        Args: { p_at?: string; p_cohort_id: string };
        Returns: number;
      };
      complete_graduation: {
        Args: {
          p_handover_completed_at: string;
          p_learning_outcome: string;
          p_membership_id: string;
          p_transcript_summary?: string;
        };
        Returns: string;
      };
      confirm_additional_benefit_option: {
        Args: {
          p_id: string;
          p_item_id: string;
          p_sku: string;
          p_label: string;
          p_price: number;
          p_quantity: number;
          p_notes: string;
        };
        Returns: string;
      };
      confirm_future_benefit: {
        Args: {
          p_allotment_qty: number;
          p_item_id: string;
          p_notes: string;
          p_variant_id: string;
        };
        Returns: Json;
      };
      confirm_inventory_receipt: {
        Args: { p_confirm: boolean; p_notes?: string; p_receipt_id: string };
        Returns: undefined;
      };
      correct_contribution_award: {
        Args: {
          p_appeal_decision_id?: string;
          p_award_id: string;
          p_new_tier?: Database["public"]["Enums"]["contribution_tier"];
          p_reason: string;
        };
        Returns: string;
      };
      decide_appeal: {
        Args: {
          p_appeal_id: string;
          p_outcome: Database["public"]["Enums"]["appeal_outcome"];
          p_reason: string;
          p_remedy_summary?: string;
        };
        Returns: string;
      };
      decide_application: {
        Args: {
          p_application_id: string;
          p_reason?: string;
          p_status: Database["public"]["Enums"]["application_status"];
        };
        Returns: string;
      };
      decide_approval_request: {
        Args: {
          p_decision: Database["public"]["Enums"]["approval_decision_value"];
          p_reason: string;
          p_request_id: string;
          p_request_version: number;
        };
        Returns: string;
      };
      decide_role_grant: {
        Args: { p_approve: boolean; p_grant_id: string; p_reason: string };
        Returns: undefined;
      };
      decide_stock_adjustment: {
        Args: { p_adjustment_id: string; p_approve: boolean; p_notes?: string };
        Returns: undefined;
      };
      end_claim_reviewer_assignment: {
        Args: { p_assignment_id: string; p_reason: string };
        Returns: undefined;
      };
      end_portfolio_publication: {
        Args: { p_publication_id: string; p_reason: string };
        Returns: undefined;
      };
      execute_import_job: { Args: { p_job_id: string }; Returns: Json };
      finalize_contribution_claim: {
        Args: {
          p_claim_id: string;
          p_decision: Database["public"]["Enums"]["claim_decision"];
          p_rationale: string;
          p_request_id: string;
          p_safe_explanation: string;
          p_shares?: Json;
          p_tier?: Database["public"]["Enums"]["contribution_tier"];
        };
        Returns: string;
      };
      fulfill_reservation: {
        Args: {
          p_member_acknowledged: boolean;
          p_reservation_id: string;
          p_verification_note: string;
          p_verified_variant_id?: string;
        };
        Returns: string;
      };
      get_application_submission_consent: {
        Args: Record<PropertyKey, never>;
        Returns: {
          policy_version_id: string;
          public_summary: string;
          version_number: number;
        }[];
      };
      get_inventory_import_existing_keys: {
        Args: { p_cohort_id: string; p_keys: string[] };
        Returns: {
          existing_key: string;
        }[];
      };
      get_programme_health_reporting_data: {
        Args: { p_cohort_id: string; p_track_id?: string | null };
        Returns: Json;
      };
      get_project_review_queue: {
        Args: never;
        Returns: {
          can_review: boolean;
          can_verify: boolean;
          contributor_docs_url: string | null;
          id: string;
          license: string | null;
          name: string;
          purpose: string | null;
          repository_name: string | null;
          route: Database["public"]["Enums"]["project_route"];
          status: Database["public"]["Enums"]["project_status"];
          updated_at: string;
          verification_round: number;
          verified_at: string | null;
          working_example_url: string | null;
        }[];
      };
      grant_deadline_extension: {
        Args: {
          p_extended_due_at: string;
          p_membership_id: string;
          p_mission_id: string;
          p_support_case_id?: string;
          p_visible_reason?: string;
        };
        Returns: string;
      };
      mark_reservation_ready: {
        Args: { p_reservation_id: string };
        Returns: undefined;
      };
      open_support_case: {
        Args: {
          p_cohort_id?: string;
          p_contact_preference?: string;
          p_description?: string;
          p_kind: Database["public"]["Enums"]["support_case_kind"];
          p_membership_id?: string;
          p_summary: string;
        };
        Returns: string;
      };
      place_in_track: {
        Args: {
          p_cohort_track_id: string;
          p_membership_id: string;
          p_readiness_summary?: string;
          p_reason: string;
        };
        Returns: string;
      };
      process_benefit_provider_failure: {
        Args: {
          p_reason: string;
          p_reservation_id: string;
          p_scope?: string;
          p_expected_status: Database["public"]["Enums"]["reservation_status"];
        };
        Returns: Json;
      };
      procurement_linked_invoices: {
        Args: { p_budget: string; p_commitments: string[] };
        Returns: string[];
      };
      procurement_monthly_reconciliation: {
        Args: { p_month: string };
        Returns: {
          metric: string;
          section: string;
          total: string;
          unit: string;
        }[];
      };
      propose_future_benefit: {
        Args: {
          p_description: string;
          p_label: string;
          p_name: string;
          p_notes?: string;
          p_sku: string;
          p_vc_price: number;
        };
        Returns: Json;
      };
      provision_roster_membership: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      publish_content_version: {
        Args: { p_version_id: string };
        Returns: undefined;
      };
      publish_future_benefit: {
        Args: {
          p_item_id: string;
          p_offer_terms_id: string;
          p_expected_options: Json;
        };
        Returns: Json;
      };
      publish_mission_version: {
        Args: { p_version_id: string };
        Returns: undefined;
      };
      recognition_leaderboard: {
        Args: { p_period_id: string };
        Returns: {
          display_name: string;
          rank: number;
          xp: number;
        }[];
      };
      refund_redemption: {
        Args: {
          p_reason: string;
          p_reservation_id: string;
          p_unit_disposition: string;
        };
        Returns: string;
      };
      register_programme_policy_catalogue: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      release_reservation: {
        Args: {
          p_outcome: Database["public"]["Enums"]["reservation_status"];
          p_reason: string;
          p_reservation_id: string;
        };
        Returns: undefined;
      };
      request_role_grant: {
        Args: {
          p_is_senior?: boolean;
          p_reason: string;
          p_role: Database["public"]["Enums"]["app_role"];
          p_scope_id: string;
          p_scope_type: Database["public"]["Enums"]["grant_scope_type"];
          p_user_id: string;
          p_valid_until?: string;
        };
        Returns: string;
      };
      reserve_reward: {
        Args: { p_request_id: string; p_variant_id: string };
        Returns: string;
      };
      save_procurement_proposal: {
        Args: {
          p_kind: string;
          p_id: string;
          p_parent: string | null;
          p_expected: number;
          p_action: string;
          p_fields: Json;
        };
        Returns: string;
      };
      reserve_reward_confirmed: {
        Args: {
          p_expected_snapshot: Json;
          p_request_id: string;
          p_variant_id: string;
        };
        Returns: string;
      };
      resolve_repository_classifications: {
        Args: { p_at?: string; p_repository_ids: string[] };
        Returns: {
          current_category: Database["public"]["Enums"]["repository_category"];
          current_created_at: string;
          current_effective_period: unknown;
          current_end_reason: string;
          current_id: string;
          current_is_revocation: boolean;
          current_policy_version_id: string;
          current_reason: string;
          history_count: number;
          repository_id: string;
          revocation_count: number;
          scheduled_category: Database["public"]["Enums"]["repository_category"];
          scheduled_created_at: string;
          scheduled_effective_period: unknown;
          scheduled_end_reason: string;
          scheduled_id: string;
          scheduled_is_revocation: boolean;
          scheduled_policy_version_id: string;
          scheduled_reason: string;
        }[];
      };
      revise_approval_request: {
        Args: {
          p_payload?: Json;
          p_reason?: string;
          p_request_id: string;
          p_summary?: string;
          p_title: string;
        };
        Returns: string;
      };
      review_project: {
        Args: {
          p_decision: Database["public"]["Enums"]["project_review_decision"];
          p_expected_round: number;
          p_notes: string;
          p_project_id: string;
          p_repository_confirmed?: boolean;
        };
        Returns: string;
      };
      revoke_project: {
        Args: {
          p_expected_updated_at: string;
          p_project_id: string;
          p_reason: string;
        };
        Returns: string;
      };
      revoke_role_grant: {
        Args: { p_grant_id: string; p_reason: string };
        Returns: undefined;
      };
      save_assessment_definition: {
        Args: {
          p_code: string;
          p_cohort_id: string;
          p_day_number: number;
          p_evidence_expectations: string;
          p_expected_updated_at?: string;
          p_id: string;
          p_kind: Database["public"]["Enums"]["assessment_kind"];
          p_publish?: boolean;
          p_rubric: Json;
          p_title: string;
        };
        Returns: string;
      };
      save_assessment_evidence: {
        Args: {
          p_action: string;
          p_definition_id: string;
          p_evidence?: string;
          p_expected_updated_at?: string;
          p_links?: Json;
          p_membership_id: string;
        };
        Returns: string;
      };
      save_project_draft: {
        Args: {
          p_cohort_id: string;
          p_contributor_docs_url?: string;
          p_expected_updated_at?: string;
          p_id: string;
          p_license?: string;
          p_name: string;
          p_purpose?: string;
          p_repository_name?: string;
          p_route: Database["public"]["Enums"]["project_route"];
          p_working_example_url?: string;
        };
        Returns: string;
      };
      set_claim_status: {
        Args: {
          p_claim_id: string;
          p_internal_note?: string;
          p_safe_explanation: string;
          p_status: Database["public"]["Enums"]["contribution_claim_status"];
        };
        Returns: undefined;
      };
      set_membership_status: {
        Args: {
          p_membership_id: string;
          p_reason: string;
          p_status: Database["public"]["Enums"]["membership_status"];
        };
        Returns: undefined;
      };
      sign_assessment_evaluation: {
        Args: {
          p_assignment_id: string;
          p_failure_evidence?: string;
          p_feedback: string;
          p_individual_explanation?: string;
          p_outcome: Database["public"]["Enums"]["assessment_outcome"];
          p_remediation_plan?: string;
          p_submission_id: string;
        };
        Returns: string;
      };
      stage_programme_import: {
        Args: {
          p_cohort_id: string;
          p_import_type: Database["public"]["Enums"]["import_type"];
          p_preview: Json;
          p_rows: Json;
          p_source_checksum: string;
          p_source_reference: string;
        };
        Returns: string;
      };
      start_diagnostic_reattempt: {
        Args: { p_membership_id: string };
        Returns: Json;
      };
      submit_application: {
        Args: {
          p_application_id: string;
          p_consent_accepted: boolean;
          p_expected_updated_at: string;
          p_policy_version_id: string;
        };
        Returns: string;
      };
      submit_approval_request: {
        Args: {
          p_cohort_id?: string;
          p_kind: Database["public"]["Enums"]["approval_kind"];
          p_payload?: Json;
          p_subject_id?: string;
          p_subject_table?: string;
          p_summary?: string;
          p_title: string;
        };
        Returns: string;
      };
      submit_claim_review: {
        Args: {
          p_assignment_id: string;
          p_critical_failure?: boolean;
          p_critical_failure_notes?: string;
          p_rationale: string;
          p_recommendation: Database["public"]["Enums"]["review_recommendation"];
          p_recommended_tier?: Database["public"]["Enums"]["contribution_tier"];
          p_scores: Json;
        };
        Returns: string;
      };
      transition_project: {
        Args: {
          p_action: string;
          p_expected_updated_at: string;
          p_project_id: string;
        };
        Returns: string;
      };
      update_system_setting: {
        Args: { p_description?: string; p_key: string; p_value: Json };
        Returns: undefined;
      };
      upsert_allowed_student: {
        Args: {
          p_academic_year: number;
          p_cohort_id?: string;
          p_email: string;
          p_is_active?: boolean;
        };
        Returns: string;
      };
      verify_project: {
        Args: {
          p_effective_from?: string;
          p_project_id: string;
          p_reason: string;
        };
        Returns: string;
      };
      update_cohort_track_capacity: {
        Args: {
          p_capacity: number | null;
          p_cohort_id: string;
          p_cohort_track_id: string;
          p_status: Database["public"]["Enums"]["cohort_track_status"];
        };
        Returns: Database["public"]["Tables"]["cohort_tracks"]["Row"];
      };
      withdraw_approval_request: {
        Args: { p_reason: string; p_request_id: string };
        Returns: string;
      };
      withdraw_content: {
        Args: { p_item_id: string; p_reason: string };
        Returns: undefined;
      };
    };
    Enums: {
      inventory_count_status: "pending_check" | "superseded" | "reconciled";

      adjustment_status: "pending_check" | "approved" | "rejected";
      alumni_status: "active" | "inactive";
      app_role:
        | "mentor"
        | "track_lead"
        | "curriculum_lead"
        | "technical_lead"
        | "scorer"
        | "verification_lead"
        | "appeals_panel"
        | "event_operations"
        | "rewards_custodian"
        | "finance_lead"
        | "community_publisher"
        | "governance"
        | "platform_admin"
        | "integration_worker";
      appeal_outcome: "upheld" | "changed";
      appeal_status:
        | "draft"
        | "submitted"
        | "acknowledged"
        | "under_review"
        | "upheld"
        | "changed"
        | "withdrawn";
      application_status:
        | "draft"
        | "submitted"
        | "under_review"
        | "needs_information"
        | "accepted"
        | "declined"
        | "withdrawn";
      approval_decision_value: "approved" | "declined" | "changes_requested";
      approval_kind:
        | "budget"
        | "quote"
        | "commitment"
        | "stock_exception"
        | "policy_exception"
        | "emergency_exception";
      approval_status:
        | "submitted"
        | "approved"
        | "declined"
        | "changes_requested"
        | "withdrawn";
      assessment_definition_status: "draft" | "published" | "retired";
      assessment_kind:
        "milestone" | "capstone" | "technical_defense" | "graduation_review";
      assessment_outcome:
        "competent" | "reattempt_required" | "not_yet_competent";
      assessment_submission_status:
        "draft" | "submitted" | "evaluated" | "withdrawn";
      attendance_status: "present" | "absent" | "excused" | "async_completed";
      blocker_status:
        "open" | "in_progress" | "escalated" | "resolved" | "closed";
      bonus_status: "granted" | "held" | "not_eligible";
      booking_status: "booked" | "cancelled" | "attended" | "missed";
      budget_category:
        | "speakers"
        | "merchandise"
        | "events"
        | "operations"
        | "benefits"
        | "other";
      budget_status: "proposed" | "approved" | "closed";
      calendar_version_status: "draft" | "approved" | "superseded";
      case_note_visibility: "internal" | "requester_visible";
      claim_author_role: "author" | "coauthor";
      claim_decision: "approved" | "declined";
      cohort_status:
        "draft" | "scheduled" | "active" | "paused" | "completed" | "archived";
      cohort_track_status: "planned" | "open" | "full" | "closed";
      content_audience: "public" | "cohort" | "internal";
      content_kind:
        | "page"
        | "announcement"
        | "event"
        | "programme_summary"
        | "policy_summary"
        | "resource"
        | "showcase";
      content_status: "draft" | "review" | "published" | "withdrawn";
      content_version_status:
        "draft" | "review" | "published" | "superseded" | "withdrawn";
      contribution_claim_status:
        | "tracking"
        | "submitted"
        | "evidence_checks"
        | "in_review"
        | "awaiting_signoff"
        | "approved"
        | "needs_evidence"
        | "held"
        | "declined"
        | "withdrawn";
      contribution_tier: "B1" | "B2" | "B3" | "B4";
      curated_issue_status: "open" | "closed" | "stale";
      delivery_status: "pending" | "processed" | "failed" | "ignored";
      diagnostic_status: "draft" | "submitted" | "assessed";
      evidence_check_result: "pass" | "fail" | "needs_evidence";
      evidence_check_type:
        | "membership"
        | "merge"
        | "repository_eligibility"
        | "authenticity"
        | "duplicate"
        | "attribution";
      expenditure_kind: "commitment" | "actual";
      github_account_status: "active" | "unlinked" | "duplicate_review";
      grant_scope_type:
        | "global"
        | "cohort"
        | "track"
        | "cohort_track"
        | "pod"
        | "repository"
        | "project";
      hold_status: "active" | "released" | "converted";
      identity_link_status:
        "pending" | "verified" | "duplicate_review" | "revoked";
      import_row_action: "create" | "update" | "skip" | "conflict";
      import_row_status: "pending" | "applied" | "failed" | "skipped";
      import_status:
        | "draft"
        | "validated"
        | "approved"
        | "running"
        | "completed"
        | "failed"
        | "partially_failed"
        | "cancelled";
      import_type:
        | "cohort_days"
        | "phases"
        | "sessions"
        | "missions"
        | "inventory_plan"
        | "speakers"
        | "budget"
        | "github_repositories"
        | "admissions_roster";
      issue_claim_status: "active" | "released" | "expired" | "completed";
      learning_review_decision: "accepted" | "changes_requested";
      learning_submission_status:
        "draft" | "submitted" | "changes_requested" | "accepted" | "withdrawn";
      membership_status:
        "active" | "paused" | "withdrawn" | "graduated" | "exited";
      mission_difficulty: "foundation" | "standard" | "stretch";
      mission_kind: "required" | "elective" | "catch_up";
      mission_version_status:
        "draft" | "in_review" | "published" | "superseded" | "withdrawn";
      notification_channel: "in_app" | "email";
      notification_delivery_status: "pending" | "sent" | "failed" | "cancelled";
      notification_sensitivity: "normal" | "confidential";
      offer_terms_status: "draft" | "approved" | "superseded";
      office_hour_status: "scheduled" | "cancelled" | "completed";
      placement_status: "active" | "ended";
      pod_status: "forming" | "active" | "closed";
      policy_decision_status: "open" | "resolved";
      policy_version_status:
        "draft" | "in_review" | "approved" | "superseded" | "withdrawn";
      portfolio_source_type:
        "learning_submission" | "contribution_award" | "project" | "assessment";
      project_member_role: "owner" | "maintainer" | "contributor";
      project_review_decision: "verify" | "request_changes" | "decline";
      project_route: "builder" | "upstream";
      project_status:
        | "incubating"
        | "listed"
        | "verification_requested"
        | "verified"
        | "revoked"
        | "archived";
      publication_status:
        "pending_approval" | "published" | "rejected" | "withdrawn" | "removed";
      pull_request_state: "open" | "closed" | "merged";
      quote_status: "draft" | "submitted" | "approved" | "rejected";
      readiness_pathway: "foundation" | "accelerated";
      receipt_status: "pending_check" | "confirmed" | "rejected";
      recognition_audience: "cohort" | "newcomers" | "alumni" | "public";
      recognition_period_status:
        "draft" | "approved" | "published" | "withdrawn";
      repository_category: "practice" | "listed" | "verified";
      reservation_status:
        | "reserved"
        | "ready_for_collection"
        | "fulfilled"
        | "expired"
        | "cancelled"
        | "failed"
        | "refunded";
      review_kind: "primary" | "independent" | "senior";
      review_recommendation:
        "recommend_award" | "recommend_decline" | "needs_evidence";
      reward_item_status:
        "draft" | "proposed" | "confirmed" | "published" | "retired";
      reward_kind: "merchandise" | "benefit";
      reward_variant_status: "draft" | "confirmed" | "published" | "retired";
      role_grant_status: "pending_approval" | "active" | "rejected" | "revoked";
      session_status:
        "draft" | "proposed" | "scheduled" | "delivered" | "cancelled";
      speaker_kind: "internal" | "external";
      speaker_status: "proposed" | "confirmed" | "cancelled";
      stock_adjustment_type:
        | "quarantine"
        | "release_quarantine"
        | "write_off_quarantined"
        | "count_correction";
      stock_movement_type:
        | "receipt"
        | "quarantine"
        | "quarantine_release"
        | "write_off"
        | "count_correction"
        | "reservation"
        | "reservation_release"
        | "fulfillment"
        | "return_to_stock"
        | "return_to_quarantine";
      submission_version_status: "draft" | "submitted";
      support_case_kind:
        "technical_help" | "accommodation" | "confidential_support";
      support_case_status:
        | "open"
        | "assigned"
        | "in_progress"
        | "awaiting_requester"
        | "resolved"
        | "closed";
      sync_status:
        "ok" | "retrying" | "rate_limited" | "unavailable" | "manual_review";
      vc_transaction_kind:
        | "contribution_award"
        | "award_correction"
        | "first_merge_bonus"
        | "redemption_debit"
        | "reversal"
        | "qa_adjustment";
      xp_transaction_kind:
        "contribution_award" | "award_correction" | "reversal";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      inventory_count_status: ["pending_check", "superseded", "reconciled"],
      adjustment_status: ["pending_check", "approved", "rejected"],
      alumni_status: ["active", "inactive"],
      app_role: [
        "mentor",
        "track_lead",
        "curriculum_lead",
        "technical_lead",
        "scorer",
        "verification_lead",
        "appeals_panel",
        "event_operations",
        "rewards_custodian",
        "finance_lead",
        "community_publisher",
        "governance",
        "platform_admin",
        "integration_worker",
      ],
      appeal_outcome: ["upheld", "changed"],
      appeal_status: [
        "draft",
        "submitted",
        "acknowledged",
        "under_review",
        "upheld",
        "changed",
        "withdrawn",
      ],
      application_status: [
        "draft",
        "submitted",
        "under_review",
        "needs_information",
        "accepted",
        "declined",
        "withdrawn",
      ],
      approval_decision_value: ["approved", "declined", "changes_requested"],
      approval_kind: [
        "budget",
        "quote",
        "commitment",
        "stock_exception",
        "policy_exception",
        "emergency_exception",
      ],
      approval_status: [
        "submitted",
        "approved",
        "declined",
        "changes_requested",
        "withdrawn",
      ],
      assessment_definition_status: ["draft", "published", "retired"],
      assessment_kind: [
        "milestone",
        "capstone",
        "technical_defense",
        "graduation_review",
      ],
      assessment_outcome: [
        "competent",
        "reattempt_required",
        "not_yet_competent",
      ],
      assessment_submission_status: [
        "draft",
        "submitted",
        "evaluated",
        "withdrawn",
      ],
      attendance_status: ["present", "absent", "excused", "async_completed"],
      blocker_status: [
        "open",
        "in_progress",
        "escalated",
        "resolved",
        "closed",
      ],
      bonus_status: ["granted", "held", "not_eligible"],
      booking_status: ["booked", "cancelled", "attended", "missed"],
      budget_category: [
        "speakers",
        "merchandise",
        "events",
        "operations",
        "benefits",
        "other",
      ],
      budget_status: ["proposed", "approved", "closed"],
      calendar_version_status: ["draft", "approved", "superseded"],
      case_note_visibility: ["internal", "requester_visible"],
      claim_author_role: ["author", "coauthor"],
      claim_decision: ["approved", "declined"],
      cohort_status: [
        "draft",
        "scheduled",
        "active",
        "paused",
        "completed",
        "archived",
      ],
      cohort_track_status: ["planned", "open", "full", "closed"],
      content_audience: ["public", "cohort", "internal"],
      content_kind: [
        "page",
        "announcement",
        "event",
        "programme_summary",
        "policy_summary",
        "resource",
        "showcase",
      ],
      content_status: ["draft", "review", "published", "withdrawn"],
      content_version_status: [
        "draft",
        "review",
        "published",
        "superseded",
        "withdrawn",
      ],
      contribution_claim_status: [
        "tracking",
        "submitted",
        "evidence_checks",
        "in_review",
        "awaiting_signoff",
        "approved",
        "needs_evidence",
        "held",
        "declined",
        "withdrawn",
      ],
      contribution_tier: ["B1", "B2", "B3", "B4"],
      curated_issue_status: ["open", "closed", "stale"],
      delivery_status: ["pending", "processed", "failed", "ignored"],
      diagnostic_status: ["draft", "submitted", "assessed"],
      evidence_check_result: ["pass", "fail", "needs_evidence"],
      evidence_check_type: [
        "membership",
        "merge",
        "repository_eligibility",
        "authenticity",
        "duplicate",
        "attribution",
      ],
      expenditure_kind: ["commitment", "actual"],
      github_account_status: ["active", "unlinked", "duplicate_review"],
      grant_scope_type: [
        "global",
        "cohort",
        "track",
        "cohort_track",
        "pod",
        "repository",
        "project",
      ],
      hold_status: ["active", "released", "converted"],
      identity_link_status: [
        "pending",
        "verified",
        "duplicate_review",
        "revoked",
      ],
      import_row_action: ["create", "update", "skip", "conflict"],
      import_row_status: ["pending", "applied", "failed", "skipped"],
      import_status: [
        "draft",
        "validated",
        "approved",
        "running",
        "completed",
        "failed",
        "partially_failed",
        "cancelled",
      ],
      import_type: [
        "cohort_days",
        "phases",
        "sessions",
        "missions",
        "inventory_plan",
        "speakers",
        "budget",
        "admissions_roster",
      ],
      issue_claim_status: ["active", "released", "expired", "completed"],
      learning_review_decision: ["accepted", "changes_requested"],
      learning_submission_status: [
        "draft",
        "submitted",
        "changes_requested",
        "accepted",
        "withdrawn",
      ],
      membership_status: [
        "active",
        "paused",
        "withdrawn",
        "graduated",
        "exited",
      ],
      mission_difficulty: ["foundation", "standard", "stretch"],
      mission_kind: ["required", "elective", "catch_up"],
      mission_version_status: [
        "draft",
        "in_review",
        "published",
        "superseded",
        "withdrawn",
      ],
      notification_channel: ["in_app", "email"],
      notification_delivery_status: ["pending", "sent", "failed", "cancelled"],
      notification_sensitivity: ["normal", "confidential"],
      offer_terms_status: ["draft", "approved", "superseded"],
      office_hour_status: ["scheduled", "cancelled", "completed"],
      placement_status: ["active", "ended"],
      pod_status: ["forming", "active", "closed"],
      policy_decision_status: ["open", "resolved"],
      policy_version_status: [
        "draft",
        "in_review",
        "approved",
        "superseded",
        "withdrawn",
      ],
      portfolio_source_type: [
        "learning_submission",
        "contribution_award",
        "project",
        "assessment",
      ],
      project_member_role: ["owner", "maintainer", "contributor"],
      project_review_decision: ["verify", "request_changes", "decline"],
      project_route: ["builder", "upstream"],
      project_status: [
        "incubating",
        "listed",
        "verification_requested",
        "verified",
        "revoked",
        "archived",
      ],
      publication_status: [
        "pending_approval",
        "published",
        "rejected",
        "withdrawn",
        "removed",
      ],
      pull_request_state: ["open", "closed", "merged"],
      quote_status: ["draft", "submitted", "approved", "rejected"],
      readiness_pathway: ["foundation", "accelerated"],
      receipt_status: ["pending_check", "confirmed", "rejected"],
      recognition_audience: ["cohort", "newcomers", "alumni", "public"],
      recognition_period_status: [
        "draft",
        "approved",
        "published",
        "withdrawn",
      ],
      repository_category: ["practice", "listed", "verified"],
      reservation_status: [
        "reserved",
        "ready_for_collection",
        "fulfilled",
        "expired",
        "cancelled",
        "failed",
        "refunded",
      ],
      review_kind: ["primary", "independent", "senior"],
      review_recommendation: [
        "recommend_award",
        "recommend_decline",
        "needs_evidence",
      ],
      reward_item_status: [
        "draft",
        "proposed",
        "confirmed",
        "published",
        "retired",
      ],
      reward_kind: ["merchandise", "benefit"],
      reward_variant_status: ["draft", "confirmed", "published", "retired"],
      role_grant_status: ["pending_approval", "active", "rejected", "revoked"],
      session_status: [
        "draft",
        "proposed",
        "scheduled",
        "delivered",
        "cancelled",
      ],
      speaker_kind: ["internal", "external"],
      speaker_status: ["proposed", "confirmed", "cancelled"],
      stock_adjustment_type: [
        "quarantine",
        "release_quarantine",
        "write_off_quarantined",
        "count_correction",
      ],
      stock_movement_type: [
        "receipt",
        "quarantine",
        "quarantine_release",
        "write_off",
        "count_correction",
        "reservation",
        "reservation_release",
        "fulfillment",
        "return_to_stock",
        "return_to_quarantine",
      ],
      submission_version_status: ["draft", "submitted"],
      support_case_kind: [
        "technical_help",
        "accommodation",
        "confidential_support",
      ],
      support_case_status: [
        "open",
        "assigned",
        "in_progress",
        "awaiting_requester",
        "resolved",
        "closed",
      ],
      sync_status: [
        "ok",
        "retrying",
        "rate_limited",
        "unavailable",
        "manual_review",
      ],
      vc_transaction_kind: [
        "contribution_award",
        "award_correction",
        "first_merge_bonus",
        "redemption_debit",
        "reversal",
        "qa_adjustment",
      ],
      xp_transaction_kind: [
        "contribution_award",
        "award_correction",
        "reversal",
      ],
    },
  },
} as const;
