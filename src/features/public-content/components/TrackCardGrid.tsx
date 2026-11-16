import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Sparkles,
  Code2,
  Cpu,
  Terminal,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PublicTrackSummary } from "../types";

interface TrackCardGridProps {
  tracks: PublicTrackSummary[];
}

const trackIconMap: Record<string, React.ReactNode> = {
  web_apps: <Layers className="size-5 text-indigo-500" aria-hidden="true" />,
  python_ai: (
    <Sparkles className="size-5 text-emerald-500" aria-hidden="true" />
  ),
  systems_devops: <Cpu className="size-5 text-amber-500" aria-hidden="true" />,
  developer_tools: (
    <Terminal className="size-5 text-sky-500" aria-hidden="true" />
  ),
};

export function TrackCardGrid({ tracks }: TrackCardGridProps) {
  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      {tracks.map((track) => {
        const icon = trackIconMap[track.code] || (
          <Code2 className="size-5 text-primary" aria-hidden="true" />
        );

        return (
          <div
            key={track.id}
            className="group flex flex-col justify-between rounded-xl border border-border bg-card p-6 shadow-xs transition hover:border-border/80 hover:shadow-sm"
          >
            <div>
              <div className="mb-4 inline-flex size-10 items-center justify-center rounded-lg bg-muted">
                {icon}
              </div>
              <h3 className="font-heading text-lg font-semibold tracking-tight text-foreground">
                {track.name}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {track.summary ??
                  "Focused curriculum, weekly guided missions, and real-world repository contributions."}
              </p>
            </div>
            <div className="mt-6 border-t border-border/50 pt-4">
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="h-auto p-0 text-xs font-medium text-primary hover:bg-transparent"
              >
                <Link
                  href="/programme"
                  className="inline-flex items-center gap-1 group-hover:underline"
                >
                  View Syllabus
                  <ArrowRight
                    className="size-3.5 transition group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </Button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
