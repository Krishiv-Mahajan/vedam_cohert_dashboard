import React from "react";
import type {
  ApplicationDraft,
  ApplicationStatus,
  ApplicationStatusEvent,
} from "../types/application";

interface ApplicationStatusCardProps {
  application: ApplicationDraft | null;
  cohortCode?: string;
  history?: ApplicationStatusEvent[];
}

const STATUS_CONFIG: Record<
  ApplicationStatus,
  { label: string; bg: string; text: string; dot: string; description: string }
> = {
  draft: {
    label: "Draft",
    bg: "bg-blue-50 border-blue-200",
    text: "text-blue-700",
    dot: "bg-blue-500",
    description:
      "Your application is saved as a draft and can be freely updated.",
  },
  submitted: {
    label: "Submitted",
    bg: "bg-indigo-50 border-indigo-200",
    text: "text-indigo-700",
    dot: "bg-indigo-500",
    description:
      "Your application has been received and is queued for admissions review.",
  },
  under_review: {
    label: "Under Review",
    bg: "bg-amber-50 border-amber-200",
    text: "text-amber-700",
    dot: "bg-amber-500",
    description:
      "The admissions committee is actively evaluating your application.",
  },
  needs_information: {
    label: "Needs Information",
    bg: "bg-orange-50 border-orange-200",
    text: "text-orange-700",
    dot: "bg-orange-500",
    description:
      "Additional details are requested before an admission decision can be finalized.",
  },
  accepted: {
    label: "Accepted",
    bg: "bg-emerald-50 border-emerald-200",
    text: "text-emerald-700",
    dot: "bg-emerald-500",
    description: "Congratulations! You have been admitted to the cohort.",
  },
  declined: {
    label: "Declined",
    bg: "bg-rose-50 border-rose-200",
    text: "text-rose-700",
    dot: "bg-rose-500",
    description: "We are unable to offer admission for this cohort.",
  },
  withdrawn: {
    label: "Withdrawn",
    bg: "bg-muted border-border",
    text: "text-foreground",
    dot: "bg-muted0",
    description: "This application was withdrawn.",
  },
};

export function ApplicationStatusCard({
  application,
  cohortCode = "Cohort 01",
  history = [],
}: ApplicationStatusCardProps) {
  const status = application?.status || "draft";
  const config = STATUS_CONFIG[status];

  return (
    <div className="w-full space-y-4">
      {/* Status Header Banner */}
      <div className={`rounded-xl border p-4 sm:p-5 ${config.bg}`}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="relative flex h-2.5 w-2.5">
              <span
                className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${config.dot}`}
              />
              <span
                className={`relative inline-flex h-2.5 w-2.5 rounded-full ${config.dot}`}
              />
            </span>
            <span
              className={`text-sm font-semibold tracking-tight ${config.text}`}
            >
              {config.label} — {cohortCode}
            </span>
          </div>

          {application?.updated_at && (
            <span className="text-xs text-muted-foreground">
              Last saved:{" "}
              {new Date(application.updated_at).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              })}
            </span>
          )}
        </div>

        <p className="mt-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
          {config.description}
        </p>

        {/* Display decision reason if given */}
        {application?.decision_reason && (
          <div className="mt-3 rounded-lg border border-border bg-card/80 p-3 text-xs text-foreground">
            <span className="font-semibold text-foreground">
              Reviewer Note:{" "}
            </span>
            {application.decision_reason}
          </div>
        )}

        {/* Display status audit history events if transitions have occurred */}
        {history.length > 1 && (
          <div className="mt-3.5 border-t border-black/5 pt-3">
            <span className="text-[11px] font-semibold tracking-wider text-foreground uppercase">
              Status History
            </span>
            <ul className="mt-2 space-y-1.5">
              {history.map((evt) => (
                <li
                  key={evt.id}
                  className="flex items-center justify-between text-xs text-muted-foreground"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-gray-400" />
                    <span>
                      {evt.from_status ? (
                        <>
                          <span className="font-mono text-[11px]">
                            {evt.from_status}
                          </span>{" "}
                          &rarr;{" "}
                        </>
                      ) : (
                        "Created as "
                      )}
                      <span className="font-semibold text-foreground">
                        {evt.to_status}
                      </span>
                    </span>
                    {evt.reason && (
                      <span className="text-muted-foreground italic">
                        ({evt.reason})
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    {new Date(evt.created_at).toLocaleDateString()}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
