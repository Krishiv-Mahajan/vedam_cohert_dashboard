"use client";

import React, { useState } from "react";
import {
  Clock,
  User,
  ChevronRight,
  ChevronLeft,
  SearchX,
  Layers,
} from "lucide-react";
import type { AuditEventItem } from "../types/audit";
import { formatActionBadge } from "../utils/audit-sanitizer";
import { AuditEventDetailDialog } from "./audit-event-detail-dialog";

interface AuditTimelineTableProps {
  events: AuditEventItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  onPageChange: (newPage: number) => void;
  isLoading?: boolean;
}

export function AuditTimelineTable({
  events,
  totalCount,
  page,
  pageSize,
  totalPages,
  onPageChange,
  isLoading,
}: AuditTimelineTableProps) {
  const [selectedEvent, setSelectedEvent] = useState<AuditEventItem | null>(
    null,
  );

  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white p-12 text-center shadow-xs">
        <div className="rounded-full bg-purple-50 p-3 text-purple-700">
          <SearchX className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-sm font-semibold text-zinc-900">
          No Audit Events Match the Filters
        </h3>
        <p className="mt-1 max-w-sm text-xs text-zinc-500">
          No business decisions, balance adjustments, permission changes, or
          import actions were found matching your current filter criteria.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-zinc-200 bg-zinc-50 text-[11px] font-semibold text-zinc-500 uppercase">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Timestamp (UTC)
                </th>
                <th scope="col" className="px-4 py-3">
                  Action
                </th>
                <th scope="col" className="px-4 py-3">
                  Target Entity
                </th>
                <th scope="col" className="px-4 py-3">
                  Scope / Cohort
                </th>
                <th scope="col" className="px-4 py-3">
                  Actor &amp; Authority
                </th>
                <th scope="col" className="px-4 py-3">
                  Reason / Details
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Inspect
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {events.map((event) => {
                const actionBadge = formatActionBadge(event.action);
                return (
                  <tr
                    key={event.id}
                    onClick={() => setSelectedEvent(event)}
                    className="cursor-pointer transition-colors hover:bg-purple-50/40"
                  >
                    {/* Timestamp */}
                    <td className="px-4 py-3 font-mono whitespace-nowrap text-zinc-600">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3 w-3 text-zinc-400" />
                        <span>
                          {new Date(event.occurredAt)
                            .toISOString()
                            .replace("T", " ")
                            .substring(0, 19)}
                        </span>
                      </div>
                    </td>

                    {/* Action */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-md border px-2 py-0.5 text-[11px] font-semibold ${actionBadge.badgeClasses}`}
                      >
                        {actionBadge.label}
                      </span>
                    </td>

                    {/* Target Entity */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5 font-medium text-zinc-900">
                        <span className="font-mono text-purple-700">
                          {event.entityTable}
                        </span>
                        {event.entityKey && (
                          <span className="font-mono text-zinc-500">
                            ({event.entityKey})
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Scope / Cohort */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      {event.cohortCode ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-purple-800">
                          <Layers className="h-3 w-3 text-purple-600" />
                          <span>{event.cohortCode}</span>
                        </span>
                      ) : (
                        <span className="text-zinc-400">Global</span>
                      )}
                    </td>

                    {/* Actor */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 text-zinc-400" />
                        <span className="font-medium text-zinc-800">
                          {event.actorName ?? "System"}
                        </span>
                        <span className="py-0.2 rounded-sm bg-zinc-100 px-1 text-[10px] text-zinc-600">
                          {event.actorRole}
                        </span>
                      </div>
                    </td>

                    {/* Reason */}
                    <td className="max-w-xs truncate px-4 py-3 text-zinc-600">
                      {event.reason ? (
                        <span className="truncate" title={event.reason}>
                          {event.reason}
                        </span>
                      ) : (
                        <span className="text-zinc-400 italic">
                          No note provided
                        </span>
                      )}
                    </td>

                    {/* Inspect Link */}
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEvent(event);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 hover:text-purple-900"
                      >
                        <span>Details</span>
                        <ChevronRight className="h-3 w-3" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50 px-4 py-3 text-xs text-zinc-600">
          <div>
            Showing{" "}
            <span className="font-medium text-zinc-900">
              {events.length > 0 ? (page - 1) * pageSize + 1 : 0}
            </span>{" "}
            to{" "}
            <span className="font-medium text-zinc-900">
              {Math.min(page * pageSize, totalCount)}
            </span>{" "}
            of <span className="font-medium text-zinc-900">{totalCount}</span>{" "}
            events
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => onPageChange(page - 1)}
              disabled={page <= 1 || isLoading}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>
            <span className="px-2 font-medium text-zinc-700">
              Page {page} of {totalPages || 1}
            </span>
            <button
              onClick={() => onPageChange(page + 1)}
              disabled={page >= totalPages || isLoading}
              className="inline-flex items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 disabled:opacity-40"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Detail Dialog */}
      <AuditEventDetailDialog
        event={selectedEvent}
        isOpen={Boolean(selectedEvent)}
        onClose={() => setSelectedEvent(null)}
      />
    </div>
  );
}
