"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import {
  Calendar,
  CheckCircle2,
  ExternalLink,
  Lock,
  MapPin,
  Search,
  Shield,
  ShieldAlert,
  User,
  Users,
  Video,
  XCircle,
  Check,
  AlertTriangle,
  Plus,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  SessionOpsDashboardData,
  SessionOpsItem,
  SessionSpeakerOpsItem,
} from "../types/session-ops";
import {
  createSessionAction,
  updateSessionLogisticsAction,
  updateSpeakerLogisticsAction,
  activateBackupPracticalAction,
  rescheduleSessionAction,
} from "../actions/session-ops-actions";

interface SessionsOpsWorkspaceProps {
  initialData: SessionOpsDashboardData;
}

type FilterTab = "all" | "confirmed" | "proposed" | "cancelled" | "backup";

export function SessionsOpsWorkspace({
  initialData,
}: SessionsOpsWorkspaceProps) {
  const [data, setData] = useState<SessionOpsDashboardData>(initialData);
  const [activeTab, setActiveTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    initialData.sessions[0]?.id ?? null,
  );

  // Modal / panel states
  const [isCreatingSession, setIsCreatingSession] = useState(false);
  const [isEditingLogistics, setIsEditingLogistics] = useState(false);
  const [isEditingSpeaker, setIsEditingSpeaker] = useState(false);
  const [isActivatingBackup, setIsActivatingBackup] = useState(false);
  const [isRescheduling, setIsRescheduling] = useState(false);

  const [isPending, startTransition] = useTransition();
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const selectedSession =
    data.sessions.find((s) => s.id === selectedSessionId) || null;

  // Form states for Create Session
  const [newCode, setNewCode] = useState("S01");
  const [newTitle, setNewTitle] = useState("");
  const [newDayNumber, setNewDayNumber] = useState(1);
  const [newAudience, setNewAudience] = useState<
    "cohort" | "public" | "internal"
  >("cohort");
  const [newStatus, setNewStatus] = useState<
    "draft" | "proposed" | "scheduled"
  >("proposed");
  const [newLocation, setNewLocation] = useState("");
  const [newObjectives, setNewObjectives] = useState("");
  const [newScheduledStart, setNewScheduledStart] = useState("");
  const [newScheduledEnd, setNewScheduledEnd] = useState("");

  const handleOpenCreateModal = () => {
    setActionError(null);
    setActionSuccess(null);
    const nextNum = data.totalSessions + 1;
    setNewCode(`S${String(nextNum).padStart(2, "0")}`);
    setNewTitle("");
    setNewDayNumber(1);
    setNewAudience("cohort");
    setNewStatus("proposed");
    setNewLocation("");
    setNewObjectives("");
    setNewScheduledStart("");
    setNewScheduledEnd("");
    setIsCreatingSession(true);
  };

  const handleCreateSessionSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    startTransition(async () => {
      const res = await createSessionAction({
        cohortId: data.cohort.id,
        code: newCode,
        title: newTitle,
        dayNumber: Number(newDayNumber),
        audience: newAudience,
        status: newStatus,
        locationLabel: newLocation || null,
        objectives: newObjectives || null,
        scheduledStart: newScheduledStart || null,
        scheduledEnd: newScheduledEnd || null,
      });

      if (!res.success || !res.data?.session) {
        setActionError(res.error || "Failed to create session.");
        return;
      }

      const created = res.data.session;
      setData((prev) => ({
        ...prev,
        totalSessions: prev.totalSessions + 1,
        proposedCount:
          created.status === "proposed"
            ? prev.proposedCount + 1
            : prev.proposedCount,
        sessions: [...prev.sessions, created],
      }));
      setSelectedSessionId(created.id);
      setIsCreatingSession(false);
      setActionSuccess(`Session ${created.code} created.`);
    });
  };

  // Form states for Session Logistics & Private Details
  const [formTitle, setFormTitle] = useState("");
  const [formObjectives, setFormObjectives] = useState("");
  const [formLocation, setFormLocation] = useState("");
  const [formAsyncUrl, setFormAsyncUrl] = useState("");
  const [formRecordingConsent, setFormRecordingConsent] = useState(false);
  const [formVenueDetails, setFormVenueDetails] = useState("");
  const [formAvReqs, setFormAvReqs] = useState("");
  const [formTravelNotes, setFormTravelNotes] = useState("");
  const [formSpeakerContact, setFormSpeakerContact] = useState("");
  const [formPaymentNotes, setFormPaymentNotes] = useState("");
  const [formAccessibilityNotes, setFormAccessibilityNotes] = useState("");

  // Form states for Speaker
  const [speakerDisplayName, setSpeakerDisplayName] = useState("");
  const [speakerKind, setSpeakerKind] = useState<"internal" | "external">(
    "external",
  );
  const [speakerStatus, setSpeakerStatus] = useState<
    "proposed" | "confirmed" | "cancelled"
  >("proposed");
  const [speakerBio, setSpeakerBio] = useState("");
  const [speakerIsBackup, setSpeakerIsBackup] = useState(false);
  const [editingSpeakerId, setEditingSpeakerId] = useState<string | null>(null);

  // Form states for Backup Practical
  const [backupTopic, setBackupTopic] = useState("");
  const [backupInstructor, setBackupInstructor] = useState("");
  const [backupReason, setBackupReason] = useState("");

  // Form states for Reschedule
  const [rescheduleDay, setRescheduleDay] = useState(1);
  const [rescheduleStart, setRescheduleStart] = useState("");
  const [rescheduleEnd, setRescheduleEnd] = useState("");
  const [rescheduleReason, setRescheduleReason] = useState("");

  // Open Logistics Editor
  const handleOpenLogisticsEditor = (session: SessionOpsItem) => {
    setActionError(null);
    setActionSuccess(null);
    setFormTitle(session.title);
    setFormObjectives(session.objectives || "");
    setFormLocation(session.locationLabel || "");
    setFormAsyncUrl(session.asyncAlternativeUrl || "");
    setFormRecordingConsent(session.hasRecordingConsent);
    setFormVenueDetails(session.logistics?.venueDetails || "");
    setFormAvReqs(session.logistics?.avRequirements || "");
    setFormTravelNotes(session.logistics?.travelNotes || "");
    setFormSpeakerContact(session.logistics?.speakerContact || "");
    setFormPaymentNotes(session.logistics?.paymentNotes || "");
    setFormAccessibilityNotes(session.logistics?.accessibilityNotes || "");
    setIsEditingLogistics(true);
  };

  // Open Speaker Editor
  const handleOpenSpeakerEditor = (speaker?: SessionSpeakerOpsItem) => {
    setActionError(null);
    setActionSuccess(null);
    if (speaker) {
      setEditingSpeakerId(speaker.id);
      setSpeakerDisplayName(speaker.displayName);
      setSpeakerKind(speaker.kind);
      setSpeakerStatus(speaker.status);
      setSpeakerBio(speaker.publicBio || "");
      setSpeakerIsBackup(speaker.isBackup);
    } else {
      setEditingSpeakerId(null);
      setSpeakerDisplayName("");
      setSpeakerKind("external");
      setSpeakerStatus("proposed");
      setSpeakerBio("");
      setSpeakerIsBackup(false);
    }
    setIsEditingSpeaker(true);
  };

  // Open Backup Practical Modal
  const handleOpenBackupModal = (session: SessionOpsItem) => {
    setActionError(null);
    setActionSuccess(null);
    setBackupTopic(`Internal Practical Lab: ${session.title}`);
    setBackupInstructor("Pod Mentors & Technical Leads");
    setBackupReason(
      "External speaker unavailable; activated internal continuity lab.",
    );
    setIsActivatingBackup(true);
  };

  // Open Reschedule Modal
  const handleOpenRescheduleModal = (session: SessionOpsItem) => {
    setActionError(null);
    setActionSuccess(null);
    setRescheduleDay(session.dayNumber);
    const startStr = session.scheduledStart
      ? new Date(session.scheduledStart).toISOString().slice(0, 16)
      : new Date().toISOString().slice(0, 16);
    const endStr = session.scheduledEnd
      ? new Date(session.scheduledEnd).toISOString().slice(0, 16)
      : new Date(Date.now() + 90 * 60 * 1000).toISOString().slice(0, 16);
    setRescheduleStart(startStr);
    setRescheduleEnd(endStr);
    setRescheduleReason(session.changeReason || "");
    setIsRescheduling(true);
  };

  // Submit Session Logistics
  const handleSaveLogistics = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    setActionError(null);

    startTransition(async () => {
      const res = await updateSessionLogisticsAction({
        sessionId: selectedSession.id,
        title: formTitle.trim(),
        objectives: formObjectives.trim() || null,
        locationLabel: formLocation.trim() || null,
        asyncAlternativeUrl: formAsyncUrl.trim() || null,
        recordingConsent: formRecordingConsent,
        recordingUrl: formAsyncUrl.trim() || null,
        venueDetails: formVenueDetails.trim() || null,
        avRequirements: formAvReqs.trim() || null,
        accessibilityNotes: formAccessibilityNotes.trim() || null,
        travelNotes: formTravelNotes.trim() || null,
        speakerContact: formSpeakerContact.trim() || null,
        paymentNotes: formPaymentNotes.trim() || null,
      });

      if (!res.success) {
        setActionError(res.error || "Failed to update session logistics.");
      } else {
        setActionSuccess(
          "Session logistics and private details updated successfully.",
        );
        setIsEditingLogistics(false);
        // Optimistically update local data
        setData((prev) => ({
          ...prev,
          sessions: prev.sessions.map((s) => {
            if (s.id !== selectedSession.id) return s;
            return {
              ...s,
              title: formTitle.trim(),
              objectives: formObjectives.trim() || null,
              locationLabel: formLocation.trim() || null,
              asyncAlternativeUrl: formAsyncUrl.trim() || null,
              hasRecordingConsent: formRecordingConsent,
              logistics: {
                sessionId: s.id,
                venueDetails: formVenueDetails.trim() || null,
                avRequirements: formAvReqs.trim() || null,
                accessibilityNotes: formAccessibilityNotes.trim() || null,
                travelNotes: formTravelNotes.trim() || null,
                speakerContact: formSpeakerContact.trim() || null,
                paymentNotes: formPaymentNotes.trim() || null,
                backupPractical: s.logistics?.backupPractical || null,
                updatedAt: new Date().toISOString(),
                updatedBy: null,
              },
            };
          }),
        }));
      }
    });
  };

  // Submit Speaker Form
  const handleSaveSpeaker = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    if (!speakerDisplayName.trim()) {
      setActionError("Speaker display name is required.");
      return;
    }
    setActionError(null);

    startTransition(async () => {
      const res = await updateSpeakerLogisticsAction({
        sessionId: selectedSession.id,
        speakerId: editingSpeakerId || undefined,
        displayName: speakerDisplayName.trim(),
        kind: speakerKind,
        status: speakerStatus,
        publicBio: speakerBio.trim() || null,
        isBackup: speakerIsBackup,
      });

      if (!res.success) {
        setActionError(res.error || "Failed to save speaker details.");
      } else {
        setActionSuccess("Speaker profile and status updated successfully.");
        setIsEditingSpeaker(false);
        // Refresh local session speaker list
        setData((prev) => ({
          ...prev,
          sessions: prev.sessions.map((s) => {
            if (s.id !== selectedSession.id) return s;
            let updatedSpeakers: SessionSpeakerOpsItem[];
            if (editingSpeakerId) {
              updatedSpeakers = s.speakers.map((sp) =>
                sp.id === editingSpeakerId
                  ? {
                      ...sp,
                      displayName: speakerDisplayName.trim(),
                      kind: speakerKind,
                      status: speakerStatus,
                      publicBio: speakerBio.trim() || null,
                      isBackup: speakerIsBackup,
                    }
                  : sp,
              );
            } else {
              updatedSpeakers = [
                ...s.speakers,
                {
                  id: res.data?.speakerId || `temp-${Date.now()}`,
                  sessionId: s.id,
                  displayName: speakerDisplayName.trim(),
                  kind: speakerKind,
                  status: speakerStatus,
                  publicBio: speakerBio.trim() || null,
                  isBackup: speakerIsBackup,
                  confirmedAt:
                    speakerStatus === "confirmed"
                      ? new Date().toISOString()
                      : null,
                  confirmedBy: null,
                },
              ];
            }
            return { ...s, speakers: updatedSpeakers };
          }),
        }));
      }
    });
  };

  // Submit Activate Backup Practical
  const handleActivateBackup = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    if (!backupTopic.trim()) {
      setActionError("Backup practical topic is required.");
      return;
    }
    setActionError(null);

    startTransition(async () => {
      const res = await activateBackupPracticalAction({
        sessionId: selectedSession.id,
        backupTopic: backupTopic.trim(),
        instructorDetails: backupInstructor.trim(),
        reason: backupReason.trim() || undefined,
      });

      if (!res.success) {
        setActionError(res.error || "Failed to activate backup practical.");
      } else {
        setActionSuccess(
          "Internal backup practical activated and external speaker marked cancelled.",
        );
        setIsActivatingBackup(false);
        // Update local session status & backup practical info
        setData((prev) => ({
          ...prev,
          backupActiveCount: prev.backupActiveCount + 1,
          cancelledCount: prev.cancelledCount + 1,
          sessions: prev.sessions.map((s) => {
            if (s.id !== selectedSession.id) return s;
            return {
              ...s,
              changeReason: `External speaker cancelled. Backup practical activated: ${backupTopic.trim()}`,
              speakers: s.speakers.map((sp) => ({
                ...sp,
                status: "cancelled",
              })),
              logistics: {
                sessionId: s.id,
                venueDetails: s.logistics?.venueDetails || null,
                avRequirements: s.logistics?.avRequirements || null,
                accessibilityNotes: s.logistics?.accessibilityNotes || null,
                travelNotes: s.logistics?.travelNotes || null,
                speakerContact: s.logistics?.speakerContact || null,
                paymentNotes: s.logistics?.paymentNotes || null,
                backupPractical: `Backup Topic: ${backupTopic.trim()} | Lead: ${backupInstructor.trim()}`,
                updatedAt: new Date().toISOString(),
                updatedBy: null,
              },
              readinessChecklist: {
                ...s.readinessChecklist,
                isBackupPracticalActive: true,
              },
            };
          }),
        }));
      }
    });
  };

  // Submit Reschedule
  const handleReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSession) return;
    if (!rescheduleReason.trim()) {
      setActionError("Change reason is required when rescheduling.");
      return;
    }
    setActionError(null);

    startTransition(async () => {
      const res = await rescheduleSessionAction({
        sessionId: selectedSession.id,
        newDayNumber: Number(rescheduleDay),
        scheduledStart: new Date(rescheduleStart).toISOString(),
        scheduledEnd: new Date(rescheduleEnd).toISOString(),
        changeReason: rescheduleReason.trim(),
      });

      if (!res.success) {
        setActionError(res.error || "Failed to reschedule session.");
      } else {
        setActionSuccess(
          `Session successfully rescheduled to Day ${rescheduleDay}.`,
        );
        setIsRescheduling(false);
        setData((prev) => ({
          ...prev,
          sessions: prev.sessions.map((s) => {
            if (s.id !== selectedSession.id) return s;
            return {
              ...s,
              dayNumber: Number(rescheduleDay),
              scheduledStart: new Date(rescheduleStart).toISOString(),
              scheduledEnd: new Date(rescheduleEnd).toISOString(),
              changeReason: rescheduleReason.trim(),
            };
          }),
        }));
      }
    });
  };

  // Filtered session list
  const filteredSessions = data.sessions.filter((session) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchText =
        session.title.toLowerCase().includes(q) ||
        session.code.toLowerCase().includes(q) ||
        (session.locationLabel &&
          session.locationLabel.toLowerCase().includes(q)) ||
        session.speakers.some((sp) => sp.displayName.toLowerCase().includes(q));
      if (!matchText) return false;
    }

    if (activeTab === "confirmed") {
      return session.speakers.some(
        (sp) => sp.status === "confirmed" && !sp.isBackup,
      );
    }
    if (activeTab === "proposed") {
      return (
        session.speakers.length === 0 ||
        session.speakers.every((sp) => sp.status === "proposed")
      );
    }
    if (activeTab === "cancelled") {
      return (
        session.status === "cancelled" ||
        session.speakers.some((sp) => sp.status === "cancelled")
      );
    }
    if (activeTab === "backup") {
      return session.readinessChecklist.isBackupPracticalActive;
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner & Operational Controls */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700 ring-1 ring-indigo-500/20 ring-inset">
              Sessions Operations Workspace
            </span>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              Cohort: {data.cohort.code} ({data.cohort.name})
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Sessions &amp; Speaker Logistics
          </h1>
          <p className="text-xs text-slate-500">
            Operations Desk: Manage session briefs, speaker liaison, private
            delivery logistics, and internal backup practical continuity.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            className="gap-1.5 bg-indigo-600 text-white hover:bg-indigo-700"
            onClick={handleOpenCreateModal}
          >
            <Plus className="h-4 w-4" />
            New Session
          </Button>
          {selectedSession && (
            <>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => handleOpenLogisticsEditor(selectedSession)}
              >
                Edit Logistics &amp; Brief
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 border-amber-200 text-amber-700 hover:bg-amber-50"
                onClick={() => handleOpenBackupModal(selectedSession)}
              >
                <ShieldAlert className="h-4 w-4 text-amber-600" />
                Activate Backup Practical
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5"
                onClick={() => handleOpenRescheduleModal(selectedSession)}
              >
                <Calendar className="h-4 w-4" />
                Reschedule
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Global Alerts */}
      {actionSuccess && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
          <Check className="h-4 w-4 shrink-0 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}
      {actionError && (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Key Metric KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="text-[11px] font-medium text-slate-500">
            Total Sessions
          </span>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {data.totalSessions}
          </p>
          <span className="text-[10px] text-slate-400">Cohort Day 1–180</span>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-medium text-emerald-700">
            Confirmed Speakers
          </span>
          <p className="mt-1 text-2xl font-bold text-emerald-900">
            {data.confirmedCount}
          </p>
          <span className="text-[10px] text-emerald-600">
            Ratified delivery
          </span>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-medium text-amber-700">
            Proposed / Pending
          </span>
          <p className="mt-1 text-2xl font-bold text-amber-900">
            {data.proposedCount}
          </p>
          <span className="text-[10px] text-amber-600">
            Pending confirmation
          </span>
        </div>

        <div className="rounded-xl border border-rose-200 bg-rose-50/50 p-4 shadow-2xs">
          <span className="text-[11px] font-medium text-rose-700">
            Cancelled Speakers
          </span>
          <p className="mt-1 text-2xl font-bold text-rose-900">
            {data.cancelledCount}
          </p>
          <span className="text-[10px] text-rose-600">Cancellation logged</span>
        </div>

        <div className="col-span-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 shadow-2xs sm:col-span-1">
          <span className="text-[11px] font-medium text-indigo-700">
            Backup Active
          </span>
          <p className="mt-1 text-2xl font-bold text-indigo-900">
            {data.backupActiveCount}
          </p>
          <span className="text-[10px] text-indigo-600">
            Internal practical labs
          </span>
        </div>
      </div>

      {/* Main 2-Column Board: Sessions List (Left) + Selected Session Detail & Private Logistics (Right) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column (lg:col-span-5): Filterable Sessions Board */}
        <div className="space-y-4 lg:col-span-5">
          {/* Search & Tabs */}
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-3 shadow-2xs">
            <div className="relative">
              <Search className="absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                placeholder="Search session, code, venue, speaker..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-1.5 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-hidden"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "all", label: "All Sessions" },
                  { id: "confirmed", label: "Confirmed" },
                  { id: "proposed", label: "Proposed" },
                  { id: "cancelled", label: "Cancelled" },
                  { id: "backup", label: "Backup Active" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    "rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors",
                    activeTab === tab.id
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Session Cards Scroll Container */}
          <div className="max-h-[720px] space-y-2.5 overflow-y-auto pr-1">
            {filteredSessions.length === 0 ? (
              <div className="space-y-3 rounded-xl border border-dashed border-slate-200 bg-white p-8 text-center text-xs text-slate-500">
                <p>No sessions matching your filter criteria.</p>
                {data.totalSessions === 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="gap-1.5"
                    onClick={handleOpenCreateModal}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create First Session
                  </Button>
                )}
              </div>
            ) : (
              filteredSessions.map((session) => {
                const isSelected = session.id === selectedSessionId;
                const hasConfirmedSpeaker = session.speakers.some(
                  (sp) => sp.status === "confirmed" && !sp.isBackup,
                );
                const isCancelled =
                  session.status === "cancelled" ||
                  session.speakers.some((sp) => sp.status === "cancelled");
                const isBackup =
                  session.readinessChecklist.isBackupPracticalActive;

                return (
                  <button
                    key={session.id}
                    onClick={() => {
                      setSelectedSessionId(session.id);
                      setActionError(null);
                      setActionSuccess(null);
                    }}
                    className={cn(
                      "w-full space-y-2 rounded-xl border p-3.5 text-left shadow-2xs transition-all",
                      isSelected
                        ? "border-indigo-600 bg-indigo-50/40 ring-1 ring-indigo-600"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700">
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-slate-900">
                          {session.code}
                        </span>
                        <span>Day {session.dayNumber}</span>
                        {session.trackName && (
                          <span className="text-slate-400">
                            · {session.trackName}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        {isBackup ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 ring-1 ring-indigo-200">
                            Backup Practical
                          </span>
                        ) : isCancelled ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200">
                            Cancelled
                          </span>
                        ) : hasConfirmedSpeaker ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                            Confirmed
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">
                            Proposed
                          </span>
                        )}
                      </div>
                    </div>

                    <h4 className="line-clamp-1 text-xs font-semibold text-slate-900">
                      {session.title}
                    </h4>

                    {/* Meta info */}
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                      {session.locationLabel && (
                        <span className="flex max-w-[180px] items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 shrink-0 text-slate-400" />
                          {session.locationLabel}
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <Users className="h-3 w-3 shrink-0 text-slate-400" />
                        {session.attendanceCount} attended
                      </span>
                      {session.hasRecordingConsent ? (
                        <span className="flex items-center gap-0.5 text-emerald-600">
                          <Video className="h-3 w-3" /> Consent OK
                        </span>
                      ) : (
                        <span className="flex items-center gap-0.5 text-slate-400">
                          <Lock className="h-3 w-3" /> Consent pending
                        </span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Column (lg:col-span-7): Detailed Inspector, Speaker Profiles, and Private Logistics */}
        <div className="space-y-6 lg:col-span-7">
          {selectedSession ? (
            <div className="space-y-6">
              {/* Session Overview Card */}
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
                      Day {selectedSession.dayNumber} · {selectedSession.code}
                    </span>
                    <span className="text-xs font-medium text-slate-500 capitalize">
                      Status: {selectedSession.status}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      asChild
                      className="gap-1.5 text-xs text-indigo-600"
                    >
                      <Link
                        href={`/app/sessions/${selectedSession.id}`}
                        target="_blank"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Student View
                      </Link>
                    </Button>
                  </div>
                </div>

                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {selectedSession.title}
                  </h2>
                  {selectedSession.objectives ? (
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">
                      {selectedSession.objectives}
                    </p>
                  ) : (
                    <p className="mt-2 text-xs text-slate-400 italic">
                      No objectives recorded yet.
                    </p>
                  )}
                </div>

                {/* Timing & Delivery row */}
                <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50/70 p-3 text-xs sm:grid-cols-2">
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500">
                      Scheduled Time
                    </span>
                    <p className="mt-0.5 text-slate-900">
                      {selectedSession.scheduledStart
                        ? new Date(
                            selectedSession.scheduledStart,
                          ).toLocaleString([], {
                            weekday: "short",
                            month: "short",
                            day: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })
                        : "Standard Cohort Day Schedule"}
                    </p>
                  </div>
                  <div>
                    <span className="text-[11px] font-semibold text-slate-500">
                      Delivery Room / Link
                    </span>
                    <p className="mt-0.5 truncate text-slate-900">
                      {selectedSession.locationLabel || "Not assigned"}
                    </p>
                  </div>
                </div>

                {/* Readiness Checklist */}
                <div className="space-y-2 rounded-xl border border-slate-100 bg-slate-50/50 p-4">
                  <h4 className="text-xs font-bold text-slate-900">
                    Delivery Readiness Checklist
                  </h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      {selectedSession.readinessChecklist.objectivesReady ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-slate-300" />
                      )}
                      <span>Objectives Prepared</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedSession.readinessChecklist.locationReady ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-slate-300" />
                      )}
                      <span>Location / Link Assigned</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedSession.readinessChecklist.speakerConfirmed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-amber-500" />
                      )}
                      <span>Speaker Confirmed</span>
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedSession.readinessChecklist
                        .recordingConsentReady ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-slate-300" />
                      )}
                      <span>Recording Consent Ratified</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Speakers Section & Liaison */}
              <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                <div className="flex items-center justify-between">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    <User className="h-4 w-4 text-indigo-600" />
                    Speaker Profiles &amp; Liaison Status
                  </h3>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-xs"
                    onClick={() => handleOpenSpeakerEditor()}
                  >
                    + Add Speaker
                  </Button>
                </div>

                {selectedSession.speakers.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-4 text-xs text-slate-400 italic">
                    No speakers assigned yet. Defaulting to internal cohort
                    mentoring team.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {selectedSession.speakers.map((sp) => (
                      <div
                        key={sp.id}
                        className="flex flex-col justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/60 p-3.5 text-xs sm:flex-row sm:items-center"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-slate-900">
                              {sp.displayName}
                            </span>
                            {sp.status === "confirmed" ? (
                              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                                Confirmed
                              </span>
                            ) : sp.status === "cancelled" ? (
                              <span className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700 ring-1 ring-rose-200">
                                Cancelled
                              </span>
                            ) : (
                              <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 ring-1 ring-amber-200">
                                Proposed
                              </span>
                            )}
                            {sp.isBackup && (
                              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] text-slate-700">
                                Backup Speaker
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-slate-500 capitalize">
                            {sp.kind} Lecturer / Workshop Facilitator
                          </span>
                          {sp.publicBio && (
                            <p className="line-clamp-2 text-[11px] text-slate-600">
                              {sp.publicBio}
                            </p>
                          )}
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-xs"
                            onClick={() => handleOpenSpeakerEditor(sp)}
                          >
                            Edit Speaker
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* RESTRICTED CARD: Private Delivery Logistics (OPS / FIN ONLY) */}
              <div className="space-y-4 rounded-2xl border-2 border-amber-300 bg-amber-50/30 p-6 shadow-xs">
                <div className="flex items-center justify-between border-b border-amber-200/80 pb-3">
                  <div className="flex items-center gap-2">
                    <Shield className="h-5 w-5 text-amber-700" />
                    <h3 className="text-sm font-bold text-amber-950">
                      Private Speaker &amp; Delivery Logistics
                    </h3>
                  </div>
                  <span className="rounded-full bg-amber-200/60 px-3 py-1 text-[10px] font-bold tracking-wider text-amber-900 uppercase">
                    Internal OPS / Finance Only · Never Exposed to Students
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
                  <div className="space-y-1 rounded-xl border border-amber-200/60 bg-white p-3">
                    <span className="font-semibold text-slate-700">
                      Private Speaker Contact
                    </span>
                    <p className="whitespace-pre-wrap text-slate-900">
                      {selectedSession.logistics?.speakerContact ||
                        "No contact info recorded."}
                    </p>
                  </div>

                  <div className="space-y-1 rounded-xl border border-amber-200/60 bg-white p-3">
                    <span className="font-semibold text-slate-700">
                      Honorarium / Budget &amp; Payment
                    </span>
                    <p className="whitespace-pre-wrap text-slate-900">
                      {selectedSession.logistics?.paymentNotes ||
                        "No honorarium or budget notes."}
                    </p>
                  </div>

                  <div className="space-y-1 rounded-xl border border-amber-200/60 bg-white p-3">
                    <span className="font-semibold text-slate-700">
                      Travel Itinerary &amp; Accommodation
                    </span>
                    <p className="whitespace-pre-wrap text-slate-900">
                      {selectedSession.logistics?.travelNotes ||
                        "No travel arrangements recorded."}
                    </p>
                  </div>

                  <div className="space-y-1 rounded-xl border border-amber-200/60 bg-white p-3">
                    <span className="font-semibold text-slate-700">
                      AV &amp; Hardware Requirements
                    </span>
                    <p className="whitespace-pre-wrap text-slate-900">
                      {selectedSession.logistics?.avRequirements ||
                        "Standard presentation screen / Zoom room."}
                    </p>
                  </div>

                  <div className="space-y-1 rounded-xl border border-amber-200/60 bg-white p-3 sm:col-span-2">
                    <span className="font-semibold text-slate-700">
                      Accessibility &amp; Special Accommodations
                    </span>
                    <p className="whitespace-pre-wrap text-slate-900">
                      {selectedSession.logistics?.accessibilityNotes ||
                        "None reported."}
                    </p>
                  </div>

                  {selectedSession.logistics?.backupPractical && (
                    <div className="space-y-1 rounded-xl border border-amber-300 bg-amber-100/60 p-3 sm:col-span-2">
                      <span className="flex items-center gap-1.5 font-bold text-amber-950">
                        <ShieldAlert className="h-4 w-4 text-amber-700" />
                        Configured Backup Practical Details
                      </span>
                      <p className="font-mono text-[11px] whitespace-pre-wrap text-amber-900">
                        {selectedSession.logistics.backupPractical}
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-amber-400 bg-white text-amber-950 hover:bg-amber-100"
                    onClick={() => handleOpenLogisticsEditor(selectedSession)}
                  >
                    Edit Private Logistics &amp; Travel Notes
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
              Select a session from the list to inspect logistics.
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: Edit Session Logistics & Private Details */}
      {isEditingLogistics && selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl space-y-6 overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Edit Session Logistics · {selectedSession.code}
                </h3>
                <span className="text-xs text-slate-500">
                  Update syllabus objectives, meeting links, and restricted
                  OPS/finance details.
                </span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsEditingLogistics(false)}
                disabled={isPending}
              >
                ✕
              </Button>
            </div>

            <form onSubmit={handleSaveLogistics} className="space-y-4 text-xs">
              {/* Public & Student-Visible Fields */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4">
                <h4 className="font-bold text-slate-900">
                  Session Curriculum &amp; Student-Facing Links
                </h4>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Session Title
                  </label>
                  <input
                    type="text"
                    required
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Objectives &amp; Scope
                  </label>
                  <textarea
                    rows={3}
                    value={formObjectives}
                    onChange={(e) => setFormObjectives(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Location / Meeting URL
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Auditorium A or https://zoom.us/j/..."
                      value={formLocation}
                      onChange={(e) => setFormLocation(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Workshop Recording URL
                    </label>
                    <input
                      type="url"
                      placeholder="https://..."
                      value={formAsyncUrl}
                      onChange={(e) => setFormAsyncUrl(e.target.value)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <input
                    type="checkbox"
                    id="recConsent"
                    checked={formRecordingConsent}
                    onChange={(e) => setFormRecordingConsent(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                  />
                  <label
                    htmlFor="recConsent"
                    className="font-semibold text-slate-800"
                  >
                    Speaker recording consent formally ratified (Publish
                    recording to student view)
                  </label>
                </div>
              </div>

              {/* Restricted OPS / Finance Fields */}
              <div className="space-y-3 rounded-xl border-2 border-amber-300 bg-amber-50/40 p-4">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4 text-amber-700" />
                  <h4 className="font-bold text-amber-950">
                    Restricted Internal Logistics (Never Visible to Students)
                  </h4>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Private Speaker Contact (Email/Phone)
                    </label>
                    <input
                      type="text"
                      placeholder="speaker@company.com / +1 555-..."
                      value={formSpeakerContact}
                      onChange={(e) => setFormSpeakerContact(e.target.value)}
                      className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Honorarium / Payment Details
                    </label>
                    <input
                      type="text"
                      placeholder="Approved fee or Pro Bono notes"
                      value={formPaymentNotes}
                      onChange={(e) => setFormPaymentNotes(e.target.value)}
                      className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-hidden"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Travel Itinerary &amp; Hotel Logistics
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Flight, ground transport, hotel reservation..."
                    value={formTravelNotes}
                    onChange={(e) => setFormTravelNotes(e.target.value)}
                    className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-hidden"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      AV &amp; Technical Requirements
                    </label>
                    <textarea
                      rows={2}
                      placeholder="HDMI dongle, wireless mic, presentation clicker..."
                      value={formAvReqs}
                      onChange={(e) => setFormAvReqs(e.target.value)}
                      className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-hidden"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block font-semibold text-slate-700">
                      Accessibility Notes
                    </label>
                    <textarea
                      rows={2}
                      placeholder="Wheelchair access, captions, dietary..."
                      value={formAccessibilityNotes}
                      onChange={(e) =>
                        setFormAccessibilityNotes(e.target.value)
                      }
                      className="w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-hidden"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsEditingLogistics(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isPending}
                  className="bg-indigo-600 text-white"
                >
                  {isPending ? "Saving..." : "Save Logistics & Details"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Add / Edit Speaker Profile */}
      {isEditingSpeaker && selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingSpeakerId
                  ? "Edit Speaker Profile"
                  : "Add Speaker Profile"}
              </h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsEditingSpeaker(false)}
                disabled={isPending}
              >
                ✕
              </Button>
            </div>

            <form onSubmit={handleSaveSpeaker} className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Dr. Jane Doe"
                  value={speakerDisplayName}
                  onChange={(e) => setSpeakerDisplayName(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Speaker Kind
                  </label>
                  <select
                    value={speakerKind}
                    onChange={(e) =>
                      setSpeakerKind(e.target.value as "internal" | "external")
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  >
                    <option value="external">External Guest</option>
                    <option value="internal">Internal Team</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Status
                  </label>
                  <select
                    value={speakerStatus}
                    onChange={(e) =>
                      setSpeakerStatus(
                        e.target.value as
                          "proposed" | "confirmed" | "cancelled",
                      )
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  >
                    <option value="proposed">Proposed (Pending)</option>
                    <option value="confirmed">Confirmed</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Public Bio (Visible to Students)
                </label>
                <textarea
                  rows={3}
                  placeholder="Short introductory bio for student session brief..."
                  value={speakerBio}
                  onChange={(e) => setSpeakerBio(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="backupSpeaker"
                  checked={speakerIsBackup}
                  onChange={(e) => setSpeakerIsBackup(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                <label
                  htmlFor="backupSpeaker"
                  className="font-medium text-slate-700"
                >
                  Designate as Standby / Backup Speaker
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsEditingSpeaker(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isPending}
                  className="bg-indigo-600 text-white"
                >
                  {isPending ? "Saving..." : "Save Speaker"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: Activate Backup Practical */}
      {isActivatingBackup && selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-5 w-5 text-amber-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Activate Backup Practical
                </h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsActivatingBackup(false)}
                disabled={isPending}
              >
                ✕
              </Button>
            </div>

            <p className="text-xs leading-relaxed text-slate-600">
              When an external speaker is cancelled, activate the internal
              backup practical workshop topic. External speakers will be marked
              cancelled, and affected students will see the internal continuity
              workshop notice.
            </p>

            <form onSubmit={handleActivateBackup} className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Backup Practical Topic
                </label>
                <input
                  type="text"
                  required
                  value={backupTopic}
                  onChange={(e) => setBackupTopic(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Lead Instructor / Mentor Team
                </label>
                <input
                  type="text"
                  required
                  value={backupInstructor}
                  onChange={(e) => setBackupInstructor(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Activation / Cancellation Reason (Internal Notes)
                </label>
                <textarea
                  rows={2}
                  value={backupReason}
                  onChange={(e) => setBackupReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsActivatingBackup(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isPending}
                  className="bg-amber-600 text-white hover:bg-amber-700"
                >
                  {isPending ? "Activating..." : "Confirm & Activate Backup"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: Reschedule Session */}
      {isRescheduling && selectedSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b pb-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-5 w-5 text-indigo-600" />
                <h3 className="text-base font-bold text-slate-900">
                  Reschedule Session · {selectedSession.code}
                </h3>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsRescheduling(false)}
                disabled={isPending}
              >
                ✕
              </Button>
            </div>

            <form onSubmit={handleReschedule} className="space-y-4 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Cohort Day Number (1–180)
                </label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  required
                  value={rescheduleDay}
                  onChange={(e) => setRescheduleDay(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Scheduled Start Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={rescheduleStart}
                    onChange={(e) => setRescheduleStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Scheduled End Time
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={rescheduleEnd}
                    onChange={(e) => setRescheduleEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Reschedule Reason (Required for Audit &amp; Notification)
                </label>
                <textarea
                  rows={2}
                  required
                  placeholder="e.g. Speaker availability conflict / cohort holiday adjustment..."
                  value={rescheduleReason}
                  onChange={(e) => setRescheduleReason(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsRescheduling(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isPending}
                  className="bg-indigo-600 text-white"
                >
                  {isPending ? "Rescheduling..." : "Save Reschedule"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create New Session */}
      {isCreatingSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-bold text-slate-900">
              Create New Session
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Add a session to {data.cohort.code}. Scheduled sessions require
              start and end times.
            </p>

            <form
              onSubmit={handleCreateSessionSubmit}
              className="mt-4 space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Code (S01–S999)
                  </label>
                  <input
                    type="text"
                    required
                    pattern="^S[0-9]{2,3}$"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value)}
                    placeholder="S01"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Cohort Day (1–180)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={180}
                    required
                    value={newDayNumber}
                    onChange={(e) => setNewDayNumber(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Audience
                  </label>
                  <select
                    value={newAudience}
                    onChange={(e) =>
                      setNewAudience(
                        e.target.value as "cohort" | "public" | "internal",
                      )
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  >
                    <option value="cohort">Cohort</option>
                    <option value="public">Public</option>
                    <option value="internal">Internal</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Session Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={300}
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Git Workflows & Open Source Etiquette"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Initial Status
                  </label>
                  <select
                    value={newStatus}
                    onChange={(e) =>
                      setNewStatus(
                        e.target.value as "draft" | "proposed" | "scheduled",
                      )
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  >
                    <option value="proposed">Proposed</option>
                    <option value="draft">Draft</option>
                    <option value="scheduled">Scheduled</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Location / Meeting Link
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={newLocation}
                    onChange={(e) => setNewLocation(e.target.value)}
                    placeholder="Room 201 or Zoom/Meet URL"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Scheduled Start{" "}
                    {newStatus === "scheduled" ? "(Required)" : "(Optional)"}
                  </label>
                  <input
                    type="datetime-local"
                    required={newStatus === "scheduled"}
                    value={newScheduledStart}
                    onChange={(e) => setNewScheduledStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>
                <div>
                  <label className="mb-1 block font-semibold text-slate-700">
                    Scheduled End{" "}
                    {newStatus === "scheduled" ? "(Required)" : "(Optional)"}
                  </label>
                  <input
                    type="datetime-local"
                    required={newStatus === "scheduled"}
                    value={newScheduledEnd}
                    onChange={(e) => setNewScheduledEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">
                  Objectives (Optional)
                </label>
                <textarea
                  rows={3}
                  value={newObjectives}
                  onChange={(e) => setNewObjectives(e.target.value)}
                  placeholder="Key takeaways and practical goals for this session..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-hidden"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsCreatingSession(false)}
                  disabled={isPending}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isPending}
                  className="bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  {isPending ? "Creating..." : "Create Session"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
