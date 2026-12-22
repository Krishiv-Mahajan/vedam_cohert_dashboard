"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Users,
  Search,
  CheckCircle2,
  Clock,
  ArrowRightLeft,
  AlertTriangle,
  Sparkles,
  ChevronDown,
  ChevronUp,
  History,
  Filter,
} from "lucide-react";
import type {
  CohortPlacementDeskData,
  PlacementCandidateItem,
} from "../types/placements";
import { PlacementDecisionDialog } from "./placement-decision-dialog";
import { EmptyState } from "@/components/shared/EmptyState";

interface TrackPlacementDeskProps {
  deskData: CohortPlacementDeskData;
  canDecide?: boolean;
  currentUserId?: string | null;
}

export function TrackPlacementDesk({
  deskData,
  canDecide = true,
  currentUserId,
}: TrackPlacementDeskProps) {
  const router = useRouter();
  const [candidates, setCandidates] = useState<PlacementCandidateItem[]>(
    deskData.candidates,
  );
  const [tracks, setTracks] = useState(deskData.tracks);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [selectedTrack, setSelectedTrack] = useState<string>("all");
  const [selectedYear, setSelectedYear] = useState<string>("all");

  // Selection for Placement / Transfer Dialog
  const [activeDialog, setActiveDialog] = useState<{
    mode: "place" | "transfer";
    candidate: PlacementCandidateItem;
  } | null>(null);

  // Expanded candidate history
  const [expandedHistoryMemberIds, setExpandedHistoryMemberIds] = useState<
    Set<string>
  >(new Set());

  const toggleHistory = (membershipId: string) => {
    setExpandedHistoryMemberIds((prev) => {
      const next = new Set(prev);
      if (next.has(membershipId)) {
        next.delete(membershipId);
      } else {
        next.add(membershipId);
      }
      return next;
    });
  };

  // Filtered Candidates
  const filteredCandidates = useMemo(() => {
    return candidates.filter((c) => {
      // 1. Category filter
      if (selectedCategory !== "all") {
        if (c.statusCategory !== selectedCategory) return false;
      }

      // 2. Track filter
      if (selectedTrack !== "all") {
        if (selectedTrack === "unassigned") {
          if (c.currentPlacement !== null) return false;
        } else {
          if (c.currentPlacement?.trackId !== selectedTrack) return false;
        }
      }

      // 3. Year filter
      if (selectedYear !== "all") {
        if (String(c.academicYear) !== selectedYear) return false;
      }

      // 4. Search query
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = c.fullName.toLowerCase().includes(q);
        const matchesDisplayName = (c.displayName || "")
          .toLowerCase()
          .includes(q);
        const matchesTrack = (c.currentPlacement?.trackName || "")
          .toLowerCase()
          .includes(q);

        if (!matchesName && !matchesDisplayName && !matchesTrack) {
          return false;
        }
      }

      return true;
    });
  }, [candidates, selectedCategory, selectedTrack, selectedYear, searchQuery]);

  // Handle successful placement or transfer from dialog
  const handleSuccess = (
    membershipId: string,
    newCohortTrackId: string,
    mode: "place" | "transfer",
  ) => {
    const targetOffering = tracks.find((t) => t.id === newCohortTrackId);
    if (!targetOffering) {
      router.refresh();
      return;
    }

    setCandidates((prev) =>
      prev.map((c) => {
        if (c.membershipId !== membershipId) return c;

        const newPlacement = {
          id: "temp-" + Date.now(),
          cohortTrackId: newCohortTrackId,
          trackId: targetOffering.trackId,
          trackCode: targetOffering.code,
          trackName: targetOffering.name,
          status: "active" as const,
          readinessSummary: null,
          decisionReason: "Updated in Placement Desk",
          decidedBy: currentUserId ?? "",
          decidedByName: "Staff Member",
          startedAt: new Date().toISOString(),
        };

        const updatedHistory =
          mode === "transfer" && c.currentPlacement
            ? [
                {
                  id: c.currentPlacement.id,
                  cohortTrackId: c.currentPlacement.cohortTrackId,
                  trackId: c.currentPlacement.trackId,
                  trackCode: c.currentPlacement.trackCode,
                  trackName: c.currentPlacement.trackName,
                  status: "ended" as const,
                  readinessSummary: c.currentPlacement.readinessSummary,
                  decisionReason: c.currentPlacement.decisionReason,
                  decidedBy: c.currentPlacement.decidedBy,
                  decidedByName: c.currentPlacement.decidedByName,
                  startedAt: c.currentPlacement.startedAt,
                  endedAt: new Date().toISOString(),
                  endReason: "Transferred to " + targetOffering.name,
                },
                ...c.placementHistory,
              ]
            : c.placementHistory;

        return {
          ...c,
          currentPlacement: newPlacement,
          placementHistory: updatedHistory,
          statusCategory: "placed",
          statusExplanation: `Placed in ${targetOffering.name} (${targetOffering.code}).`,
          isEligibleForPlacement: false,
          isEligibleForTransfer: true,
        };
      }),
    );

    // Update track enrollment counts
    setTracks((prev) =>
      prev.map((t) => {
        if (t.id === newCohortTrackId) {
          const newPlaced = t.placedCount + 1;
          return {
            ...t,
            placedCount: newPlaced,
            remainingSeats:
              t.capacity !== null ? Math.max(0, t.capacity - newPlaced) : null,
            isAtCapacity: t.capacity !== null && newPlaced >= t.capacity,
          };
        }
        if (
          mode === "transfer" &&
          t.id === activeDialog?.candidate.currentPlacement?.cohortTrackId
        ) {
          const newPlaced = Math.max(0, t.placedCount - 1);
          return {
            ...t,
            placedCount: newPlaced,
            remainingSeats:
              t.capacity !== null ? Math.max(0, t.capacity - newPlaced) : null,
            isAtCapacity: t.capacity !== null && newPlaced >= t.capacity,
          };
        }
        return t;
      }),
    );

    router.refresh();
  };

  const { summary, programmeDay, transferCutoffDay, isCallerGovernance } =
    deskData;
  const isPastDay49 = programmeDay !== null && programmeDay > transferCutoffDay;
  const percentPlaced =
    summary.totalMembers > 0
      ? Math.round((summary.placedCount / summary.totalMembers) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* 1. Programme Day & Cutoff Milestone Banner */}
      <div className="rounded-2xl border border-purple-200 bg-linear-to-r from-purple-50/70 via-indigo-50/50 to-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-purple-700 text-white shadow-xs">
              <Users className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-foreground">
                  Track Selection &amp; Pod Placement Desk (F08 / W02)
                </h3>
                <span className="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                  {deskData.cohortCode}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Authoritative track assignment, capacity enforcement, and Day 49
                supported transfer workflow.
              </p>
            </div>
          </div>

          {/* Operational Day & Window Status Badges */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="rounded-xl border border-border bg-card px-3 py-1.5 shadow-card">
              <span className="text-muted-foreground">Programme Cadence: </span>
              <strong className="font-mono text-foreground">
                {programmeDay !== null ? `Day ${programmeDay}` : "Pre-Launch"}
              </strong>
              <span className="text-muted-foreground"> / 180</span>
            </div>

            <div
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 shadow-card ${
                isPastDay49
                  ? isCallerGovernance
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-rose-300 bg-rose-50 text-rose-900"
                  : "border-emerald-300 bg-emerald-50 text-emerald-900"
              }`}
            >
              {isPastDay49 ? (
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              ) : (
                <Clock className="h-3.5 w-3.5 text-emerald-600" />
              )}
              <span>
                {isPastDay49
                  ? isCallerGovernance
                    ? `Day 49 Cutoff Reached (Governance Override Active)`
                    : `Transfer Window Closed (Day 49 Passed)`
                  : `Transfer Window Open (Through Day ${transferCutoffDay})`}
              </span>
            </div>
          </div>
        </div>

        {/* Target Milestone Progress */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-purple-100/80 pt-3 text-xs text-muted-foreground">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-foreground">
              Day 35 Milestone Target:
            </span>
            <span>Confirm primary track and pod formation.</span>
          </div>
          <div className="flex items-center gap-2 font-medium">
            <span>Cohort Placement Progress:</span>
            <div className="h-2 w-32 overflow-hidden rounded-full bg-gray-200">
              <div
                className="h-2 rounded-full bg-purple-700 transition-all duration-300"
                style={{ width: `${percentPlaced}%` }}
              />
            </div>
            <span className="font-bold text-purple-900">{percentPlaced}%</span>
          </div>
        </div>
      </div>

      {/* 2. Key Metrics Scorecards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <div className="rounded-xl border border-border bg-card p-4 shadow-xs">
          <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            Total Members
          </span>
          <div className="mt-1 text-2xl font-bold text-foreground">
            {summary.totalMembers}
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Enrolled cohort
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-xs">
          <span className="text-[11px] font-medium tracking-wider text-emerald-800 uppercase">
            Actively Placed
          </span>
          <div className="mt-1 text-2xl font-bold text-emerald-950">
            {summary.placedCount}
          </div>
          <p className="mt-0.5 text-[11px] text-emerald-700">
            {percentPlaced}% of cohort
          </p>
        </div>

        <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-4 shadow-xs">
          <span className="text-[11px] font-medium tracking-wider text-purple-800 uppercase">
            Awaiting Placement
          </span>
          <div className="mt-1 text-2xl font-bold text-purple-950">
            {summary.awaitingPlacementCount}
          </div>
          <p className="mt-0.5 text-[11px] text-purple-700">Ready to place</p>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 shadow-xs">
          <span className="text-[11px] font-medium tracking-wider text-amber-800 uppercase">
            Prerequisites Pending
          </span>
          <div className="mt-1 text-2xl font-bold text-amber-950">
            {summary.awaitingReviewCount}
          </div>
          <p className="mt-0.5 text-[11px] text-amber-700">
            Trials/Diagnostics
          </p>
        </div>

        <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-xs">
          <span className="text-[11px] font-medium tracking-wider text-indigo-800 uppercase">
            Transfers Recorded
          </span>
          <div className="mt-1 text-2xl font-bold text-indigo-950">
            {summary.transferredCount}
          </div>
          <p className="mt-0.5 text-[11px] text-indigo-700">
            History preserved
          </p>
        </div>

        <div className="rounded-xl border border-border bg-muted p-4 shadow-xs">
          <span className="text-[11px] font-medium tracking-wider text-muted-foreground uppercase">
            Inactive / Ineligible
          </span>
          <div className="mt-1 text-2xl font-bold text-foreground">
            {summary.ineligibleCount}
          </div>
          <p className="mt-0.5 text-[11px] text-muted-foreground">
            Paused or exited
          </p>
        </div>
      </div>

      {/* 3. Track Offerings & Capacity Cards */}
      <div className="rounded-xl border border-border bg-card p-5 shadow-xs">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div>
            <h4 className="text-sm font-bold text-foreground">
              Track Capacity &amp; Allocation Integrity (4 Tracks)
            </h4>
            <p className="text-xs text-muted-foreground">
              Live enrollment counts vs authoritative capacity caps.
            </p>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {tracks.map((track) => {
            const isFull = track.isAtCapacity;
            const fillPercent =
              track.capacity !== null && track.capacity > 0
                ? Math.min(
                    100,
                    Math.round((track.placedCount / track.capacity) * 100),
                  )
                : 0;

            return (
              <div
                key={track.id}
                className={`rounded-xl border p-4 transition-all ${
                  isFull
                    ? "border-rose-200 bg-rose-50/30"
                    : "border-border bg-card"
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <h5 className="text-xs font-bold text-foreground sm:text-sm">
                      {track.name}
                    </h5>
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {track.code}
                    </span>
                  </div>
                  <span
                    className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      isFull
                        ? "bg-rose-100 text-rose-800"
                        : track.status === "open"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-gray-100 text-foreground"
                    }`}
                  >
                    {isFull ? "Full" : track.status}
                  </span>
                </div>

                <div className="mt-3 flex items-baseline justify-between text-xs">
                  <span className="text-muted-foreground">Enrolled:</span>
                  <span className="text-sm font-bold text-foreground">
                    {track.placedCount}{" "}
                    <span className="text-xs font-normal text-muted-foreground">
                      {track.capacity !== null
                        ? `/ ${track.capacity} seats`
                        : "(unlimited)"}
                    </span>
                  </span>
                </div>

                {track.capacity !== null && (
                  <div className="mt-2">
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                      <div
                        className={`h-1.5 rounded-full ${
                          isFull
                            ? "bg-rose-600"
                            : fillPercent > 80
                              ? "bg-amber-500"
                              : "bg-emerald-600"
                        }`}
                        style={{ width: `${fillPercent}%` }}
                      />
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
                      <span>{fillPercent}% filled</span>
                      <span>
                        {track.remainingSeats !== null
                          ? `${track.remainingSeats} remaining`
                          : "unlimited"}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Filter Bar & Candidate Search */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search candidates by name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-border bg-card py-2 pr-4 pl-9 text-xs text-foreground placeholder-gray-400 focus:border-purple-600 focus:outline-hidden"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Status Filter */}
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Filter className="h-3.5 w-3.5 text-muted-foreground" />
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
            >
              <option value="all">All Placement Statuses</option>
              <option value="eligible">Eligible (Awaiting Placement)</option>
              <option value="placed">Actively Placed</option>
              <option value="awaiting_review">Awaiting Review</option>
              <option value="blocked_capacity">Blocked by Capacity</option>
              <option value="blocked_prerequisites">
                Blocked by Prerequisites
              </option>
              <option value="ineligible">Ineligible (Inactive)</option>
            </select>
          </div>

          {/* Track Filter */}
          <select
            value={selectedTrack}
            onChange={(e) => setSelectedTrack(e.target.value)}
            className="rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
          >
            <option value="all">All Tracks</option>
            <option value="unassigned">Unassigned Only</option>
            {tracks.map((t) => (
              <option key={t.trackId} value={t.trackId}>
                {t.name}
              </option>
            ))}
          </select>

          {/* Academic Year Filter */}
          <select
            value={selectedYear}
            onChange={(e) => setSelectedYear(e.target.value)}
            className="rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:outline-hidden"
          >
            <option value="all">All Years</option>
            <option value="1">Year 1</option>
            <option value="2">Year 2</option>
            <option value="3">Year 3</option>
            <option value="4">Year 4</option>
            <option value="5">Year 5</option>
          </select>
        </div>
      </div>

      {/* 5. Placement Candidate Roster */}
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        {filteredCandidates.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-muted/80 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                <tr>
                  <th className="px-4 py-3">Student Name</th>
                  <th className="px-3 py-3">Diagnostic (F04)</th>
                  <th className="px-3 py-3">Trials &amp; Preferences</th>
                  <th className="px-3 py-3">Current Track</th>
                  <th className="px-3 py-3">Placement Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredCandidates.map((candidate) => {
                  const isExpanded = expandedHistoryMemberIds.has(
                    candidate.membershipId,
                  );
                  const isPlaced = candidate.currentPlacement !== null;

                  return (
                    <React.Fragment key={candidate.membershipId}>
                      <tr className="transition-colors hover:bg-muted/70">
                        {/* Student Name */}
                        <td className="px-4 py-3 font-medium text-foreground">
                          <div className="flex items-center gap-2">
                            <div>
                              <div className="font-semibold text-foreground">
                                {candidate.fullName}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                Year {candidate.academicYear} • Joined{" "}
                                {new Date(
                                  candidate.joinedAt,
                                ).toLocaleDateString("en-IN", {
                                  timeZone: "Asia/Kolkata",
                                })}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Diagnostic Readiness */}
                        <td className="px-3 py-3">
                          {candidate.diagnostic ? (
                            <div className="space-y-0.5">
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold capitalize ${
                                  candidate.diagnostic.recommendedPathway ===
                                  "accelerated"
                                    ? "bg-purple-100 text-purple-800"
                                    : "bg-blue-100 text-blue-800"
                                }`}
                              >
                                <Sparkles className="h-3 w-3" />
                                {candidate.diagnostic.recommendedPathway ??
                                  "Standard"}
                              </span>
                              <div className="font-mono text-[10px] text-muted-foreground uppercase">
                                Status:{" "}
                                <strong>{candidate.diagnostic.status}</strong>
                              </div>
                            </div>
                          ) : (
                            <span className="text-[11px] text-muted-foreground italic">
                              Not assessed
                            </span>
                          )}
                        </td>

                        {/* Station Trials & Preferences */}
                        <td className="px-3 py-3">
                          <div className="space-y-0.5">
                            <div className="text-foreground">
                              Trials: <strong>{candidate.trials.length}</strong>
                              /2
                            </div>
                            {candidate.preferences.length > 0 ? (
                              <div className="text-[11px] font-medium text-purple-900">
                                #1: {candidate.preferences[0].trackName}
                              </div>
                            ) : (
                              <span className="text-[11px] text-muted-foreground italic">
                                No preferences
                              </span>
                            )}
                          </div>
                        </td>

                        {/* Current Placement */}
                        <td className="px-3 py-3">
                          {isPlaced ? (
                            <div>
                              <span className="inline-flex items-center gap-1 rounded-md bg-purple-100 px-2 py-0.5 text-xs font-bold text-purple-900">
                                {candidate.currentPlacement?.trackName}
                              </span>
                              <div className="mt-0.5 text-[10px] text-muted-foreground">
                                Started:{" "}
                                {new Date(
                                  candidate.currentPlacement!.startedAt,
                                ).toLocaleDateString("en-IN", {
                                  timeZone: "Asia/Kolkata",
                                })}
                              </div>
                            </div>
                          ) : (
                            <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-muted-foreground">
                              Unplaced
                            </span>
                          )}
                        </td>

                        {/* Placement Status Category */}
                        <td className="px-3 py-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              candidate.statusCategory === "placed"
                                ? "bg-emerald-100 text-emerald-800"
                                : candidate.statusCategory === "eligible"
                                  ? "bg-purple-100 text-purple-800"
                                  : candidate.statusCategory ===
                                      "blocked_capacity"
                                    ? "bg-rose-100 text-rose-800"
                                    : candidate.statusCategory ===
                                        "blocked_prerequisites"
                                      ? "bg-amber-100 text-amber-800"
                                      : candidate.statusCategory ===
                                          "awaiting_review"
                                        ? "bg-blue-100 text-blue-800"
                                        : "bg-gray-100 text-muted-foreground"
                            }`}
                          >
                            {candidate.statusCategory === "placed" && (
                              <CheckCircle2 className="h-3 w-3" />
                            )}
                            {candidate.statusCategory === "eligible" && (
                              <Clock className="h-3 w-3" />
                            )}
                            {candidate.statusCategory ===
                              "blocked_capacity" && (
                              <AlertTriangle className="h-3 w-3" />
                            )}
                            <span className="capitalize">
                              {candidate.statusCategory.replace("_", " ")}
                            </span>
                          </span>
                        </td>

                        {/* Actions */}
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {candidate.placementHistory.length > 0 && (
                              <button
                                onClick={() =>
                                  toggleHistory(candidate.membershipId)
                                }
                                className="flex items-center gap-1 rounded-lg border border-border bg-card px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-muted"
                              >
                                <History className="h-3 w-3" />
                                <span>
                                  History ({candidate.placementHistory.length})
                                </span>
                                {isExpanded ? (
                                  <ChevronUp className="h-3 w-3" />
                                ) : (
                                  <ChevronDown className="h-3 w-3" />
                                )}
                              </button>
                            )}

                            {isPlaced ? (
                              <button
                                onClick={() =>
                                  setActiveDialog({
                                    mode: "transfer",
                                    candidate,
                                  })
                                }
                                disabled={
                                  !canDecide ||
                                  candidate.membershipStatus !== "active" ||
                                  (isPastDay49 && !isCallerGovernance)
                                }
                                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                                  !canDecide ||
                                  candidate.membershipStatus !== "active" ||
                                  (isPastDay49 && !isCallerGovernance)
                                    ? "cursor-not-allowed bg-gray-100 text-muted-foreground"
                                    : "bg-amber-100 text-amber-800 hover:bg-amber-200"
                                }`}
                              >
                                <ArrowRightLeft className="h-3 w-3" />
                                <span>Transfer</span>
                              </button>
                            ) : (
                              <button
                                onClick={() =>
                                  setActiveDialog({
                                    mode: "place",
                                    candidate,
                                  })
                                }
                                disabled={
                                  !canDecide ||
                                  candidate.membershipStatus !== "active"
                                }
                                className={`flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold text-white transition-colors ${
                                  !canDecide ||
                                  candidate.membershipStatus !== "active"
                                    ? "cursor-not-allowed bg-gray-300"
                                    : "bg-purple-700 shadow-card hover:bg-purple-800"
                                }`}
                              >
                                <Users className="h-3 w-3" />
                                <span>Place in Track</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {/* Expandable Placement History */}
                      {isExpanded && (
                        <tr className="bg-muted/50">
                          <td
                            colSpan={6}
                            className="border-t border-border px-6 py-3"
                          >
                            <div className="space-y-2 rounded-lg border border-border bg-card p-3">
                              <span className="text-[11px] font-bold tracking-wider text-foreground uppercase">
                                Placement &amp; Transfer Audit History
                              </span>
                              <div className="divide-y divide-gray-100 text-xs">
                                {candidate.placementHistory.map((h) => (
                                  <div
                                    key={h.id}
                                    className="flex items-start justify-between py-2"
                                  >
                                    <div>
                                      <div className="flex items-center gap-2">
                                        <span className="font-semibold text-foreground">
                                          {h.trackName} ({h.trackCode})
                                        </span>
                                        <span className="py-0.2 rounded bg-gray-100 px-1.5 font-mono text-[9px] text-muted-foreground uppercase">
                                          Ended
                                        </span>
                                      </div>
                                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                                        Reason: {h.endReason}
                                      </p>
                                    </div>
                                    <div className="text-right text-[11px] text-muted-foreground">
                                      <div>
                                        Ended:{" "}
                                        {new Date(h.endedAt).toLocaleDateString(
                                          "en-IN",
                                          {
                                            timeZone: "Asia/Kolkata",
                                          },
                                        )}
                                      </div>
                                      <div>
                                        By: {h.decidedByName ?? h.decidedBy}
                                      </div>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={Users}
            title="No placement candidates found"
            description="No candidates match your current filter criteria."
          />
        )}
      </div>

      {/* 6. Placement / Transfer Dialog Modal */}
      {activeDialog && (
        <PlacementDecisionDialog
          mode={activeDialog.mode}
          candidate={activeDialog.candidate}
          tracks={tracks}
          programmeDay={programmeDay}
          transferCutoffDay={transferCutoffDay}
          isGovernance={isCallerGovernance}
          canDecide={canDecide}
          currentUserId={currentUserId}
          isOpen={true}
          onClose={() => setActiveDialog(null)}
          onSuccess={handleSuccess}
        />
      )}
    </div>
  );
}
