"use client";

import React from "react";
import dynamic from "next/dynamic";
import {
  Activity,
  GraduationCap,
  Clock,
  Shield,
  UserCheck,
} from "lucide-react";
import type { ProgrammeHealthReport } from "../types/reporting";
import type {
  ReportingCohortOption,
  ReportingTrackOption,
} from "../queries/get-reporting-filter-options";
import { StaleDataBanner } from "./stale-data-banner";
import { ProgrammeHealthFilterBar } from "./programme-health-filter-bar";
import { ProgrammeHealthKpiScorecards } from "./programme-health-kpi-scorecards";
import { QueueAgingVisualization } from "./queue-aging-visualization";
import { BlockerHealthBreakdown } from "./blocker-health-breakdown";
import { MilestonesSummaryTable } from "./milestones-summary-table";
import { MentorWorkloadBreakdown } from "./mentor-workload-breakdown";

const MetricCatalogDialog = dynamic(() =>
  import("./metric-catalog-dialog").then((m) => m.MetricCatalogDialog),
);
const ProgrammeHealthExportDialog = dynamic(() =>
  import("./programme-health-export-dialog").then(
    (m) => m.ProgrammeHealthExportDialog,
  ),
);

interface ProgrammeHealthViewProps {
  report: ProgrammeHealthReport;
  cohorts: ReportingCohortOption[];
  tracks: ReportingTrackOption[];
  selectedCohortId: string;
  selectedTrackId?: string | null;
  selectedWindowDays?: number;
  isTrackLead: boolean;
  canChangeCohort: boolean;
  canChangeTrack: boolean;
  canExport: boolean;
}

export function ProgrammeHealthView({
  report,
  cohorts,
  tracks,
  selectedCohortId,
  selectedTrackId,
  selectedWindowDays,
  isTrackLead,
  canChangeCohort,
  canChangeTrack,
  canExport,
}: ProgrammeHealthViewProps) {
  const selectedTrack = tracks.find((t) => t.id === selectedTrackId);

  return (
    <div className="space-y-6">
      {/* 1. Header with Title, Actions & Metadata Badges */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <div className="flex size-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Activity className="size-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-heading text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
                Programme Health Reporting
              </h1>
              <p className="text-xs text-muted-foreground">
                Operational dashboard for cohort progress, queue aging, mentor
                load, and blocker friction (F29 / W01 / A03).
              </p>
            </div>
          </div>
        </div>

        {/* Action Controls: Catalog Inspection & Role-Scoped Export */}
        <div className="flex items-center gap-2">
          <MetricCatalogDialog />
          <ProgrammeHealthExportDialog
            filter={{
              cohortId: selectedCohortId,
              trackId: selectedTrackId || undefined,
              windowDays: selectedWindowDays,
            }}
            cohortCode={report.overview.cohortCode}
            trackCode={selectedTrack?.code}
            canExport={canExport}
          />
        </div>
      </div>

      {/* 2. Scope & Window Filters Bar */}
      <ProgrammeHealthFilterBar
        cohorts={cohorts}
        tracks={tracks}
        selectedCohortId={selectedCohortId}
        selectedTrackId={selectedTrackId}
        selectedWindowDays={selectedWindowDays}
        isTrackLead={isTrackLead}
        canChangeCohort={canChangeCohort}
        canChangeTrack={canChangeTrack}
      />

      {/* 3. Freshness & Data Stream Provenance Banner */}
      <StaleDataBanner metadata={report.metadata} />

      {/* 4. Top-level KPI Scorecards */}
      <section aria-label="Key Performance Indicators">
        <ProgrammeHealthKpiScorecards report={report} />
      </section>

      {/* 5. Operational Queue Aging Visualizations */}
      <section aria-label="Review Queue Latency and Aging">
        <div className="mb-3 flex items-center gap-2">
          <Clock className="size-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-bold text-foreground">
            Review Queue Latency & Aging Breakdown
          </h2>
        </div>
        <QueueAgingVisualization queues={report.reviewQueues} />
      </section>

      {/* 6. Blocker Health & Resolution Friction */}
      <section aria-label="Blocker Health and Resolution Breakdown">
        <div className="mb-3 flex items-center gap-2">
          <Shield className="size-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-bold text-foreground">
            Blocker Health & Friction Breakdown
          </h2>
        </div>
        <BlockerHealthBreakdown blockers={report.blockers} />
      </section>

      {/* 7. Milestone & Mission Completion Breakdown Table */}
      <section aria-label="Milestone Completion Breakdown">
        <div className="mb-3 flex items-center gap-2">
          <GraduationCap className="size-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-bold text-foreground">
            Milestone Readiness & Journey Drop-Off
          </h2>
        </div>
        <MilestonesSummaryTable milestones={report.milestones.milestones} />
      </section>

      {/* 8. Mentorship Capacity & Workload Breakdown */}
      <section aria-label="Mentorship Capacity and Workload">
        <div className="mb-3 flex items-center gap-2">
          <UserCheck className="size-4 text-primary" aria-hidden="true" />
          <h2 className="text-sm font-bold text-foreground">
            Mentorship Capacity & Workload Allocation
          </h2>
        </div>
        <MentorWorkloadBreakdown mentorLoad={report.mentorLoad} />
      </section>
    </div>
  );
}
