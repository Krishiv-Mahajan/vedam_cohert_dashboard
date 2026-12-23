"use client";

import React, { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { Search, CheckCircle2, Clock, ArrowRightLeft } from "lucide-react";
import { KpiSummaryStrip } from "./kpi-summary-strip";
import { PodManagementDrawer } from "./pod-management-drawer";
import { PlacementModal } from "./placement-modal";
import type {
  WorkPlacementsDeskData,
  PlacementLearnerItem,
} from "../types/pods";

interface WorkPlacementsWorkspaceProps {
  deskData: WorkPlacementsDeskData;
}

export function WorkPlacementsWorkspace({
  deskData,
}: WorkPlacementsWorkspaceProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTrackFilter, setSelectedTrackFilter] = useState<string>("all");
  const [selectedStatusFilter, setSelectedStatusFilter] =
    useState<string>("all");

  // Placement / Transfer Modal State
  const [activeModalLearner, setActiveModalLearner] =
    useState<PlacementLearnerItem | null>(null);
  const [isTransferMode, setIsTransferMode] = useState(false);

  // Filter learners
  const filteredLearners = useMemo(() => {
    return deskData.learners.filter((learner) => {
      // 1. Search Query
      if (searchQuery.trim().length > 0) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = learner.fullName.toLowerCase().includes(q);
        const matchesDisplay = (learner.displayName || "")
          .toLowerCase()
          .includes(q);
        const matchesPod = (learner.assignedPod?.podName || "")
          .toLowerCase()
          .includes(q);
        if (!matchesName && !matchesDisplay && !matchesPod) return false;
      }

      // 2. Track Filter
      if (selectedTrackFilter !== "all") {
        if (selectedTrackFilter === "unplaced") {
          if (learner.placedTrack !== null) return false;
        } else {
          if (learner.placedTrack?.cohortTrackId !== selectedTrackFilter) {
            return false;
          }
        }
      }

      // 3. Status Filter
      if (selectedStatusFilter !== "all") {
        if (selectedStatusFilter === "unplaced") {
          if (learner.placedTrack !== null) return false;
        } else if (selectedStatusFilter === "placed_no_pod") {
          if (!learner.placedTrack || learner.assignedPod !== null)
            return false;
        } else if (selectedStatusFilter === "fully_placed") {
          if (!learner.placedTrack || !learner.assignedPod) return false;
        }
      }

      return true;
    });
  }, [
    deskData.learners,
    searchQuery,
    selectedTrackFilter,
    selectedStatusFilter,
  ]);

  const handleRefresh = () => {
    router.refresh();
  };

  return (
    <div className="space-y-8">
      {/* 1. Header Banner */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Track &amp; Pod Placement Manager
            </h1>
            <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">
              W02
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Cohort:{" "}
            <span className="font-semibold text-slate-700">
              {deskData.cohortName} ({deskData.cohortCode})
            </span>
            {deskData.programmeDay !== null && (
              <> • Day {deskData.programmeDay} of 180</>
            )}{" "}
            • Single Primary Track Rule Enforced
          </p>
        </div>

        <div className="flex items-center gap-2">
          {deskData.isTransferWindowOpen ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Day 49 Transfer Window Open
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-3 py-1 text-xs font-medium text-amber-700">
              Late Transfer (Governance Only)
            </span>
          )}
        </div>
      </div>

      {/* 2. Uniform Crisp White KPI Cards */}
      <KpiSummaryStrip kpis={deskData.kpis} />

      {/* 3. Track Placement Desk & Student Roster */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Cohort Student Placements
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Searchable roster of active students showing readiness signals,
              placed primary tracks, and assigned pods.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Search Box */}
            <div className="relative">
              <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search students or pods..."
                className="w-56 rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-hidden sm:w-64"
              />
            </div>

            {/* Track Filter */}
            <select
              value={selectedTrackFilter}
              onChange={(e) => setSelectedTrackFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:outline-hidden"
            >
              <option value="all">All Tracks</option>
              <option value="unplaced">Unplaced Only</option>
              {deskData.tracks.map((t) => (
                <option key={t.cohortTrackId} value={t.cohortTrackId}>
                  {t.name} ({t.code})
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={selectedStatusFilter}
              onChange={(e) => setSelectedStatusFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700 focus:outline-hidden"
            >
              <option value="all">All Statuses</option>
              <option value="unplaced">Awaiting Track Placement</option>
              <option value="placed_no_pod">Placed in Track (No Pod)</option>
              <option value="fully_placed">Fully Placed (Track + Pod)</option>
            </select>
          </div>
        </div>

        {/* Students Table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/50 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
                <th className="px-4 py-3">Learner</th>
                <th className="px-4 py-3">Readiness Signals</th>
                <th className="px-4 py-3">Primary Track</th>
                <th className="px-4 py-3">Assigned Pod</th>
                <th className="px-4 py-3">Pod Mentor</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredLearners.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400">
                    No learners match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredLearners.map((learner) => (
                  <tr
                    key={learner.membershipId}
                    className="hover:bg-slate-50/50"
                  >
                    {/* Learner Name & Academic Year */}
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 font-bold text-slate-700">
                          {learner.fullName.charAt(0)}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">
                            {learner.fullName}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            Year {learner.academicYear} •{" "}
                            {learner.displayName
                              ? `@${learner.displayName}`
                              : "Student"}
                          </p>
                        </div>
                      </div>
                    </td>

                    {/* Readiness Signals */}
                    <td className="px-4 py-3.5">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                          <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                          <span>Trials: {learner.trialsCount} submitted</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          <Clock className="h-3 w-3 text-indigo-400" />
                          <span>Prefs: {learner.preferencesCount} ranked</span>
                        </div>
                      </div>
                    </td>

                    {/* Primary Track */}
                    <td className="px-4 py-3.5">
                      {learner.placedTrack ? (
                        <span className="inline-flex items-center rounded-md bg-indigo-50 px-2 py-1 font-semibold text-indigo-700">
                          {learner.placedTrack.trackName}
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-md bg-amber-50 px-2 py-1 font-medium text-amber-700">
                          Unplaced (Pending)
                        </span>
                      )}
                    </td>

                    {/* Assigned Pod */}
                    <td className="px-4 py-3.5">
                      {learner.assignedPod ? (
                        <div>
                          <p className="font-medium text-slate-900">
                            {learner.assignedPod.podName}
                          </p>
                          {learner.assignedPod.responsibility && (
                            <p className="text-[11px] text-slate-500">
                              {learner.assignedPod.responsibility}
                            </p>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">No Pod</span>
                      )}
                    </td>

                    {/* Pod Mentor */}
                    <td className="px-4 py-3.5">
                      {learner.assignedPod?.mentorName ? (
                        <span className="font-medium text-slate-700">
                          {learner.assignedPod.mentorName}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="px-4 py-3.5 text-right">
                      {learner.placedTrack ? (
                        <button
                          onClick={() => {
                            setActiveModalLearner(learner);
                            setIsTransferMode(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <ArrowRightLeft className="h-3 w-3 text-slate-400" />
                          Transfer
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            setActiveModalLearner(learner);
                            setIsTransferMode(false);
                          }}
                          className="rounded-xl bg-indigo-600 px-3 py-1 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
                        >
                          Place Track
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Pod & Mentor Roster Management */}
      <PodManagementDrawer
        cohortId={deskData.cohortId}
        tracks={deskData.tracks}
        pods={deskData.pods}
        learners={deskData.learners}
        availableMentors={deskData.availableMentors}
        onSuccess={handleRefresh}
      />

      {/* 5. Placement & Transfer Dialog */}
      {activeModalLearner && (
        <PlacementModal
          isOpen={Boolean(activeModalLearner)}
          onClose={() => setActiveModalLearner(null)}
          learner={activeModalLearner}
          tracks={deskData.tracks}
          isTransferMode={isTransferMode}
          onSuccess={handleRefresh}
        />
      )}
    </div>
  );
}
