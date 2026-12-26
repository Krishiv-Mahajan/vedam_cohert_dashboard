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
import { SpotlightCard } from "@/components/shared";
import type { PublicTrackSummary } from "../types";

interface TrackCardGridProps {
  tracks: PublicTrackSummary[];
  columns?: 2 | 4;
  showDetailsLink?: boolean;
}

interface TrackVisualConfig {
  icon: React.ReactNode;
  iconBg: string;
  badgeBg: string;
  borderHover: string;
  bgGradient: string;
  glowColor: string;
  focusArea: string;
}

const trackConfigMap: Record<string, TrackVisualConfig> = {
  web_apps: {
    icon: <Layers className="size-5 text-[#8A18FF]" aria-hidden="true" />,
    iconBg: "bg-[#8A18FF]/15 border-[#8A18FF]/30",
    badgeBg: "bg-[#8A18FF]/10 text-[#8A18FF] border border-[#8A18FF]/20",
    borderHover: "hover:border-[#8A18FF]/60",
    bgGradient:
      "bg-gradient-to-br from-[#8A18FF]/[0.04] via-card to-[#8A18FF]/[0.08]",
    glowColor: "from-[#8A18FF]/20",
    focusArea: "Days 29–180 • Primary Track",
  },
  python_ai: {
    icon: <Sparkles className="size-5 text-[#F97D03]" aria-hidden="true" />,
    iconBg: "bg-[#F97D03]/15 border-[#F97D03]/30",
    badgeBg: "bg-[#F97D03]/10 text-[#C96400] border border-[#F97D03]/20",
    borderHover: "hover:border-[#F97D03]/60",
    bgGradient:
      "bg-gradient-to-br from-[#F97D03]/[0.04] via-card to-[#F97D03]/[0.08]",
    glowColor: "from-[#F97D03]/20",
    focusArea: "Days 29–180 • Primary Track",
  },
  systems_devops: {
    icon: <Cpu className="size-5 text-[#0B6B7E]" aria-hidden="true" />,
    iconBg: "bg-[#0B6B7E]/15 border-[#0B6B7E]/30",
    badgeBg: "bg-[#0B6B7E]/10 text-[#0B6B7E] border border-[#0B6B7E]/20",
    borderHover: "hover:border-[#0B6B7E]/60",
    bgGradient:
      "bg-gradient-to-br from-[#0B6B7E]/[0.04] via-card to-[#0B6B7E]/[0.08]",
    glowColor: "from-[#0B6B7E]/20",
    focusArea: "Days 29–180 • Primary Track",
  },
  developer_tools: {
    icon: <Terminal className="size-5 text-[#1F7A44]" aria-hidden="true" />,
    iconBg: "bg-[#1F7A44]/15 border-[#1F7A44]/30",
    badgeBg: "bg-[#1F7A44]/10 text-[#1F7A44] border border-[#1F7A44]/20",
    borderHover: "hover:border-[#1F7A44]/60",
    bgGradient:
      "bg-gradient-to-br from-[#1F7A44]/[0.04] via-card to-[#1F7A44]/[0.08]",
    glowColor: "from-[#1F7A44]/20",
    focusArea: "Days 29–180 • Primary Track",
  },
};

const defaultConfig: TrackVisualConfig = {
  icon: <Code2 className="size-5 text-primary" aria-hidden="true" />,
  iconBg: "bg-muted border-border",
  badgeBg: "bg-muted text-foreground border border-border",
  borderHover: "hover:border-primary/40",
  bgGradient:
    "bg-gradient-to-br from-primary/[0.03] via-card to-primary/[0.06]",
  glowColor: "from-primary/10",
  focusArea: "Days 29–180 • Primary Track",
};

export function TrackCardGrid({
  tracks,
  columns,
  showDetailsLink = true,
}: TrackCardGridProps) {
  const gridColsClass =
    columns === 4
      ? "grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4"
      : "grid grid-cols-1 gap-5 sm:grid-cols-2";

  return (
    <div className={gridColsClass}>
      {tracks.map((track) => {
        const config = trackConfigMap[track.code] || defaultConfig;

        return (
          <SpotlightCard
            key={track.id}
            id={track.code}
            className={`group relative flex scroll-mt-24 flex-col justify-between overflow-hidden rounded-xl border border-border ${config.bgGradient} p-6 shadow-card transition-all duration-200 hover:-translate-y-0.5 ${config.borderHover} hover:shadow-card-hover`}
          >
            {/* Subtle decorative corner radial tint */}
            <div
              aria-hidden="true"
              className={`pointer-events-none absolute -top-12 -right-12 size-36 rounded-full bg-gradient-to-br ${config.glowColor} to-transparent opacity-0 blur-xl transition-opacity duration-300 group-hover:opacity-100`}
            />

            <div>
              <div className="mb-4 flex items-center justify-between">
                <div
                  className={`inline-flex size-11 items-center justify-center rounded-xl border ${config.iconBg} shadow-2xs transition-transform duration-200 group-hover:scale-105`}
                >
                  {config.icon}
                </div>
                <span
                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ${config.badgeBg}`}
                >
                  {config.focusArea}
                </span>
              </div>

              <h3 className="font-heading text-lg font-bold tracking-tight text-foreground transition-colors group-hover:text-primary">
                {track.name}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                {track.summary ??
                  "Focused curriculum, weekly guided missions, and real-world repository contributions."}
              </p>
            </div>

            {showDetailsLink && (
              <div className="mt-6 border-t border-border/60 pt-4">
                <Button
                  asChild
                  variant="ghost"
                  size="sm"
                  className="h-auto p-0 text-xs font-semibold text-primary hover:bg-transparent"
                >
                  <Link
                    href={`/programme#${track.code}`}
                    className="inline-flex items-center gap-1.5 transition-transform group-hover:translate-x-0.5"
                  >
                    View Track Details &amp; Syllabus
                    <ArrowRight
                      className="size-3.5 transition group-hover:translate-x-0.5"
                      aria-hidden="true"
                    />
                  </Link>
                </Button>
              </div>
            )}
          </SpotlightCard>
        );
      })}
    </div>
  );
}
