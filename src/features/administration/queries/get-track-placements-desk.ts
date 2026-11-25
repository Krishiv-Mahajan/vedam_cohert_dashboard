import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity";
import {
  canAccessPlacementDesk,
  type CohortPlacementDeskData,
  type PlacementCandidateItem,
  type CohortTrackOffering,
  type PlacementStatusCategory,
  type PlacementCandidateCurrentTrack,
  type PlacementCandidateHistoryItem,
  type CandidateTrackTrial,
  type CandidateTrackPreference,
  type CandidateDiagnosticSignal,
} from "../types/placements";

/**
 * Retrieves authoritative data for the Staff Track Placement & Transfer Desk (F08 / W02).
 *
 * Scoped and secured:
 * - Validates caller authorization for this cohort.
 * - Enforces separation of duties and staff scoping.
 * - Computes real-time track capacities, placed counts, and remaining seats.
 * - Computes relative programme day and transfer window status (cutoff at Day 49).
 * - Distinguishes candidate categories: eligible, awaiting_review, placed, ineligible, blocked_capacity, blocked_prerequisites.
 */
export async function getTrackPlacementsDesk(
  cohortId: string,
): Promise<CohortPlacementDeskData | null> {
  try {
    const supabase = await createClient();

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return null;
    }

    const authResult = await getUserAuthorization(supabase, user.id);
    const { data: cohortTrackRows } = await supabase
      .from("cohort_tracks")
      .select("id, cohort_id, track_id, capacity, status")
      .eq("cohort_id", cohortId);

    // Gate access: verify caller is authorized for this cohort, and if scoped track lead, that cohort offers their track
    if (!canAccessPlacementDesk(authResult, cohortId, cohortTrackRows || [])) {
      return null;
    }

    // 1. Fetch cohort metadata
    const { data: cohort, error: cohortError } = await supabase
      .from("cohorts")
      .select("id, code, name")
      .eq("id", cohortId)
      .maybeSingle();

    if (cohortError || !cohort) {
      console.error(
        "[GET_PLACEMENTS_DESK] Cohort not found:",
        cohortError?.message,
      );
      return null;
    }

    // 2. Fetch programme day to evaluate Day 49 transfer window
    const { data: programmeDayRaw } = await supabase.rpc(
      "cohort_programme_day",
      {
        p_cohort_id: cohortId,
      },
    );
    const programmeDay =
      typeof programmeDayRaw === "number" ? programmeDayRaw : null;

    // 3. Fetch all base tracks
    const { data: trackRows } = await supabase
      .from("tracks")
      .select("id, code, name, summary, sort_order")
      .order("sort_order", { ascending: true });

    const baseTrackMap = new Map((trackRows || []).map((t) => [t.id, t]));

    // 4. Fetch all active track placements for capacity calculation
    const cohortTrackIds = (cohortTrackRows || []).map((ct) => ct.id);
    const activePlacedCounts = new Map<string, number>();

    if (cohortTrackIds.length > 0) {
      const { data: activePlacements } = await supabase
        .from("track_placements")
        .select("cohort_track_id")
        .in("cohort_track_id", cohortTrackIds)
        .eq("status", "active");

      if (activePlacements) {
        for (const pl of activePlacements) {
          activePlacedCounts.set(
            pl.cohort_track_id,
            (activePlacedCounts.get(pl.cohort_track_id) ?? 0) + 1,
          );
        }
      }
    }

    const offerings: CohortTrackOffering[] = (cohortTrackRows || []).map(
      (ct) => {
        const base = baseTrackMap.get(ct.track_id);
        const placedCount = activePlacedCounts.get(ct.id) ?? 0;
        const capacity = ct.capacity;
        const remainingSeats =
          capacity !== null ? Math.max(0, capacity - placedCount) : null;
        const isAtCapacity = capacity !== null && placedCount >= capacity;

        return {
          id: ct.id,
          trackId: ct.track_id,
          code: base?.code ?? "UNKNOWN",
          name: base?.name ?? "Track",
          summary: base?.summary ?? null,
          status: ct.status,
          capacity,
          placedCount,
          remainingSeats,
          isAtCapacity,
        };
      },
    );

    // Map cohort_track_id to offering for quick lookup
    const offeringMap = new Map(offerings.map((o) => [o.id, o]));
    const offeringByTrackId = new Map(offerings.map((o) => [o.trackId, o]));

    // 5. Fetch all cohort members
    const { data: memberRows, error: membersError } = await supabase
      .from("cohort_memberships")
      .select(
        `
        id,
        user_id,
        academic_year,
        status,
        joined_at,
        profiles:user_id (
          full_name,
          display_name
        )
      `,
      )
      .eq("cohort_id", cohortId)
      .order("joined_at", { ascending: true });

    if (membersError) {
      console.error(
        "[GET_PLACEMENTS_DESK] Members fetch error:",
        membersError.message,
      );
      return null;
    }

    const membershipIds = (memberRows || []).map((m) => m.id);

    // 6. Fetch related candidate data in parallel
    const [placementsRes, trialsRes, preferencesRes, diagnosticsRes] =
      await Promise.all([
        membershipIds.length > 0
          ? supabase
              .from("track_placements")
              .select(
                `
              id,
              membership_id,
              cohort_track_id,
              status,
              readiness_summary,
              decision_reason,
              decided_by,
              started_at,
              ended_at,
              end_reason,
              decider:profiles!track_placements_decided_by_fkey (full_name)
            `,
              )
              .in("membership_id", membershipIds)
              .order("started_at", { ascending: false })
          : Promise.resolve({ data: [] }),

        membershipIds.length > 0
          ? supabase
              .from("track_trials")
              .select(
                `
              id,
              membership_id,
              track_id,
              evidence_url,
              notes,
              submitted_at
            `,
              )
              .in("membership_id", membershipIds)
              .order("submitted_at", { ascending: true })
          : Promise.resolve({ data: [] }),

        membershipIds.length > 0
          ? supabase
              .from("track_preferences")
              .select(
                `
              id,
              membership_id,
              track_id,
              preference_rank
            `,
              )
              .in("membership_id", membershipIds)
              .order("preference_rank", { ascending: true })
          : Promise.resolve({ data: [] }),

        membershipIds.length > 0
          ? supabase
              .from("diagnostic_attempts")
              .select(
                `
              id,
              membership_id,
              status,
              recommended_pathway,
              feedback,
              assessed_at
            `,
              )
              .in("membership_id", membershipIds)
              .order("created_at", { ascending: false })
          : Promise.resolve({ data: [] }),
      ]);

    // Group placements by membership_id
    const activePlacementByMember = new Map<
      string,
      PlacementCandidateCurrentTrack
    >();
    const placementHistoryByMember = new Map<
      string,
      PlacementCandidateHistoryItem[]
    >();

    for (const pl of placementsRes.data || []) {
      const offering = offeringMap.get(pl.cohort_track_id);
      const deciderObj = Array.isArray(pl.decider) ? pl.decider[0] : pl.decider;
      const deciderName = deciderObj?.full_name ?? null;

      if (pl.status === "active") {
        activePlacementByMember.set(pl.membership_id, {
          id: pl.id,
          cohortTrackId: pl.cohort_track_id,
          trackId: offering?.trackId ?? "",
          trackCode: offering?.code ?? "UNKNOWN",
          trackName: offering?.name ?? "Track",
          status: "active",
          readinessSummary: pl.readiness_summary,
          decisionReason: pl.decision_reason,
          decidedBy: pl.decided_by,
          decidedByName: deciderName,
          startedAt: pl.started_at,
        });
      } else if (pl.status === "ended") {
        const historyList =
          placementHistoryByMember.get(pl.membership_id) ?? [];
        historyList.push({
          id: pl.id,
          cohortTrackId: pl.cohort_track_id,
          trackId: offering?.trackId ?? "",
          trackCode: offering?.code ?? "UNKNOWN",
          trackName: offering?.name ?? "Track",
          status: "ended",
          readinessSummary: pl.readiness_summary,
          decisionReason: pl.decision_reason,
          decidedBy: pl.decided_by,
          decidedByName: deciderName,
          startedAt: pl.started_at,
          endedAt: pl.ended_at!,
          endReason: pl.end_reason!,
        });
        placementHistoryByMember.set(pl.membership_id, historyList);
      }
    }

    // Group trials by membership_id
    const trialsByMember = new Map<string, CandidateTrackTrial[]>();
    for (const tr of trialsRes.data || []) {
      const baseTrack = baseTrackMap.get(tr.track_id);
      const list = trialsByMember.get(tr.membership_id) ?? [];
      list.push({
        id: tr.id,
        trackId: tr.track_id,
        trackCode: baseTrack?.code ?? "TRACK",
        trackName: baseTrack?.name ?? "Track",
        evidenceUrl: tr.evidence_url,
        notes: tr.notes,
        submittedAt: tr.submitted_at,
      });
      trialsByMember.set(tr.membership_id, list);
    }

    // Group preferences by membership_id
    const preferencesByMember = new Map<string, CandidateTrackPreference[]>();
    for (const pref of preferencesRes.data || []) {
      const baseTrack = baseTrackMap.get(pref.track_id);
      const list = preferencesByMember.get(pref.membership_id) ?? [];
      list.push({
        id: pref.id,
        trackId: pref.track_id,
        trackCode: baseTrack?.code ?? "TRACK",
        trackName: baseTrack?.name ?? "Track",
        preferenceRank: pref.preference_rank,
      });
      preferencesByMember.set(pref.membership_id, list);
    }

    // Group diagnostic attempts by membership_id
    const diagnosticsByMember = new Map<string, CandidateDiagnosticSignal>();
    for (const diag of diagnosticsRes.data || []) {
      if (!diagnosticsByMember.has(diag.membership_id)) {
        diagnosticsByMember.set(diag.membership_id, {
          id: diag.id,
          status: diag.status as "draft" | "submitted" | "assessed",
          recommendedPathway: diag.recommended_pathway as
            "foundation" | "accelerated" | null,
          feedback: diag.feedback,
          assessedAt: diag.assessed_at,
        });
      }
    }

    // Evaluate governance capabilities for transfer cutoff rules
    const isCallerGovernance = (authResult.activeRoles || []).some(
      (r) =>
        (r.role === "platform_admin" || r.role === "governance") &&
        (r.scope_type === "global" ||
          (r.scope_type === "cohort" && r.scope_id === cohortId)),
    );

    const isTransferWindowOpen = programmeDay === null || programmeDay <= 49;
    const isLateTransferGovernanceOnly =
      programmeDay !== null && programmeDay > 49;

    const canCallerPlace = (authResult.activeRoles || []).some((r) => {
      if (r.role === "platform_admin" || r.role === "governance") {
        return (
          r.scope_type === "global" ||
          (r.scope_type === "cohort" && r.scope_id === cohortId)
        );
      }
      if (r.role === "curriculum_lead") {
        return (
          r.scope_type === "global" ||
          (r.scope_type === "cohort" && r.scope_id === cohortId)
        );
      }
      if (r.role === "track_lead") {
        if (r.scope_type === "global") return true;
        if (r.scope_type === "cohort") return r.scope_id === cohortId;
        if (r.scope_type === "track") {
          return offeringByTrackId.has(r.scope_id ?? "");
        }
        if (r.scope_type === "cohort_track") {
          return offeringMap.has(r.scope_id ?? "");
        }
        return false;
      }
      return false;
    });

    // 7. Assemble candidates
    const candidates: PlacementCandidateItem[] = (memberRows || []).map((m) => {
      const profile = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
      const currentPlacement = activePlacementByMember.get(m.id) ?? null;
      const placementHistory = placementHistoryByMember.get(m.id) ?? [];
      const trials = trialsByMember.get(m.id) ?? [];
      const preferences = preferencesByMember.get(m.id) ?? [];
      const diagnostic = diagnosticsByMember.get(m.id) ?? null;

      // Determine candidate status category
      let statusCategory: PlacementStatusCategory = "awaiting_review";
      let statusExplanation = "";

      if (m.status !== "active") {
        statusCategory = "ineligible";
        statusExplanation = `Student membership is ${m.status}. Only active students are eligible for placement.`;
      } else if (currentPlacement) {
        statusCategory = "placed";
        statusExplanation = `Placed in ${currentPlacement.trackName} (${currentPlacement.trackCode}).`;
      } else {
        // Unplaced active student: evaluate trials, preferences, and diagnostics
        const hasDiagnosticAssessed = diagnostic?.status === "assessed";
        const hasPreferences = preferences.length > 0;
        const hasTrials = trials.length > 0;

        // Check if top preference track is full
        const topPref = preferences[0];
        const topOffering = topPref
          ? offeringByTrackId.get(topPref.trackId)
          : null;
        const isTopTrackFull = topOffering ? topOffering.isAtCapacity : false;

        if (hasDiagnosticAssessed && hasPreferences && hasTrials) {
          if (isTopTrackFull) {
            statusCategory = "blocked_capacity";
            statusExplanation = `Preferred track (${topOffering?.name}) has reached full capacity (${topOffering?.capacity} seats). Review alternate choices or bridge plan.`;
          } else {
            statusCategory = "eligible";
            statusExplanation =
              "Readiness signals and preferences verified. Ready for placement decision.";
          }
        } else if (
          !hasDiagnosticAssessed &&
          diagnostic?.status === "submitted"
        ) {
          statusCategory = "awaiting_review";
          statusExplanation =
            "Onboarding diagnostic practical submitted and awaiting staff assessment.";
        } else if (!hasTrials && !hasPreferences) {
          statusCategory = "blocked_prerequisites";
          statusExplanation =
            "Student has not yet submitted track trials or ranked preferences.";
        } else {
          statusCategory = "awaiting_review";
          statusExplanation =
            "Prerequisites partially completed. Ready for lead review and bridge plan.";
        }
      }

      const isEligibleForPlacement =
        m.status === "active" && currentPlacement === null;
      const isEligibleForTransfer =
        m.status === "active" && currentPlacement !== null;

      let transferBlockReason: string | null = null;
      if (isEligibleForTransfer) {
        if (isLateTransferGovernanceOnly && !isCallerGovernance) {
          transferBlockReason =
            "Supported transfer window closed on Day 49. Late transfers require Governance approval.";
        }
      }

      return {
        membershipId: m.id,
        userId: m.user_id,
        fullName: profile?.full_name ?? "Student",
        displayName: profile?.display_name ?? null,
        academicYear: m.academic_year,
        membershipStatus: m.status,
        joinedAt: m.joined_at,
        currentPlacement,
        placementHistory,
        trials,
        preferences,
        diagnostic,
        statusCategory,
        statusExplanation,
        isEligibleForPlacement,
        isEligibleForTransfer,
        transferBlockReason,
      };
    });

    // 8. Compute Desk Summary Statistics
    const totalMembers = candidates.length;
    const placedCount = candidates.filter(
      (c) => c.statusCategory === "placed",
    ).length;
    const awaitingPlacementCount = candidates.filter(
      (c) => c.statusCategory === "eligible",
    ).length;
    const awaitingReviewCount = candidates.filter(
      (c) =>
        c.statusCategory === "awaiting_review" ||
        c.statusCategory === "blocked_prerequisites" ||
        c.statusCategory === "blocked_capacity",
    ).length;
    const ineligibleCount = candidates.filter(
      (c) => c.statusCategory === "ineligible",
    ).length;
    const transferredCount = candidates.filter(
      (c) => c.placementHistory.length > 0,
    ).length;

    return {
      cohortId,
      cohortCode: cohort.code,
      cohortName: cohort.name,
      programmeDay,
      transferCutoffDay: 49,
      placementTargetDay: 35,
      isTransferWindowOpen,
      isLateTransferGovernanceOnly,
      isCallerGovernance,
      canCallerPlace,
      tracks: offerings,
      candidates,
      summary: {
        totalMembers,
        placedCount,
        awaitingPlacementCount,
        awaitingReviewCount,
        ineligibleCount,
        transferredCount,
      },
    };
  } catch (err) {
    console.error("[GET_PLACEMENTS_DESK_UNEXPECTED_ERROR]", err);
    return null;
  }
}
