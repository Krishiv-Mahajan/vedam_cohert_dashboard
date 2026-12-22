"use client";

import React, { useState } from "react";
import {
  Users,
  GraduationCap,
  CheckCircle2,
  Clock,
  Award,
  Search,
  ShieldAlert,
} from "lucide-react";
import type { CohortMemberItem } from "../queries/get-cohort-members";
import { GraduateMemberDialog } from "./graduate-member-dialog";

interface CohortMembersTabProps {
  cohortId: string;
  cohortCode: string;
  members: CohortMemberItem[];
  canManageGraduation: boolean;
  isD12Resolved?: boolean;
}

export function CohortMembersTab({
  cohortId,
  cohortCode,
  members,
  canManageGraduation,
  isD12Resolved = false,
}: CohortMembersTabProps) {
  const [selectedStatus, setSelectedStatus] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [graduatingMember, setGraduatingMember] =
    useState<CohortMemberItem | null>(null);
  const [viewingRecord, setViewingRecord] = useState<CohortMemberItem | null>(
    null,
  );

  // Filter members
  const filteredMembers = members.filter((m) => {
    const matchesStatus =
      selectedStatus === "all" ? true : m.status === selectedStatus;
    const matchesSearch =
      searchQuery.trim() === ""
        ? true
        : m.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (m.displayName &&
            m.displayName.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesStatus && matchesSearch;
  });

  const activeCount = members.filter((m) => m.status === "active").length;
  const graduatedCount = members.filter((m) => m.status === "graduated").length;

  return (
    <div className="space-y-6">
      {/* Top Controls & Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4 shadow-card">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Users className="h-4 w-4 text-purple-600" />
            <span>Total Enrolled</span>
          </div>
          <p className="mt-2 text-xl font-bold text-foreground">
            {members.length}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-card">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <Clock className="h-4 w-4 text-emerald-600" />
            <span>Active Learners</span>
          </div>
          <p className="mt-2 text-xl font-bold text-emerald-700">
            {activeCount}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-4 shadow-card">
          <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
            <GraduationCap className="h-4 w-4 text-purple-700" />
            <span>Graduated Alumni (F35)</span>
          </div>
          <p className="mt-2 text-xl font-bold text-purple-900">
            {graduatedCount}
          </p>
        </div>
      </div>

      {canManageGraduation && !isD12Resolved && (
        <div
          id="cohort-graduation-policy"
          className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
        >
          <ShieldAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
          <p>Graduation requires an approved graduate terms policy for D12.</p>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search by student name..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-border bg-card py-2 pr-3.5 pl-9 text-xs text-foreground placeholder:text-muted-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
          />
        </div>

        <div className="flex items-center gap-2">
          {["all", "active", "graduated", "paused", "withdrawn"].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setSelectedStatus(st)}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                selectedStatus === st
                  ? "bg-purple-900 text-white"
                  : "bg-gray-100 text-muted-foreground hover:bg-gray-200"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Members Table */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-2xs border-b border-border bg-muted/70 font-semibold tracking-wider text-muted-foreground uppercase">
              <tr>
                <th className="px-5 py-3">Member Name</th>
                <th className="px-4 py-3">Academic Year</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Enrolled Date</th>
                <th className="px-4 py-3">Graduation Record</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredMembers.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-12 text-center text-muted-foreground"
                  >
                    <Users className="mx-auto h-8 w-8 text-gray-300" />
                    <p className="mt-2 text-xs font-medium text-muted-foreground">
                      No cohort members found matching your filter criteria.
                    </p>
                  </td>
                </tr>
              ) : (
                filteredMembers.map((m) => (
                  <tr key={m.id} className="hover:bg-purple-50/20">
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-foreground">
                        {m.fullName}
                      </div>
                      {m.displayName && (
                        <div className="text-2xs text-muted-foreground">
                          @{m.displayName}
                        </div>
                      )}
                    </td>

                    <td className="px-4 py-3.5 text-muted-foreground">
                      Year {m.academicYear}
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`text-2xs inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-semibold capitalize ${
                          m.status === "graduated"
                            ? "border border-purple-200 bg-purple-100 text-purple-900"
                            : m.status === "active"
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                              : m.status === "paused"
                                ? "border border-amber-200 bg-amber-50 text-amber-700"
                                : "bg-gray-100 text-muted-foreground"
                        }`}
                      >
                        {m.status === "graduated" && (
                          <GraduationCap className="h-3 w-3" />
                        )}
                        {m.status === "active" && (
                          <CheckCircle2 className="h-3 w-3" />
                        )}
                        <span>{m.status}</span>
                      </span>
                    </td>

                    <td className="px-4 py-3.5 text-muted-foreground">
                      {new Date(m.joinedAt).toLocaleDateString("en-IN", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                        timeZone: "Asia/Kolkata",
                      })}
                    </td>

                    <td className="px-4 py-3.5">
                      {m.graduationRecord ? (
                        <div className="max-w-xs space-y-0.5">
                          <p className="line-clamp-1 font-medium text-foreground">
                            {m.graduationRecord.learningOutcome}
                          </p>
                          <p className="text-2xs text-muted-foreground">
                            Signed by {m.graduationRecord.signedByName} on{" "}
                            {new Date(
                              m.graduationRecord.signedAt,
                            ).toLocaleDateString("en-IN", {
                              timeZone: "Asia/Kolkata",
                            })}
                          </p>
                        </div>
                      ) : (
                        <span className="text-2xs text-muted-foreground italic">
                          Not graduated
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      {m.status === "active" && canManageGraduation && (
                        <button
                          type="button"
                          onClick={() => setGraduatingMember(m)}
                          aria-describedby={
                            isD12Resolved
                              ? undefined
                              : "cohort-graduation-policy"
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-purple-600 px-3 py-1.5 text-xs font-semibold text-white shadow-card hover:bg-purple-700"
                        >
                          <GraduationCap className="h-3.5 w-3.5" />
                          <span>Graduate</span>
                        </button>
                      )}

                      {m.status === "graduated" && m.graduationRecord && (
                        <button
                          type="button"
                          onClick={() => setViewingRecord(m)}
                          className="inline-flex items-center gap-1 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-foreground hover:bg-muted"
                        >
                          <Award className="h-3 w-3 text-purple-600" />
                          <span>Record</span>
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

      {/* Graduation Dialog */}
      {graduatingMember && (
        <GraduateMemberDialog
          member={graduatingMember}
          cohortId={cohortId}
          cohortCode={cohortCode}
          isOpen={!!graduatingMember}
          onClose={() => setGraduatingMember(null)}
          onSuccess={() => {
            setGraduatingMember(null);
            window.location.reload();
          }}
          isD12Resolved={isD12Resolved}
        />
      )}

      {/* Record View Modal */}
      {viewingRecord && viewingRecord.graduationRecord && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-purple-700" />
                <h3 className="font-bold text-foreground">
                  Graduation Credential & Transcript
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setViewingRecord(null)}
                className="text-sm text-muted-foreground hover:text-muted-foreground"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-3.5 text-xs">
              <div>
                <span className="text-muted-foreground">Graduate Name:</span>
                <p className="font-semibold text-foreground">
                  {viewingRecord.fullName}
                </p>
              </div>

              <div>
                <span className="text-muted-foreground">
                  Signed Learning Outcome:
                </span>
                <p className="mt-0.5 rounded-lg border border-purple-100 bg-purple-50/50 p-3 leading-relaxed font-medium text-purple-950">
                  {viewingRecord.graduationRecord.learningOutcome}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-muted-foreground">
                    Handover Completed:
                  </span>
                  <p className="font-medium text-foreground">
                    {new Date(
                      viewingRecord.graduationRecord.handoverCompletedAt,
                    ).toLocaleDateString("en-IN", {
                      timeZone: "Asia/Kolkata",
                    })}
                  </p>
                </div>
                <div>
                  <span className="text-muted-foreground">
                    Authorized Signer:
                  </span>
                  <p className="font-medium text-foreground">
                    {viewingRecord.graduationRecord.signedByName}
                  </p>
                </div>
              </div>

              {viewingRecord.graduationRecord.transcriptSummary && (
                <div>
                  <span className="text-muted-foreground">
                    Transcript Notes:
                  </span>
                  <p className="mt-0.5 text-foreground">
                    {viewingRecord.graduationRecord.transcriptSummary}
                  </p>
                </div>
              )}

              {viewingRecord.alumniMembership && (
                <div className="text-2xs rounded-xl border border-emerald-100 bg-emerald-50/60 p-3 text-emerald-900">
                  <span className="font-semibold">
                    Alumni Community Status:
                  </span>{" "}
                  Active member · Directory opt-in:{" "}
                  {viewingRecord.alumniMembership.directoryOptIn ? "Yes" : "No"}
                </div>
              )}
            </div>

            <div className="mt-5 text-right">
              <button
                type="button"
                onClick={() => setViewingRecord(null)}
                className="rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
