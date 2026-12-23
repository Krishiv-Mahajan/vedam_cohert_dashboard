"use client";

import React from "react";
import Link from "next/link";
import {
  ShieldCheck,
  ArrowRight,
  PlusCircle,
  Clock,
  Layers,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { PolicyItem, PolicyVersionItem } from "../types/policies";
import { AUTHORIZED_DECISION_RESOLUTIONS } from "../types/policies";
import { PolicyStatusBadge } from "./policy-status-badge";

interface PolicyCardProps {
  policy: PolicyItem;
  activeVersion?: PolicyVersionItem | null;
  versionsCount?: number;
  isGovernance: boolean;
  onDraftClick?: (policy: PolicyItem) => void;
}

export function PolicyCard({
  policy,
  activeVersion,
  versionsCount = 0,
  isGovernance,
  onDraftClick,
}: PolicyCardProps) {
  const associatedDecisions = AUTHORIZED_DECISION_RESOLUTIONS[policy.key] ?? [];

  return (
    <div className="group flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-6 shadow-xs transition-all duration-200 hover:border-purple-200 hover:shadow-sm">
      <div>
        {/* Top Header: Icon & Badges */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-purple-100 bg-purple-50/80 text-purple-700">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="rounded-md border border-purple-100 bg-purple-50 px-2 py-0.5 font-mono text-xs font-semibold text-purple-700">
                {policy.key}
              </span>
              <h3 className="mt-1 text-base font-bold text-foreground group-hover:text-purple-950">
                {policy.title}
              </h3>
            </div>
          </div>

          <div>
            {activeVersion ? (
              <PolicyStatusBadge status={activeVersion.status} />
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-600/20 ring-inset">
                <Clock className="h-3 w-3 text-amber-600" />
                No Active Version
              </span>
            )}
          </div>
        </div>

        {/* Description */}
        <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
          {policy.description ||
            "Governance policy rules, thresholds, and parameters."}
        </p>

        {/* Metadata Details */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Layers className="h-3.5 w-3.5 text-muted-foreground" />
            <span>
              {versionsCount} {versionsCount === 1 ? "version" : "versions"}
            </span>
          </span>

          {activeVersion && (
            <>
              <span className="text-gray-300">•</span>
              <span className="font-medium text-emerald-700">
                Current: v{activeVersion.version_number}
              </span>
            </>
          )}

          {associatedDecisions.length > 0 && (
            <>
              <span className="text-gray-300">•</span>
              <span className="font-mono text-[11px] text-muted-foreground">
                Resolves: {associatedDecisions.join(", ")}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-border pt-4">
        {isGovernance && onDraftClick ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onDraftClick(policy)}
            className="flex items-center gap-1.5 text-xs font-semibold text-purple-700 hover:bg-purple-50 hover:text-purple-800"
          >
            <PlusCircle className="h-3.5 w-3.5" />
            <span>Draft vNext</span>
          </Button>
        ) : (
          <span />
        )}

        <Link
          href={`/settings/policies/${policy.id}`}
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-purple-600 hover:bg-purple-50 hover:text-purple-800"
        >
          <span>View Policy &amp; History</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  );
}
