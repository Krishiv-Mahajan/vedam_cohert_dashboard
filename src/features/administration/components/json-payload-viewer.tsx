"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronRight, Code } from "lucide-react";

interface JsonPayloadViewerProps {
  payload: Record<string, unknown>;
  title?: string;
}

/**
 * Safely renders untrusted JSON payload data in a structured, collapsible format.
 * Prevents HTML/script injection by treating all keys and values as raw text strings.
 */
export function JsonPayloadViewer({
  payload,
  title = "Request Payload",
}: JsonPayloadViewerProps) {
  const [isExpanded, setIsExpanded] = useState(true);
  const keys = Object.keys(payload ?? {});

  return (
    <div className="rounded-lg border border-border bg-card/50 text-card-foreground">
      <button
        type="button"
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex w-full items-center justify-between p-4 text-left font-medium transition-colors hover:bg-muted/30"
        aria-expanded={isExpanded}
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
          <Code className="h-4 w-4 text-primary" />
          {title} ({keys.length} {keys.length === 1 ? "field" : "fields"})
        </span>
        {isExpanded ? (
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        ) : (
          <ChevronRight className="h-4 w-4 text-muted-foreground" />
        )}
      </button>

      {isExpanded && (
        <div className="border-t border-border p-4">
          {keys.length === 0 ? (
            <p className="text-xs text-muted-foreground italic">
              Empty payload object.
            </p>
          ) : (
            <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {keys.map((key) => {
                const val = payload[key];
                let displayVal = "";
                if (typeof val === "object" && val !== null) {
                  displayVal = JSON.stringify(val, null, 2);
                } else {
                  displayVal = String(val ?? "null");
                }

                return (
                  <div
                    key={key}
                    className="overflow-hidden rounded bg-muted/40 p-2.5 text-xs"
                  >
                    <dt className="truncate font-mono font-medium text-muted-foreground">
                      {key}
                    </dt>
                    <dd className="mt-1 font-mono break-all whitespace-pre-wrap text-foreground">
                      {displayVal}
                    </dd>
                  </div>
                );
              })}
            </dl>
          )}
        </div>
      )}
    </div>
  );
}
