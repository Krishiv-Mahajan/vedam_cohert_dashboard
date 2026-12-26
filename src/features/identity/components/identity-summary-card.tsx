import React from "react";
import type { CanonicalIdentityProfile } from "../types/profile";
import { ShieldCheck, GraduationCap, Sparkles, UserCheck } from "lucide-react";
import { cn } from "@/lib/utils";

interface IdentitySummaryCardProps {
  identityProfile: CanonicalIdentityProfile | null;
}

export function IdentitySummaryCard({
  identityProfile,
}: IdentitySummaryCardProps) {
  if (!identityProfile) return null;

  const { profile, studentIdentity, staffRoles, effectiveRoleLabel } =
    identityProfile;

  const isStudent = Boolean(studentIdentity);
  const isStaff = staffRoles.length > 0;

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card p-6 shadow-card sm:p-7">
      {/* Header: Person & Additive Role Badge */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4">
          <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl border border-border/80 bg-primary/10 text-lg font-bold text-primary">
            {profile.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={profile.avatar_url}
                alt={profile.display_name || profile.full_name || "Avatar"}
                className="size-12 rounded-2xl object-cover"
              />
            ) : (
              (profile.display_name || profile.full_name || profile.email)
                .charAt(0)
                .toUpperCase()
            )}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-foreground sm:text-lg">
                {profile.display_name || profile.full_name || "Member Profile"}
              </h2>
              {profile.display_name && profile.full_name && (
                <span className="text-xs text-muted-foreground">
                  ({profile.full_name})
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">{profile.email}</p>
          </div>
        </div>

        {/* Additive Role Badge */}
        <div>
          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ring-1",
              isStudent && isStaff
                ? "bg-primary/10 text-primary ring-primary/20"
                : isStaff
                  ? "bg-violet-50 text-violet-700 ring-violet-200"
                  : "bg-emerald-50 text-emerald-700 ring-emerald-200",
            )}
          >
            <Sparkles className="size-3.5" aria-hidden="true" />
            <span>{effectiveRoleLabel}</span>
          </span>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-5 border-t border-border/60 pt-6 sm:grid-cols-2">
        {/* Left Column: Baseline Student Profile */}
        <div className="rounded-xl border border-border/70 bg-muted/30 p-4">
          <div className="flex items-center gap-2 pb-2">
            <GraduationCap className="size-4 text-emerald-600" />
            <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
              Student Identity &amp; Enrolment
            </h3>
          </div>

          {studentIdentity ? (
            <div className="space-y-2 pt-1 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Enrolled Cohort:</span>
                <span className="font-semibold text-foreground">
                  {studentIdentity.cohortName} ({studentIdentity.cohortCode})
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">Academic Year:</span>
                <span className="font-semibold text-foreground">
                  Year {studentIdentity.academicYear}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">
                  Participation Status:
                </span>
                <span
                  className={cn(
                    "rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize",
                    studentIdentity.status === "active" &&
                      "bg-emerald-100/80 text-emerald-800",
                    studentIdentity.status === "paused" &&
                      "bg-amber-100/80 text-amber-800",
                    studentIdentity.status === "graduated" &&
                      "bg-purple-100/80 text-purple-800",
                    studentIdentity.status === "withdrawn" &&
                      "bg-rose-100/80 text-rose-800",
                  )}
                >
                  {studentIdentity.status}
                </span>
              </div>
            </div>
          ) : (
            <p className="pt-1 text-xs text-muted-foreground">
              Not currently enrolled as an active student or graduate.
            </p>
          )}
        </div>

        {/* Right Column: Additive Staff Authority & Capabilities */}
        <div className="rounded-xl border border-border/70 bg-muted/30 p-4">
          <div className="flex items-center gap-2 pb-2">
            <ShieldCheck className="size-4 text-primary" />
            <h3 className="text-xs font-bold tracking-wider text-muted-foreground uppercase">
              Additive Roles &amp; Operational Grants
            </h3>
          </div>

          {staffRoles.length > 0 ? (
            <div className="space-y-2 pt-1">
              {staffRoles.map((grant) => (
                <div
                  key={grant.id}
                  className="flex items-center justify-between rounded-lg border border-border/60 bg-background px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <UserCheck className="size-3.5 text-primary" />
                    <span className="font-semibold text-foreground">
                      {grant.roleLabel}
                    </span>
                  </div>
                  <span className="rounded-md bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground capitalize">
                    {grant.scopeType}
                    {grant.scopeId ? ` · ${grant.scopeId.slice(0, 8)}` : ""}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="pt-1 text-xs text-muted-foreground">
              Baseline student participation only. No administrative roles
              granted.
            </p>
          )}
        </div>
      </div>

      {/* Footer architectural note */}
      <div className="mt-4 border-t border-border/40 pt-3">
        <p className="text-[11px] text-muted-foreground">
          <strong>Architectural invariant:</strong> One identity, one student
          profile, multiple additive roles. Personal profile edits do not grant
          or alter permissions.
        </p>
      </div>
    </div>
  );
}
