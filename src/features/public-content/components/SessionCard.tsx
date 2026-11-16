import React from "react";
import {
  Calendar,
  Clock,
  MapPin,
  User,
  FileText,
  Ban,
  AlertCircle,
} from "lucide-react";
import type { PublicSessionSummary } from "../types";

interface SessionCardProps {
  session: PublicSessionSummary;
  hasApprovedCalendar?: boolean;
}

export function SessionCard({
  session,
  hasApprovedCalendar = false,
}: SessionCardProps) {
  const isCancelled = session.status === "cancelled";

  return (
    <article
      className={`rounded-xl border bg-card p-6 shadow-xs transition ${
        isCancelled
          ? "border-destructive/30 bg-destructive/5 opacity-85"
          : "border-border hover:border-border/80"
      }`}
      aria-labelledby={`session-title-${session.id}`}
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="rounded bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
            {session.code}
          </span>
          <span className="text-xs font-medium text-muted-foreground">
            {hasApprovedCalendar
              ? `Day ${session.dayNumber}`
              : `Relative Day ${session.dayNumber}`}
          </span>
          {session.trackName && (
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground">
              {session.trackName}
            </span>
          )}
        </div>

        {/* Status badges */}
        {isCancelled ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-semibold text-destructive">
            <Ban className="size-3.5" aria-hidden="true" />
            Cancelled
          </span>
        ) : session.status === "proposed" ? (
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
            <AlertCircle className="size-3.5" aria-hidden="true" />
            Proposed
          </span>
        ) : (
          <span className="inline-flex items-center rounded-md bg-emerald-500/10 px-2 py-0.5 text-xs font-semibold text-emerald-600 capitalize dark:text-emerald-400">
            {session.status}
          </span>
        )}
      </div>

      <h3
        id={`session-title-${session.id}`}
        className="font-heading text-lg font-semibold tracking-tight text-foreground"
      >
        {session.title}
      </h3>

      {session.objectives && (
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {session.objectives}
        </p>
      )}

      {/* Date & Time if approved and scheduled */}
      {(session.scheduledStart || session.locationLabel) && !isCancelled && (
        <div className="mt-4 flex flex-wrap gap-4 border-t border-border/40 pt-3 text-xs text-muted-foreground">
          {session.scheduledStart && (
            <div className="flex items-center gap-1.5">
              <Calendar className="size-3.5" aria-hidden="true" />
              <time dateTime={session.scheduledStart}>
                {new Date(session.scheduledStart).toLocaleDateString(
                  undefined,
                  {
                    month: "short",
                    day: "numeric",
                    year: "numeric",
                  },
                )}
              </time>
              <Clock className="ml-1 size-3.5" aria-hidden="true" />
              <span>
                {new Date(session.scheduledStart).toLocaleTimeString(
                  undefined,
                  {
                    hour: "2-digit",
                    minute: "2-digit",
                  },
                )}
              </span>
            </div>
          )}
          {session.locationLabel && (
            <div className="flex items-center gap-1.5">
              <MapPin className="size-3.5" aria-hidden="true" />
              <span>{session.locationLabel}</span>
            </div>
          )}
        </div>
      )}

      {/* Public Speakers */}
      {session.speakers.length > 0 && (
        <div className="mt-4 border-t border-border/40 pt-3">
          <h4 className="mb-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
            Speakers
          </h4>
          <div className="flex flex-wrap gap-2">
            {session.speakers.map((sp) => {
              const isSpeakerProposed = sp.status === "proposed";
              return (
                <div
                  key={sp.id}
                  className="flex items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-2.5 py-1 text-xs"
                >
                  <User
                    className="size-3.5 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span className="font-medium text-foreground">
                    {sp.displayName}
                  </span>
                  {isSpeakerProposed && (
                    <span className="py-0.2 rounded bg-amber-500/10 px-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                      Proposed
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Published Resources */}
      {session.resources.length > 0 && !isCancelled && (
        <div className="mt-3 flex flex-wrap gap-2">
          {session.resources.map((res) => (
            <a
              key={res.id}
              href={res.url ?? "#"}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded text-xs font-medium text-primary hover:underline"
            >
              <FileText className="size-3.5" aria-hidden="true" />
              <span>{res.title}</span>
            </a>
          ))}
        </div>
      )}
    </article>
  );
}
