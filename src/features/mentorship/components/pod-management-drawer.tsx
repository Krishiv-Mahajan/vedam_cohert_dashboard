"use client";

import React, { useState } from "react";
import {
  createPod,
  assignStudentToPod,
  assignPodMentor,
} from "../actions/manage-pods";
import type {
  PodItem,
  CohortPodTrackOption,
  PlacementLearnerItem,
} from "../types/pods";

interface PodManagementDrawerProps {
  cohortId: string;
  tracks: CohortPodTrackOption[];
  pods: PodItem[];
  learners: PlacementLearnerItem[];
  availableMentors: Array<{
    userId: string;
    fullName: string;
    displayName: string | null;
  }>;
  onSuccess: () => void;
}

export function PodManagementDrawer({
  cohortId,
  tracks,
  pods,
  learners,
  availableMentors,
  onSuccess,
}: PodManagementDrawerProps) {
  const [selectedPodId, setSelectedPodId] = useState<string | null>(
    pods[0]?.id || null,
  );
  const [showCreatePod, setShowCreatePod] = useState(false);
  const [showAssignMember, setShowAssignMember] = useState(false);
  const [showAssignMentor, setShowAssignMentor] = useState(false);

  // Create Pod Form State
  const [newPodName, setNewPodName] = useState("");
  const [newPodTrackId, setNewPodTrackId] = useState(
    tracks[0]?.cohortTrackId || "",
  );
  const [newPodCharter, setNewPodCharter] = useState("");
  const [newPodCapacity, setNewPodCapacity] = useState<number>(6);

  // Assign Student Form State
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [memberReason, setMemberReason] = useState("");
  const [memberResponsibility, setMemberResponsibility] = useState("");

  // Assign Mentor Form State
  const [selectedMentorUserId, setSelectedMentorUserId] = useState(
    availableMentors[0]?.userId || "",
  );
  const [mentorReason, setMentorReason] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const activePod = pods.find((p) => p.id === selectedPodId) || pods[0] || null;

  // Filter candidates eligible for this pod (active, placed in the pod's track, not currently in this pod)
  const eligibleStudentsForPod = activePod
    ? learners.filter(
        (l) =>
          l.membershipStatus === "active" &&
          l.placedTrack?.cohortTrackId === activePod.cohortTrackId &&
          l.assignedPod?.podId !== activePod.id,
      )
    : [];

  const handleCreatePod = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);
    const trimmedName = newPodName.trim();
    if (!trimmedName) {
      setError("Pod name is required.");
      return;
    }
    if (trimmedName.length > 120) {
      setError("Pod name must be between 1 and 120 characters.");
      return;
    }

    setLoading(true);
    try {
      const res = await createPod({
        cohortId,
        cohortTrackId: newPodTrackId,
        name: trimmedName,
        charter: newPodCharter.trim() || null,
        capacity: newPodCapacity || null,
      });

      if (!res.success) {
        setError(res.fieldErrors?.name || res.error || "Failed to create pod.");
        return;
      }

      setNewPodName("");
      setNewPodCharter("");
      setShowCreatePod(false);
      setSuccessMessage("Pod created successfully.");
      onSuccess();
    } catch {
      setError("Failed to create pod. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleAssignStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePod || !selectedMemberId) return;
    setError(null);
    setSuccessMessage(null);

    if (!memberReason.trim()) {
      setError("Assignment reason is required.");
      return;
    }

    setLoading(true);
    const res = await assignStudentToPod({
      membershipId: selectedMemberId,
      podId: activePod.id,
      reason: memberReason.trim(),
      responsibility: memberResponsibility.trim() || null,
    });

    setLoading(false);
    if (!res.success) {
      setError(res.error || "Failed to assign student to pod.");
      return;
    }

    setSelectedMemberId("");
    setMemberReason("");
    setMemberResponsibility("");
    setShowAssignMember(false);
    setSuccessMessage("Learner assigned to pod.");
    onSuccess();
  };

  const handleAssignMentor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePod || !selectedMentorUserId) return;
    setError(null);
    setSuccessMessage(null);

    if (!mentorReason.trim()) {
      setError("Mentor grant reason is required.");
      return;
    }

    setLoading(true);
    const res = await assignPodMentor({
      podId: activePod.id,
      cohortId,
      userId: selectedMentorUserId,
      reason: mentorReason.trim(),
    });

    setLoading(false);
    if (!res.success) {
      setError(res.error || "Failed to submit pod mentor request.");
      return;
    }

    setMentorReason("");
    setShowAssignMentor(false);
    setSuccessMessage(
      res.message || "Mentor assignment request submitted for approval.",
    );
    onSuccess();
  };

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs">
      <div className="flex flex-col gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Pod &amp; Mentor Roster
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Form mixed-year pods, assign designated mentors (MEN), and manage
            student allocation within primary tracks.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setError(null);
            setSuccessMessage(null);
            setShowCreatePod(true);
          }}
          className="inline-flex cursor-pointer items-center justify-center rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800"
        >
          + Create Pod
        </button>
      </div>

      {error && !showCreatePod && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700">
          {error}
        </div>
      )}

      {successMessage && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
          {successMessage}
        </div>
      )}

      {/* Pod Selection Strip */}
      <div className="-mx-1 mt-4 flex gap-3 overflow-x-auto px-1 py-1.5">
        {pods.length === 0 ? (
          <div className="rounded-lg border border-dashed border-slate-200 p-4 text-xs text-slate-500">
            No pods have been formed yet in this cohort. Click &quot;Create
            Pod&quot; to begin.
          </div>
        ) : (
          pods.map((p) => {
            const isSelected = activePod?.id === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPodId(p.id)}
                className={`flex shrink-0 cursor-pointer flex-col items-start rounded-lg border px-4 py-3 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 ${
                  isSelected
                    ? "border-indigo-600 bg-indigo-50/60 shadow-xs ring-1 ring-indigo-600 ring-inset"
                    : "border-slate-200/90 bg-white hover:border-slate-300 hover:bg-slate-50/80"
                }`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`text-xs font-bold ${
                      isSelected ? "text-indigo-950" : "text-slate-900"
                    }`}
                  >
                    {p.name}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      isSelected
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {p.trackName}
                  </span>
                </div>
                <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-500">
                  <span className="font-medium text-slate-600">
                    {p.activeMemberCount}
                    {p.capacity ? `/${p.capacity}` : ""} members
                  </span>
                  <span className="text-slate-300">•</span>
                  <span>
                    {p.mentor
                      ? p.mentor.fullName
                      : p.pendingMentorRequest
                        ? `Pending: ${p.pendingMentorRequest.mentorName}`
                        : "No Mentor"}
                  </span>
                </div>
              </button>
            );
          })
        )}
      </div>

      {/* Active Pod Detail Workspace */}
      {activePod && (
        <div className="mt-6 rounded-2xl border border-slate-100 bg-slate-50/60 p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  {activePod.name}
                </h3>
                <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-medium text-indigo-700">
                  {activePod.trackName} ({activePod.trackCode})
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                    activePod.status === "active"
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {activePod.status}
                </span>
              </div>
              {activePod.charter && (
                <p className="mt-1 max-w-2xl text-xs text-slate-600">
                  {activePod.charter}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAssignMentor(true)}
                className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {activePod.mentor
                  ? "Change Mentor"
                  : activePod.pendingMentorRequest
                    ? "Request Another Mentor"
                    : "Assign Mentor"}
              </button>
              <button
                type="button"
                onClick={() => setShowAssignMember(true)}
                className="cursor-pointer rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
              >
                + Add Learner
              </button>
            </div>
          </div>

          {/* Pod Mentor Banner */}
          <div className="mt-4 flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-bold text-indigo-700">
                {activePod.mentor
                  ? activePod.mentor.fullName.charAt(0)
                  : activePod.pendingMentorRequest
                    ? activePod.pendingMentorRequest.mentorName.charAt(0)
                    : "?"}
              </div>
              <div>
                <p className="text-xs font-bold text-slate-900">
                  Pod Mentor:{" "}
                  {activePod.mentor
                    ? activePod.mentor.fullName
                    : activePod.pendingMentorRequest
                      ? `${activePod.pendingMentorRequest.mentorName} (Requested)`
                      : "Unassigned"}
                </p>
                <p className="text-[11px] text-slate-500">
                  {activePod.mentor
                    ? `Role grant active since ${new Date(activePod.mentor.validFrom).toLocaleDateString()}`
                    : activePod.pendingMentorRequest
                      ? `Request submitted on ${new Date(activePod.pendingMentorRequest.requestedAt).toLocaleDateString()} — awaiting Governance approval`
                      : "Assign a mentor to conduct weekly check-ins and oversee blockers"}
                </p>
              </div>
            </div>

            {activePod.pendingMentorRequest && (
              <span className="inline-flex shrink-0 items-center rounded-full bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-700 ring-1 ring-amber-200/80 ring-inset">
                Pending Governance Approval
              </span>
            )}
          </div>

          {/* Members Table */}
          <div className="mt-4">
            <h4 className="text-xs font-semibold text-slate-700">
              Pod Members ({activePod.members.length}
              {activePod.capacity ? ` / ${activePod.capacity}` : ""})
            </h4>
            <div className="mt-2 divide-y divide-slate-100 rounded-xl border border-slate-200/80 bg-white">
              {activePod.members.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  No learners assigned to this pod yet.
                </div>
              ) : (
                activePod.members.map((m) => (
                  <div
                    key={m.membershipId}
                    className="flex items-center justify-between p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-slate-900">
                        {m.fullName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Year {m.academicYear} • Joined{" "}
                        {new Date(m.startedAt).toLocaleDateString()}
                      </p>
                    </div>
                    <div>
                      {m.responsibility ? (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700">
                          {m.responsibility}
                        </span>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          General Member
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* CREATE POD MODAL */}
      {showCreatePod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Create New Pod
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Form a collaborative student pod within a specific cohort track.
            </p>

            {error && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleCreatePod} className="mt-4 space-y-3">
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700">
                    Pod Name <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {newPodName.length}/120
                  </span>
                </div>
                <input
                  type="text"
                  value={newPodName}
                  onChange={(e) => setNewPodName(e.target.value)}
                  placeholder="e.g. Atlas Pod, Cygnus Alpha"
                  maxLength={120}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Track Focus <span className="text-rose-500">*</span>
                </label>
                <select
                  value={newPodTrackId}
                  onChange={(e) => setNewPodTrackId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                >
                  {tracks.map((t) => (
                    <option key={t.cohortTrackId} value={t.cohortTrackId}>
                      {t.name} ({t.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Capacity (Max Members)
                </label>
                <input
                  type="number"
                  value={newPodCapacity}
                  onChange={(e) => setNewPodCapacity(Number(e.target.value))}
                  min={1}
                  max={20}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Pod Charter / Mission
                </label>
                <textarea
                  value={newPodCharter}
                  onChange={(e) => setNewPodCharter(e.target.value)}
                  rows={2}
                  placeholder="Brief description of pod goals and peer norms..."
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm text-slate-900 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setShowCreatePod(false);
                  }}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {loading ? "Creating..." : "Create Pod"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN STUDENT MODAL */}
      {showAssignMember && activePod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Assign Learner to {activePod.name}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Learners must be placed in {activePod.trackName} to join this pod.
            </p>

            <form onSubmit={handleAssignStudent} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Select Eligible Learner{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                  required
                >
                  <option value="">-- Choose a learner --</option>
                  {eligibleStudentsForPod.map((s) => (
                    <option key={s.membershipId} value={s.membershipId}>
                      {s.fullName} (Year {s.academicYear})
                      {s.assignedPod
                        ? ` [Currently in ${s.assignedPod.podName}]`
                        : " [Unassigned]"}
                    </option>
                  ))}
                </select>
                {eligibleStudentsForPod.length === 0 && (
                  <p className="mt-1 text-[11px] text-amber-600">
                    No unassigned learners currently placed in{" "}
                    {activePod.trackName}. Place learners into this track first.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Pod Responsibility (Optional)
                </label>
                <input
                  type="text"
                  value={memberResponsibility}
                  onChange={(e) => setMemberResponsibility(e.target.value)}
                  placeholder="e.g. Frontend Lead, Repo Coordinator"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Assignment Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={memberReason}
                  onChange={(e) => setMemberReason(e.target.value)}
                  rows={2}
                  placeholder="Reason for pod placement or transfer..."
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm text-slate-900 focus:outline-hidden"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAssignMember(false)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || !selectedMemberId}
                  className="rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {loading ? "Assigning..." : "Assign Learner"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ASSIGN MENTOR MODAL */}
      {showAssignMentor && activePod && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-base font-bold text-slate-900">
              Request Mentor for {activePod.name}
            </h3>

            <form onSubmit={handleAssignMentor} className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Select Staff / Mentor <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedMentorUserId}
                  onChange={(e) => setSelectedMentorUserId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:outline-hidden"
                  required
                >
                  {availableMentors.map((m) => (
                    <option key={m.userId} value={m.userId}>
                      {m.fullName} {m.displayName ? `(@${m.displayName})` : ""}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Request Reason / Authorization Note{" "}
                  <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={mentorReason}
                  onChange={(e) => setMentorReason(e.target.value)}
                  rows={2}
                  placeholder="Rationale for pod mentor assignment..."
                  className="mt-1 w-full rounded-xl border border-slate-200 p-2 text-sm text-slate-900 focus:outline-hidden"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAssignMentor(false)}
                  className="cursor-pointer rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="cursor-pointer rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {loading ? "Submitting..." : "Send Request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
