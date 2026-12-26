"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Shield,
  Layers,
  Scale,
  PlusCircle,
  Clock,
  Filter,
  CheckCircle2,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared";
import type { PaginatedResult } from "../types/approvals";
import type {
  PolicyItem,
  PolicyVersionItem,
  PolicyDecisionItem,
} from "../types/policies";
import { POLICY_VERSION_STATUSES } from "../types/policies";
import { PolicyCard } from "./policy-card";
import { PolicyStatusBadge } from "./policy-status-badge";
import { PolicyDecisionBadge } from "./policy-decision-badge";
import { registerProgrammePolicyCatalogue } from "../actions/register-programme-policy-catalogue";
import { POLICY_DRAFT_TEMPLATES } from "../utils/policy-draft-templates";
import { CreatePolicyDraftDialog } from "./create-policy-draft-dialog";

interface PoliciesInboxProps {
  policies: PolicyItem[];
  activeVersions: PolicyVersionItem[];
  versionsResult: PaginatedResult<PolicyVersionItem>;
  decisions: PolicyDecisionItem[];
  activeTab: "catalogue" | "versions" | "decisions";
  selectedStatus?: string;
  selectedPolicyId?: string;
  isGovernance: boolean;
}

export function PoliciesInbox({
  policies,
  activeVersions,
  versionsResult,
  decisions,
  activeTab = "catalogue",
  selectedStatus,
  selectedPolicyId,
  isGovernance,
}: PoliciesInboxProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [registering, setRegistering] = useState(false);
  const [registrationError, setRegistrationError] = useState<string | null>(
    null,
  );
  const missingPolicyTypes = Object.keys(POLICY_DRAFT_TEMPLATES).some(
    (key) => !policies.some((policy) => policy.key === key),
  );

  async function handleRegisterCatalogue() {
    setRegistering(true);
    setRegistrationError(null);
    try {
      const result = await registerProgrammePolicyCatalogue();
      if (!result.success) {
        setRegistrationError(result.error);
      } else {
        router.refresh();
      }
    } catch {
      setRegistrationError("Could not register policy types. Try again.");
    } finally {
      setRegistering(false);
    }
  }

  // Create Draft Dialog state
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [draftTargetPolicyId, setDraftTargetPolicyId] = useState<
    string | undefined
  >();

  // Map policy ID -> count of versions
  const versionsCountMap = new Map<string, number>();
  for (const v of versionsResult.items) {
    versionsCountMap.set(
      v.policy_id,
      (versionsCountMap.get(v.policy_id) ?? 0) + 1,
    );
  }

  // Map policy ID -> active version
  const activeVersionMap = new Map<string, PolicyVersionItem>();
  for (const av of activeVersions) {
    activeVersionMap.set(av.policy_id, av);
  }

  // Open decisions count
  const openDecisionsCount = decisions.filter(
    (d) => d.status === "open",
  ).length;

  const handleTabChange = (tab: "catalogue" | "versions" | "decisions") => {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    params.set("tab", tab);
    params.delete("page");
    router.push(`/settings/policies?${params.toString()}`);
  };

  const handleStatusFilterChange = (status?: string) => {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    if (status && status !== "all") {
      params.set("status", status);
    } else {
      params.delete("status");
    }
    params.delete("page");
    router.push(`/settings/policies?${params.toString()}`);
  };

  const handlePolicyFilterChange = (policyId?: string) => {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    if (policyId && policyId !== "all") {
      params.set("policyId", policyId);
    } else {
      params.delete("policyId");
    }
    params.delete("page");
    router.push(`/settings/policies?${params.toString()}`);
  };

  const handlePageChange = (newPage: number) => {
    const params = new URLSearchParams(searchParams?.toString() ?? "");
    params.set("page", String(newPage));
    router.push(`/settings/policies?${params.toString()}`);
  };

  const openDraftDialogForPolicy = (policy: PolicyItem) => {
    setDraftTargetPolicyId(policy.id);
    setIsCreateOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Metric Cards Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {/* Metric 1: Total Policies */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Policy Catalogue
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-purple-50 text-purple-700">
              <Shield className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
            {policies.length}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            Authoritative rule sets &amp; rubrics
          </p>
        </div>

        {/* Metric 2: Active Versions */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Active Versions
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
            {activeVersions.length}
          </p>
          <p className="mt-0.5 text-xs text-emerald-600">
            Approved &amp; currently effective
          </p>
        </div>

        {/* Metric 3: Launch Decisions */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">
              Launch Decisions
            </span>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Scale className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-bold tracking-tight text-foreground">
            {openDecisionsCount}{" "}
            <span className="text-xs font-normal text-muted-foreground">
              / {decisions.length} open
            </span>
          </p>
          <p className="mt-0.5 text-xs text-amber-700">
            Feature Book D01–D12 register
          </p>
        </div>
      </div>

      {/* Main Container */}
      <div className="rounded-2xl border border-border/80 bg-card shadow-xs">
        {/* Navigation Tabs and Action Bar */}
        <div className="flex flex-col gap-3 border-b border-border/80 p-4 sm:px-6 xl:flex-row xl:items-center xl:justify-between">
          {/* Tabs */}
          <nav className="flex flex-wrap items-center gap-1 self-start rounded-xl bg-gray-100/80 p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => handleTabChange("catalogue")}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 whitespace-nowrap transition-colors ${
                activeTab === "catalogue"
                  ? "bg-card font-semibold text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Shield className="h-3.5 w-3.5" />
              <span>Catalogue</span>
              <span className="py-0.2 rounded-full bg-purple-50 px-1.5 text-[10px] font-semibold text-purple-700">
                {policies.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange("versions")}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 whitespace-nowrap transition-colors ${
                activeTab === "versions"
                  ? "bg-card font-semibold text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              <span>All Versions</span>
              <span className="py-0.2 rounded-full bg-gray-200 px-1.5 text-[10px] text-foreground">
                {versionsResult.total}
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleTabChange("decisions")}
              className={`flex items-center gap-2 rounded-lg px-3.5 py-1.5 whitespace-nowrap transition-colors ${
                activeTab === "decisions"
                  ? "bg-card font-semibold text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Scale className="h-3.5 w-3.5" />
              <span>Launch Decisions (D01–D12)</span>
              {openDecisionsCount > 0 && (
                <span className="py-0.2 rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">
                  {openDecisionsCount}
                </span>
              )}
            </button>
          </nav>

          {/* Action Button: Create Draft */}
          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              href="/policies"
              target="_blank"
              className="hidden items-center gap-1.5 text-xs font-medium whitespace-nowrap text-muted-foreground hover:text-purple-700 sm:inline-flex"
            >
              <span>Public Policies Surface</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" />
            </Link>

            {isGovernance && missingPolicyTypes && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={registering}
                onClick={handleRegisterCatalogue}
              >
                {registering
                  ? "Registering…"
                  : "Register required policy types"}
              </Button>
            )}
            {registrationError && (
              <p role="alert" className="text-xs text-destructive">
                {registrationError}
              </p>
            )}
            {isGovernance ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setDraftTargetPolicyId(undefined);
                  setIsCreateOpen(true);
                }}
                className="flex items-center gap-1.5 bg-primary text-xs font-semibold text-white shadow-xs hover:bg-primary/90"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Draft New Version</span>
              </Button>
            ) : (
              <Button
                type="button"
                size="sm"
                disabled
                title="Governance authority is required to draft policy versions."
                className="cursor-not-allowed text-xs opacity-60"
              >
                <PlusCircle className="mr-1 h-4 w-4" />
                <span>Draft Version</span>
              </Button>
            )}
          </div>
        </div>

        {/* Tab 1: Policy Catalogue */}
        {activeTab === "catalogue" && (
          <div className="p-6">
            {policies.length === 0 ? (
              <EmptyState
                icon={Shield}
                title="No Policies Registered"
                description="There are currently no policy categories configured in public.policies."
              />
            ) : (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {policies.map((policy) => (
                  <PolicyCard
                    key={policy.id}
                    policy={policy}
                    activeVersion={activeVersionMap.get(policy.id)}
                    versionsCount={versionsCountMap.get(policy.id) ?? 0}
                    isGovernance={isGovernance}
                    onDraftClick={openDraftDialogForPolicy}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: All Versions (Table / Filter List) */}
        {activeTab === "versions" && (
          <div className="space-y-4 p-6">
            {/* Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/60 p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                  <Filter className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Status:</span>
                </span>
                <button
                  type="button"
                  onClick={() => handleStatusFilterChange(undefined)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    !selectedStatus || selectedStatus === "all"
                      ? "bg-purple-700 text-white shadow-xs"
                      : "border border-border bg-card text-muted-foreground hover:bg-gray-100"
                  }`}
                >
                  All
                </button>
                {POLICY_VERSION_STATUSES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleStatusFilterChange(st)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition-colors ${
                      selectedStatus === st
                        ? "bg-purple-700 text-white shadow-xs"
                        : "border border-border bg-card text-muted-foreground hover:bg-gray-100"
                    }`}
                  >
                    {st.replace(/_/g, " ")}
                  </button>
                ))}
              </div>

              {/* Policy selector filter */}
              {policies.length > 0 && (
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="filter-policy"
                    className="text-xs font-semibold text-muted-foreground"
                  >
                    Policy:
                  </label>
                  <select
                    id="filter-policy"
                    value={selectedPolicyId ?? "all"}
                    onChange={(e) =>
                      handlePolicyFilterChange(
                        e.target.value === "all" ? undefined : e.target.value,
                      )
                    }
                    className="rounded-lg border border-border bg-card px-2.5 py-1 text-xs text-foreground shadow-xs focus:outline-hidden"
                  >
                    <option value="all">All Policies</option>
                    {policies.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Versions Table */}
            {versionsResult.items.length === 0 ? (
              <EmptyState
                icon={Layers}
                title="No Versions Match Filters"
                description="No policy versions found matching your selected status and policy filters."
              />
            ) : (
              <div className="overflow-x-auto rounded-xl border border-border/80">
                <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
                  <thead className="bg-muted/80 font-semibold text-foreground">
                    <tr>
                      <th className="px-4 py-3">Version</th>
                      <th className="px-4 py-3">Policy</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Effective Date</th>
                      <th className="px-4 py-3">Drafter</th>
                      <th className="px-4 py-3">Approver</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-card">
                    {versionsResult.items.map((ver) => (
                      <tr
                        key={ver.id}
                        className="transition-colors hover:bg-purple-50/30"
                      >
                        <td className="px-4 py-3 font-mono font-semibold text-purple-900">
                          v{ver.version_number}
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-foreground">
                            {ver.policy_title ?? "Unknown Policy"}
                          </div>
                          <div className="font-mono text-[11px] text-muted-foreground">
                            {ver.policy_key}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <PolicyStatusBadge status={ver.status} />
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {ver.effective_from ? (
                            <span>
                              {new Date(
                                ver.effective_from,
                              ).toLocaleDateString()}
                            </span>
                          ) : (
                            <span className="text-muted-foreground italic">
                              Not effective
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {ver.drafter_name || (
                            <span className="font-mono text-[11px] text-muted-foreground">
                              {ver.drafted_by.slice(0, 8)}…
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {ver.approver_name || (
                            <span className="text-muted-foreground italic">
                              None
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <Link
                            href={`/settings/policies/${ver.policy_id}?version=${ver.id}`}
                            className="inline-flex items-center gap-1 font-semibold text-purple-600 hover:text-purple-800"
                          >
                            <span>Inspect</span>
                            <ChevronRight className="h-3 w-3" />
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination Controls */}
            {versionsResult.totalPages > 1 && (
              <div className="flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
                <span>
                  Showing page {versionsResult.page} of{" "}
                  {versionsResult.totalPages} ({versionsResult.total} total
                  versions)
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={versionsResult.page <= 1}
                    onClick={() => handlePageChange(versionsResult.page - 1)}
                    className="flex items-center gap-1 text-xs"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    <span>Previous</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={versionsResult.page >= versionsResult.totalPages}
                    onClick={() => handlePageChange(versionsResult.page + 1)}
                    className="flex items-center gap-1 text-xs"
                  >
                    <span>Next</span>
                    <ChevronRight className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Launch Decisions Register (D01–D12) */}
        {activeTab === "decisions" && (
          <div className="space-y-4 p-6">
            <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs text-amber-800">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                <div>
                  <p className="font-semibold text-amber-900">
                    Feature Book Launch Decisions (D01–D12) Register
                  </p>
                  <p className="mt-1 leading-relaxed text-amber-800">
                    Open launch decisions represent policy items that must be
                    ratified through an approved policy version before dependent
                    live actions are enabled. Per repository governance rules,
                    decisions cannot be resolved manually or with hardcoded
                    defaults.
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-border/80">
              <table className="min-w-full divide-y divide-gray-200 text-left text-xs">
                <thead className="bg-muted/80 font-semibold text-foreground">
                  <tr>
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Title &amp; Scope</th>
                    <th className="px-4 py-3">Required Control / Blocker</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Resolved By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-card">
                  {decisions.map((decision) => (
                    <tr
                      key={decision.code}
                      className="transition-colors hover:bg-muted/50"
                    >
                      <td className="px-4 py-3 font-mono font-bold text-foreground">
                        {decision.code}
                      </td>
                      <td className="max-w-xs px-4 py-3">
                        <div className="font-semibold text-foreground">
                          {decision.title}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                          {decision.description}
                        </p>
                      </td>
                      <td className="max-w-xs px-4 py-3 font-medium text-amber-800">
                        <div className="flex items-start gap-1.5">
                          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                          <span>{decision.required_control}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <PolicyDecisionBadge status={decision.status} />
                      </td>
                      <td className="px-4 py-3 text-[11px] text-muted-foreground">
                        {decision.resolved_by_version_id ? (
                          <span className="font-mono text-purple-700">
                            Version{" "}
                            {decision.resolved_by_version_id.slice(0, 8)}…
                          </span>
                        ) : (
                          <span className="text-muted-foreground italic">
                            Open
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Create Draft Modal */}
      {isCreateOpen && (
        <CreatePolicyDraftDialog
          isOpen
          onClose={() => setIsCreateOpen(false)}
          policies={policies}
          defaultPolicyId={draftTargetPolicyId}
        />
      )}
    </div>
  );
}
