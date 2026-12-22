"use client";

import React, { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Shield,
  Clock,
  History,
  Filter,
  ChevronLeft,
  ChevronRight,
  Info,
  Inbox,
  RefreshCw,
  UserPlus,
} from "lucide-react";
import { RoleGrantCard } from "./role-grant-card";
import { DecideRoleGrantDialog } from "./decide-role-grant-dialog";
import { RevokeRoleGrantDialog } from "./revoke-role-grant-dialog";
import { RequestRoleGrantDialog } from "./request-role-grant-dialog";
import { EmptyState } from "@/components/shared/EmptyState";
import {
  APP_ROLES,
  GRANT_SCOPE_TYPES,
  type AppRole,
  type GrantScopeType,
  type RoleGrantItem,
  type RoleGrantsPaginatedResult,
} from "../types/roles";

interface RoleGrantsInboxProps {
  activeTab: "active" | "pending" | "history";
  result: RoleGrantsPaginatedResult;
  selectedRole?: AppRole;
  selectedScopeType?: GrantScopeType;
  selectedStatus?: string;
  currentUserId?: string;
  isGovernance: boolean;
  isPlatformAdmin: boolean;
}

const TABS = [
  { id: "active", label: "Active Grants", icon: Shield },
  { id: "pending", label: "Pending Requests", icon: Clock },
  { id: "history", label: "Grant History", icon: History },
] as const;

const HISTORY_STATUS_OPTIONS = [
  { value: "all", label: "All Historical Statuses" },
  { value: "active", label: "Active" },
  { value: "expired", label: "Expired" },
  { value: "rejected", label: "Rejected" },
  { value: "revoked", label: "Revoked" },
];

export function RoleGrantsInbox({
  activeTab,
  result,
  selectedRole,
  selectedScopeType,
  selectedStatus,
  currentUserId,
  isGovernance,
  isPlatformAdmin,
}: RoleGrantsInboxProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [isNavigating, startTransition] = useTransition();

  // Dialog states
  const [grantToDecide, setGrantToDecide] = useState<RoleGrantItem | null>(
    null,
  );
  const [grantToRevoke, setGrantToRevoke] = useState<RoleGrantItem | null>(
    null,
  );
  const [isRequestDialogOpen, setIsRequestDialogOpen] =
    useState<boolean>(false);

  const isGovOrAdmin = isGovernance || isPlatformAdmin;

  const updateQueryParams = (updates: Record<string, string | null>) => {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    for (const [key, value] of Object.entries(updates)) {
      if (value === null || value === "" || value === "all") {
        params.delete(key);
      } else {
        params.set(key, value);
      }
    }
    startTransition(() => {
      router.push(`/settings/roles?${params.toString()}`);
    });
  };

  const handleTabChange = (tabId: string) => {
    updateQueryParams({
      tab: tabId === "active" ? null : tabId,
      status: null,
      page: null,
    });
  };

  const handleRoleChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    updateQueryParams({
      role: e.target.value || null,
      page: null,
    });
  };

  const handleScopeTypeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    updateQueryParams({
      scopeType: e.target.value || null,
      page: null,
    });
  };

  const handleStatusChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    updateQueryParams({
      status: e.target.value || null,
      page: null,
    });
  };

  const handlePageChange = (newPage: number) => {
    updateQueryParams({
      page: newPage <= 1 ? null : String(newPage),
    });
  };

  const handleRefresh = () => {
    startTransition(() => {
      router.refresh();
    });
  };

  return (
    <div className="space-y-6">
      {/* Governance & D04 Policy Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-purple-100 bg-purple-50/60 p-4 text-xs text-purple-900">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-purple-700" />
        <div>
          <span className="font-semibold">
            F31 Access Governance & Policy Notice:
          </span>{" "}
          Role assignments require an approved grant in an active validity
          window with separation of duties (Feature Book F31). The operational
          approver roster and initial roles remain unresolved under Launch
          Decision D04. Direct self-service grant creation is not enabled until
          an approved policy version names the approver roster and scope
          boundaries.
        </div>
      </div>

      {/* Tabs and Refresh Header */}
      <div className="flex flex-col gap-4 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleTabChange(tab.id)}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  isActive
                    ? "bg-purple-900 text-white shadow-xs"
                    : "border border-border bg-card text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <Icon
                  className={`h-4 w-4 ${isActive ? "text-purple-200" : "text-muted-foreground"}`}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          {isGovOrAdmin && (
            <button
              type="button"
              onClick={() => setIsRequestDialogOpen(true)}
              disabled={isNavigating}
              className="flex items-center gap-1.5 rounded-lg bg-purple-900 px-3 py-1.5 text-xs font-medium text-white shadow-xs hover:bg-purple-800 disabled:opacity-50"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>Request Role Grant</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={isNavigating}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-card px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50"
            title="Refresh list"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 text-muted-foreground ${isNavigating ? "animate-spin" : ""}`}
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3 text-xs shadow-card">
        <div className="flex items-center gap-1.5 font-medium text-muted-foreground">
          <Filter className="h-3.5 w-3.5" />
          <span>Filters:</span>
        </div>

        {/* Role Filter */}
        <div className="w-full sm:w-auto">
          <select
            value={selectedRole ?? ""}
            onChange={handleRoleChange}
            aria-label="Filter by Role"
            className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600 sm:w-44"
          >
            <option value="">All Staff Roles</option>
            {APP_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        {/* Scope Type Filter */}
        <div className="w-full sm:w-auto">
          <select
            value={selectedScopeType ?? ""}
            onChange={handleScopeTypeChange}
            aria-label="Filter by Scope Type"
            className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground capitalize focus:border-purple-600 focus:ring-1 focus:ring-purple-600 sm:w-44"
          >
            <option value="">All Scope Types</option>
            {GRANT_SCOPE_TYPES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
        </div>

        {/* Status Filter for History tab */}
        {activeTab === "history" && (
          <div className="w-full sm:w-auto">
            <select
              value={selectedStatus ?? "all"}
              onChange={handleStatusChange}
              aria-label="Filter by Status"
              className="w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600 sm:w-44"
            >
              {HISTORY_STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Grant Items List */}
      <div className="space-y-3">
        {result.items.length === 0 ? (
          <EmptyState
            icon={Inbox}
            title={
              activeTab === "active"
                ? "No active role grants found"
                : activeTab === "pending"
                  ? "No pending grant requests"
                  : "No grant history records found"
            }
            description={
              activeTab === "active"
                ? "There are currently no active staff role grants matching your filter criteria."
                : activeTab === "pending"
                  ? "All role grant requests have been resolved. Check the Grant History tab to review past decisions."
                  : "No historical decisions or revocations match the selected parameters."
            }
          />
        ) : (
          result.items.map((grant) => (
            <RoleGrantCard
              key={grant.id}
              grant={grant}
              currentUserId={currentUserId}
              isGovernance={isGovernance}
              isPlatformAdmin={isPlatformAdmin}
              onDecide={(g) => setGrantToDecide(g)}
              onRevoke={(g) => setGrantToRevoke(g)}
            />
          ))
        )}
      </div>

      {/* Pagination Controls */}
      {result.totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
          <div>
            Showing page{" "}
            <span className="font-semibold text-foreground">{result.page}</span>{" "}
            of{" "}
            <span className="font-semibold text-foreground">
              {result.totalPages}
            </span>{" "}
            ({result.total} total grants)
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handlePageChange(result.page - 1)}
              disabled={result.page <= 1 || isNavigating}
              className="flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 font-medium hover:bg-muted disabled:opacity-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </button>
            <button
              type="button"
              onClick={() => handlePageChange(result.page + 1)}
              disabled={result.page >= result.totalPages || isNavigating}
              className="flex items-center gap-1 rounded-lg border border-border bg-card px-3 py-1.5 font-medium hover:bg-muted disabled:opacity-50"
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Decision Dialog */}
      {grantToDecide && (
        <DecideRoleGrantDialog
          grant={grantToDecide}
          isOpen={Boolean(grantToDecide)}
          onClose={() => setGrantToDecide(null)}
          onSuccess={handleRefresh}
          currentUserId={currentUserId}
          isGovernance={isGovernance}
        />
      )}

      {/* Revocation Dialog */}
      {grantToRevoke && (
        <RevokeRoleGrantDialog
          grant={grantToRevoke}
          isOpen={Boolean(grantToRevoke)}
          onClose={() => setGrantToRevoke(null)}
          onSuccess={handleRefresh}
          currentUserId={currentUserId}
          isGovOrAdmin={isGovOrAdmin}
        />
      )}

      {/* Request Role Grant Dialog */}
      {isRequestDialogOpen && (
        <RequestRoleGrantDialog
          isOpen={isRequestDialogOpen}
          onClose={() => setIsRequestDialogOpen(false)}
          onSuccess={() => {
            handleTabChange("pending");
            handleRefresh();
          }}
          currentUserId={currentUserId}
          isGovernance={isGovernance}
          isPlatformAdmin={isPlatformAdmin}
        />
      )}
    </div>
  );
}
