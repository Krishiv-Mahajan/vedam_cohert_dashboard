"use client";

import React, { useState, useEffect } from "react";
import { X, History, User, Clock, Loader2 } from "lucide-react";
import type {
  SystemSettingItem,
  SystemSettingRevisionItem,
} from "../types/system";
import { getSystemSettingRevisions } from "../actions/get-system-setting-revisions";

interface SettingRevisionsDialogProps {
  setting: SystemSettingItem | null;
  isOpen: boolean;
  onClose: () => void;
}

function SettingRevisionsContent({
  setting,
  onClose,
}: {
  setting: SystemSettingItem;
  onClose: () => void;
}) {
  const [revisions, setRevisions] = useState<SystemSettingRevisionItem[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    getSystemSettingRevisions(setting.key)
      .then((data) => {
        if (active) {
          setRevisions(data);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          console.error("Error fetching setting revisions:", err);
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [setting.key]);

  return (
    <div className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl border border-border bg-card p-6 shadow-2xl">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div className="flex items-center gap-2.5">
          <History className="h-5 w-5 text-purple-600" />
          <div>
            <h3 className="text-base font-bold text-foreground">
              Configuration Revision History
            </h3>
            <p className="font-mono text-xs font-semibold text-purple-700">
              {setting.key}
            </p>
          </div>
        </div>
        <button
          onClick={onClose}
          className="rounded-lg p-1.5 text-muted-foreground hover:bg-gray-100 hover:text-muted-foreground"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto py-4">
        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-purple-600" />
          </div>
        ) : revisions.length === 0 ? (
          <div className="py-8 text-center text-xs text-muted-foreground">
            No historical revisions found for this setting.
          </div>
        ) : (
          <div className="space-y-4">
            {revisions.map((rev, index) => (
              <div
                key={rev.id}
                className="rounded-xl border border-border bg-muted/50 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <span className="text-2xs rounded-md bg-purple-100 px-2 py-0.5 font-mono font-semibold text-purple-800">
                      Rev #{revisions.length - index}
                    </span>
                    <span className="flex items-center gap-1 font-medium text-foreground">
                      <User className="h-3.5 w-3.5 text-muted-foreground" />
                      {rev.changedByName}
                    </span>
                  </div>
                  <span className="text-2xs flex items-center gap-1 text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {new Date(rev.createdAt).toLocaleString()}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Previous Value */}
                  <div>
                    <span className="text-2xs font-semibold tracking-wider text-muted-foreground uppercase">
                      Previous Value
                    </span>
                    <pre className="text-2xs mt-1 max-h-36 overflow-auto rounded-lg border border-border bg-card p-2.5 font-mono text-foreground">
                      {rev.previousValue !== null &&
                      rev.previousValue !== undefined
                        ? JSON.stringify(rev.previousValue, null, 2)
                        : "null (Initial Configuration)"}
                    </pre>
                  </div>

                  {/* New Value */}
                  <div>
                    <span className="text-2xs font-semibold tracking-wider text-purple-700 uppercase">
                      New Value
                    </span>
                    <pre className="text-2xs mt-1 max-h-36 overflow-auto rounded-lg border border-purple-200 bg-purple-50/30 p-2.5 font-mono text-purple-900">
                      {JSON.stringify(rev.newValue, null, 2)}
                    </pre>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border-t border-border pt-4 text-right">
        <button
          onClick={onClose}
          className="rounded-xl border border-border px-4 py-2 text-xs font-semibold text-foreground hover:bg-muted"
        >
          Close
        </button>
      </div>
    </div>
  );
}

export function SettingRevisionsDialog({
  setting,
  isOpen,
  onClose,
}: SettingRevisionsDialogProps) {
  if (!isOpen || !setting) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <SettingRevisionsContent
        key={setting.key}
        setting={setting}
        onClose={onClose}
      />
    </div>
  );
}
