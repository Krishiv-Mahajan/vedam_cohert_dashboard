"use client";

import React, { useEffect, useState, useTransition } from "react";
import {
  ShieldPlus,
  AlertCircle,
  AlertTriangle,
  Loader2,
  X,
  Search,
  Check,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestRoleGrant } from "../actions/request-role-grant";
import { searchGrantMembers } from "../queries/search-grant-members";
import {
  searchGrantScopeTargets,
  type ScopeTargetOption,
} from "../queries/search-grant-scope-targets";
import {
  APP_ROLES,
  GRANT_SCOPE_TYPES,
  type AppRole,
  type GrantScopeType,
  type MemberSearchResult,
} from "../types/roles";

interface RequestRoleGrantDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  currentUserId?: string;
  isGovernance: boolean;
  isPlatformAdmin: boolean;
}

export function RequestRoleGrantDialog({
  isOpen,
  onClose,
  onSuccess,
  currentUserId,
}: RequestRoleGrantDialogProps) {
  const [isPending, startTransition] = useTransition();

  // Form fields
  const [userId, setUserId] = useState<string>("");
  const [selectedMember, setSelectedMember] =
    useState<MemberSearchResult | null>(null);
  const [memberSearchQuery, setMemberSearchQuery] = useState<string>("");
  const [searchResults, setSearchResults] = useState<MemberSearchResult[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  const [role, setRole] = useState<AppRole>("mentor");
  const [isSenior, setIsSenior] = useState<boolean>(false);
  const [scopeType, setScopeType] = useState<GrantScopeType>("cohort");
  const [scopeId, setScopeId] = useState<string>("");
  const [scopeTargets, setScopeTargets] = useState<ScopeTargetOption[]>([]);
  const [loadedScopeKey, setLoadedScopeKey] = useState<string>("");
  const [validUntil, setValidUntil] = useState<string>("");
  const [reason, setReason] = useState<string>("");

  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isLoadingTargets =
    isOpen && scopeType !== "global" && loadedScopeKey !== scopeType;

  useEffect(() => {
    if (!isOpen || scopeType === "global") {
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const options = await searchGrantScopeTargets(scopeType);
        if (!cancelled) {
          setScopeTargets(options);
          setLoadedScopeKey(scopeType);
        }
      } catch {
        if (!cancelled) {
          setScopeTargets([]);
          setLoadedScopeKey(scopeType);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOpen, scopeType]);

  if (!isOpen) return null;

  const handleSearchMembers = async (query: string) => {
    setMemberSearchQuery(query);
    if (query.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const results = await searchGrantMembers(query, 5);
      setSearchResults(results);
    } catch {
      setSearchResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSelectMember = (member: MemberSearchResult) => {
    setSelectedMember(member);
    setUserId(member.id);
    setMemberSearchQuery("");
    setSearchResults([]);
  };

  const handleClearSelectedMember = () => {
    setSelectedMember(null);
    setUserId("");
  };

  const handleRoleChange = (newRole: AppRole) => {
    setRole(newRole);
    if (newRole !== "scorer") {
      setIsSenior(false);
    }
  };

  const handleScopeTypeChange = (newScopeType: GrantScopeType) => {
    setScopeType(newScopeType);
    setScopeId("");
    if (newScopeType === "global") {
      setScopeTargets([]);
      setLoadedScopeKey("");
    }
  };

  const isSelfRequest = Boolean(
    currentUserId &&
    ((selectedMember && selectedMember.id === currentUserId) ||
      (userId && userId.trim() === currentUserId)),
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const trimmedUserId = userId.trim();
    if (!trimmedUserId) {
      setErrorMessage("Please select or specify a grantee member ID.");
      return;
    }

    if (scopeType !== "global" && !scopeId.trim()) {
      setErrorMessage(
        `Scope type '${scopeType}' requires a valid target scope UUID.`,
      );
      return;
    }

    const trimmedReason = reason.trim();
    if (!trimmedReason) {
      setErrorMessage(
        "Please enter a justification reason for this role grant.",
      );
      return;
    }

    let parsedValidUntil: string | undefined = undefined;
    if (validUntil) {
      const dateObj = new Date(validUntil);
      if (isNaN(dateObj.getTime()) || dateObj.getTime() <= Date.now()) {
        setErrorMessage("Expiration date must be in the future.");
        return;
      }
      parsedValidUntil = dateObj.toISOString();
    }

    startTransition(async () => {
      const result = await requestRoleGrant({
        userId: trimmedUserId,
        role,
        scopeType,
        scopeId: scopeType === "global" ? null : scopeId.trim(),
        reason: trimmedReason,
        validUntil: parsedValidUntil ?? null,
        isSenior: role === "scorer" ? isSenior : false,
      });

      if (!result.success) {
        setErrorMessage(
          result.error ?? "Failed to request role grant. Please verify inputs.",
        );
      } else {
        onSuccess();
        onClose();
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-2 text-purple-900">
            <ShieldPlus className="h-5 w-5" />
            <div>
              <h3 className="text-base font-semibold text-foreground">
                Request Scoped Role Grant
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Create a pending role grant requiring independent governance
                review.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="rounded-lg p-1 text-muted-foreground hover:bg-gray-100 hover:text-muted-foreground disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Two-Person Rule Information Banner */}
        <div className="mt-4 rounded-lg border border-purple-100 bg-purple-50/70 p-3 text-xs text-purple-900">
          <span className="font-semibold">Two-Person Authorization:</span> Role
          assignments remain in{" "}
          <span className="font-mono">pending_approval</span> status until
          decided by an independent governance officer. The requester cannot
          approve their own request (Feature Book F31).
        </div>

        {/* Self-Request Separation of Duties Notice */}
        {isSelfRequest && (
          <div className="mt-3 flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <span className="font-semibold">Notice:</span> You are requesting
              this role assignment for yourself. Under separation of duties, you
              will be recused from deciding it. Another governance member must
              review and decide.
            </div>
          </div>
        )}

        {/* Error Banner */}
        {errorMessage && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <p>{errorMessage}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-xs">
          {/* Grantee Member Selection */}
          <div>
            <label className="block font-medium text-foreground">
              Grantee Member <span className="text-red-500">*</span>
            </label>
            {selectedMember ? (
              <div className="mt-1.5 flex items-center justify-between rounded-lg border border-purple-200 bg-purple-50/50 p-2.5">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-purple-200 text-purple-800">
                    <User className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="font-semibold text-foreground">
                      {selectedMember.full_name}
                    </div>
                    <div className="font-mono text-[10px] text-muted-foreground">
                      ID: {selectedMember.id}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClearSelectedMember}
                  className="rounded p-1 text-muted-foreground hover:bg-card hover:text-foreground"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <div className="mt-1.5 space-y-2">
                <div className="relative">
                  <Search className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <input
                    type="text"
                    value={memberSearchQuery}
                    onChange={(e) => handleSearchMembers(e.target.value)}
                    placeholder="Search member by full name..."
                    className="w-full rounded-lg border border-border py-1.5 pr-2.5 pl-8 text-xs text-foreground placeholder-gray-400 focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
                  />
                  {isSearching && (
                    <Loader2 className="absolute top-2.5 right-2.5 h-3.5 w-3.5 animate-spin text-muted-foreground" />
                  )}
                </div>

                {searchResults.length > 0 && (
                  <div className="rounded-lg border border-border bg-card shadow-xs">
                    {searchResults.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => handleSelectMember(m)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-muted"
                      >
                        <span className="font-medium text-foreground">
                          {m.full_name || m.display_name || "Unnamed member"}
                        </span>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {m.id.slice(0, 8)}...
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {memberSearchQuery.trim().length >= 2 &&
                  !isSearching &&
                  searchResults.length === 0 && (
                    <div className="text-[11px] text-muted-foreground">
                      No matching members found. You can enter a member UUID
                      below.
                    </div>
                  )}

                <div className="text-[11px] text-muted-foreground">
                  Or enter grantee UUID directly:
                </div>
                <input
                  type="text"
                  value={userId}
                  onChange={(e) => setUserId(e.target.value)}
                  placeholder="e.g. 00000000-0000-0000-0000-000000000000"
                  className="w-full rounded-lg border border-border px-2.5 py-1.5 font-mono text-xs text-foreground placeholder-gray-400 focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
                />
              </div>
            )}
          </div>

          {/* Role and Senior Flag */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="request-role"
                className="block font-medium text-foreground"
              >
                Staff Role <span className="text-red-500">*</span>
              </label>
              <select
                id="request-role"
                value={role}
                onChange={(e) => handleRoleChange(e.target.value as AppRole)}
                className="mt-1 w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
              >
                {APP_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col justify-end">
              {role === "scorer" ? (
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-amber-200 bg-amber-50/50 p-2 text-amber-900">
                  <input
                    type="checkbox"
                    checked={isSenior}
                    onChange={(e) => setIsSenior(e.target.checked)}
                    className="h-4 w-4 rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                  />
                  <div>
                    <span className="font-semibold">Senior Scorer Flag</span>
                    <span className="block text-[10px] text-amber-700">
                      Required for tier B4 senior verification.
                    </span>
                  </div>
                </label>
              ) : (
                <div className="rounded-lg border border-border bg-muted p-2 text-[11px] text-muted-foreground">
                  Senior flag applies exclusively to the &apos;scorer&apos;
                  role.
                </div>
              )}
            </div>
          </div>

          {/* Scope Type and Scope Target ID */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="request-scope-type"
                className="block font-medium text-foreground"
              >
                Scope Type <span className="text-red-500">*</span>
              </label>
              <select
                id="request-scope-type"
                value={scopeType}
                onChange={(e) =>
                  handleScopeTypeChange(e.target.value as GrantScopeType)
                }
                className="mt-1 w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground capitalize focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
              >
                {GRANT_SCOPE_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="request-scope-id"
                className="block font-medium text-foreground"
              >
                Scope Target{" "}
                {scopeType !== "global" && (
                  <span className="text-red-500">*</span>
                )}
              </label>
              {scopeType === "global" ? (
                <input
                  id="request-scope-id"
                  type="text"
                  value=""
                  disabled
                  placeholder="Global scope has no target ID"
                  className="mt-1 w-full rounded-lg border border-border px-2.5 py-1.5 font-mono text-xs text-muted-foreground disabled:bg-gray-100"
                />
              ) : scopeTargets.length > 0 ? (
                <select
                  id="request-scope-id"
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  disabled={isLoadingTargets}
                  className="mt-1 w-full rounded-lg border border-border bg-card px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
                >
                  <option value="">
                    {isLoadingTargets
                      ? "Loading targets..."
                      : `Select ${scopeType}...`}
                  </option>
                  {scopeTargets.map((target) => (
                    <option key={target.id} value={target.id}>
                      {target.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="request-scope-id"
                  type="text"
                  value={scopeId}
                  onChange={(e) => setScopeId(e.target.value)}
                  placeholder={
                    isLoadingTargets
                      ? "Loading targets..."
                      : "Enter target UUID"
                  }
                  className="mt-1 w-full rounded-lg border border-border px-2.5 py-1.5 font-mono text-xs text-foreground placeholder-gray-400 focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
                />
              )}
            </div>
          </div>

          {/* Expiration Date */}
          <div>
            <label
              htmlFor="request-valid-until"
              className="block font-medium text-foreground"
            >
              Expiration Date &amp; Time (Optional)
            </label>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Leave blank for indefinite validity. Time-bounded grants
              automatically expire.
            </p>
            <input
              id="request-valid-until"
              type="datetime-local"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border px-2.5 py-1.5 text-xs text-foreground focus:border-purple-600 focus:ring-1 focus:ring-purple-600 sm:w-64"
            />
          </div>

          {/* Reason / Justification */}
          <div>
            <label
              htmlFor="request-reason"
              className="block font-medium text-foreground"
            >
              Justification &amp; Purpose{" "}
              <span className="text-red-500">*</span>
            </label>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Document why this role assignment is needed. Immutably recorded in
              the audit log.
            </p>
            <textarea
              id="request-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              disabled={isPending}
              maxLength={1000}
              rows={3}
              placeholder="e.g. Appointed as Web3 track lead for Cohort Alpha following curriculum sign-off."
              className="mt-1 w-full rounded-lg border border-border p-2.5 text-xs text-foreground placeholder-gray-400 focus:border-purple-600 focus:ring-1 focus:ring-purple-600"
            />
            <div className="mt-0.5 text-right text-[10px] text-muted-foreground">
              {reason.length}/1,000 characters
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 border-t border-border pt-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              disabled={isPending}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={isPending || !reason.trim() || !userId.trim()}
              className="bg-purple-900 text-white hover:bg-purple-800 disabled:opacity-50"
            >
              {isPending ? (
                <>
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  Submitting Request...
                </>
              ) : (
                <>
                  <Check className="mr-1.5 h-3.5 w-3.5" />
                  Submit Grant Request
                </>
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
