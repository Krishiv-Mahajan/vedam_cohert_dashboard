import { createClient } from "@/lib/supabase/server";
import type { UserAuthorizationResult } from "@/features/identity/queries/get-user-authorization";
import {
  canAccessProgrammeHealth,
  hasGlobalAdmin,
} from "../utils/admin-authorization";

export interface ReportingCohortOption {
  id: string;
  code: string;
  name: string;
  status: string;
  intakeNumber: number;
}

export interface ReportingTrackOption {
  id: string;
  code: string;
  name: string;
}

export interface ReportingFilterOptions {
  cohorts: ReportingCohortOption[];
  tracks: ReportingTrackOption[];
  effectiveCohortId: string | null;
  effectiveTrackId: string | null;
  isTrackLead: boolean;
  canChangeCohort: boolean;
  canChangeTrack: boolean;
}

/**
 * Resolves authorized cohort and track filter options for F29 Programme Health Reporting.
 * Strictly respects caller's role grants and prevents cross-cohort or cross-track parameter leakage.
 */
export async function getAuthorizedReportingFilterOptions(
  auth: UserAuthorizationResult,
  requestedCohortId?: string,
  requestedTrackId?: string,
): Promise<ReportingFilterOptions> {
  const emptyResult: ReportingFilterOptions = {
    cohorts: [],
    tracks: [],
    effectiveCohortId: null,
    effectiveTrackId: null,
    isTrackLead: false,
    canChangeCohort: false,
    canChangeTrack: false,
  };

  if (!canAccessProgrammeHealth(auth)) {
    return emptyResult;
  }

  const supabase = await createClient();
  const activeRoles = auth.activeRoles || [];

  const isGlobalStaff =
    hasGlobalAdmin(auth) ||
    activeRoles.some(
      (r) =>
        (r.role === "governance" || r.role === "curriculum_lead") &&
        r.scope_type === "global",
    );

  const cohortGrants = activeRoles.filter(
    (r) =>
      (r.role === "governance" || r.role === "curriculum_lead") &&
      r.scope_type === "cohort" &&
      Boolean(r.scope_id),
  );

  const trackLeadGrants = activeRoles.filter((r) => r.role === "track_lead");
  const isPureTrackLead =
    trackLeadGrants.length > 0 && !isGlobalStaff && cohortGrants.length === 0;

  // 1. Resolve Authorized Cohorts
  let authorizedCohortIds: string[] | null = null; // null means all cohorts
  let resolvedCohortTracks: Array<{
    id: string;
    cohort_id: string;
    track_id: string;
  }> = [];

  if (!isGlobalStaff) {
    const ids = new Set<string>();

    for (const g of cohortGrants) {
      if (g.scope_id) ids.add(g.scope_id);
    }

    // Resolve stored cohort_tracks row UUIDs for cohort_track grants
    const cohortTrackIds = trackLeadGrants
      .filter((tg) => tg.scope_type === "cohort_track" && tg.scope_id)
      .map((tg) => tg.scope_id as string);

    if (cohortTrackIds.length > 0) {
      const { data: ctData } = await supabase
        .from("cohort_tracks")
        .select("id, cohort_id, track_id")
        .in("id", cohortTrackIds);
      if (ctData) {
        resolvedCohortTracks = ctData;
        for (const ct of ctData) {
          ids.add(ct.cohort_id);
        }
      }
    }

    // Fallback for string-delimited scope ids or direct track grants
    for (const tg of trackLeadGrants) {
      if (
        tg.scope_type === "cohort_track" &&
        tg.scope_id &&
        tg.scope_id.includes(":")
      ) {
        ids.add(tg.scope_id.split(":")[0]);
      }
    }

    // If track lead has pure 'track' scope without cohort specified, query cohorts offering that track
    const trackScopeIds = trackLeadGrants
      .filter((tg) => tg.scope_type === "track" && tg.scope_id)
      .map((tg) => tg.scope_id as string);

    if (trackScopeIds.length > 0) {
      const { data: ctData } = await supabase
        .from("cohort_tracks")
        .select("cohort_id")
        .in("track_id", trackScopeIds);

      if (ctData) {
        for (const ct of ctData) {
          ids.add(ct.cohort_id);
        }
      }
    }

    authorizedCohortIds = Array.from(ids);
  }

  // Query cohorts from database
  let cohortsQuery = supabase
    .from("cohorts")
    .select("id, code, name, status, intake_number")
    .order("intake_number", { ascending: true });

  if (authorizedCohortIds !== null) {
    if (authorizedCohortIds.length === 0) {
      // If track lead has pure 'track' scope without cohort specified, query cohorts offering that track
      const trackScopeIds = trackLeadGrants
        .filter((tg) => tg.scope_type === "track" && tg.scope_id)
        .map((tg) => tg.scope_id as string);

      if (trackScopeIds.length > 0) {
        const { data: ctData } = await supabase
          .from("cohort_tracks")
          .select("cohort_id")
          .in("track_id", trackScopeIds);

        const foundCohortIds = Array.from(
          new Set((ctData || []).map((ct) => ct.cohort_id)),
        );
        if (foundCohortIds.length > 0) {
          cohortsQuery = cohortsQuery.in("id", foundCohortIds);
        } else {
          cohortsQuery = cohortsQuery.in("id", [
            "00000000-0000-0000-0000-000000000000",
          ]);
        }
      } else {
        cohortsQuery = cohortsQuery.in("id", [
          "00000000-0000-0000-0000-000000000000",
        ]);
      }
    } else {
      cohortsQuery = cohortsQuery.in("id", authorizedCohortIds);
    }
  }

  const { data: cohortsData } = await cohortsQuery;
  const cohorts: ReportingCohortOption[] = (cohortsData || []).map((c) => ({
    id: c.id,
    code: c.code,
    name: c.name,
    status: c.status,
    intakeNumber: c.intake_number,
  }));

  if (cohorts.length === 0) {
    return emptyResult;
  }

  // Resolve Effective Cohort ID
  let effectiveCohortId: string = cohorts[0].id;
  if (requestedCohortId && cohorts.some((c) => c.id === requestedCohortId)) {
    effectiveCohortId = requestedCohortId;
  }

  // 2. Resolve Authorized Tracks for Effective Cohort
  const { data: ctRows } = await supabase
    .from("cohort_tracks")
    .select("track_id")
    .eq("cohort_id", effectiveCohortId);

  const cohortTrackIds = (ctRows || []).map((ct) => ct.track_id);

  let tracks: ReportingTrackOption[] = [];
  if (cohortTrackIds.length > 0) {
    const { data: tracksData } = await supabase
      .from("tracks")
      .select("id, code, name, sort_order")
      .in("id", cohortTrackIds)
      .order("sort_order", { ascending: true });

    tracks = (tracksData || []).map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
    }));
  }

  // If Track Lead, strictly constrain tracks to their assigned track grant
  let effectiveTrackId: string | null = null;
  let canChangeTrack = true;

  if (isPureTrackLead) {
    const assignedTrackIds = new Set<string>();

    for (const tg of trackLeadGrants) {
      if (tg.scope_type === "track" && tg.scope_id) {
        assignedTrackIds.add(tg.scope_id);
      } else if (tg.scope_type === "cohort_track" && tg.scope_id) {
        const found = resolvedCohortTracks.find((ct) => ct.id === tg.scope_id);
        if (found && found.cohort_id === effectiveCohortId) {
          assignedTrackIds.add(found.track_id);
        } else if (tg.scope_id.includes(":")) {
          const [cId, tId] = tg.scope_id.split(":");
          if (cId === effectiveCohortId) assignedTrackIds.add(tId);
        } else {
          assignedTrackIds.add(tg.scope_id);
        }
      } else if (tg.scope_type === "global") {
        for (const tr of tracks) assignedTrackIds.add(tr.id);
      }
    }

    // Filter tracks to only those assigned
    tracks = tracks.filter((t) => assignedTrackIds.has(t.id));
    canChangeTrack = tracks.length > 1;

    // Track lead MUST have a valid track selected; cohort-wide view is forbidden
    if (requestedTrackId && tracks.some((t) => t.id === requestedTrackId)) {
      effectiveTrackId = requestedTrackId;
    } else {
      effectiveTrackId = tracks[0]?.id || null;
    }
  } else {
    // Non-track lead (governance, curriculum lead, admin)
    // Can view all tracks (null) or a specific track
    if (requestedTrackId && tracks.some((t) => t.id === requestedTrackId)) {
      effectiveTrackId = requestedTrackId;
    } else {
      effectiveTrackId = null; // Default to cohort-wide / all tracks
    }
  }

  return {
    cohorts,
    tracks,
    effectiveCohortId,
    effectiveTrackId,
    isTrackLead: isPureTrackLead,
    canChangeCohort: cohorts.length > 1,
    canChangeTrack,
  };
}
