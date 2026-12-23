"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Shield,
  Layers,
  ArrowLeft,
  PlusCircle,
  FileEdit,
  Send,
  ShieldCheck,
  Ban,
  Lock,
  MessageSquare,
  AlertTriangle,
  Clock,
  User,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type {
  PolicyItem,
  PolicyVersionItem,
  PolicyVersionDetail,
  PolicyDecisionItem,
} from "../types/policies";
import { AUTHORIZED_DECISION_RESOLUTIONS } from "../types/policies";
import { addPolicyVersionComment } from "../actions/add-policy-version-comment";
import { PolicyStatusBadge } from "./policy-status-badge";
import { JsonPayloadViewer } from "./json-payload-viewer";
import { PolicyVersionDiff } from "./policy-version-diff";
import { CreatePolicyDraftDialog } from "./create-policy-draft-dialog";
import { EditPolicyDraftDialog } from "./edit-policy-draft-dialog";
import { SubmitForReviewDialog } from "./submit-for-review-dialog";
import { ApprovePolicyVersionDialog } from "./approve-policy-version-dialog";
import { WithdrawPolicyVersionDialog } from "./withdraw-policy-version-dialog";

interface PolicyDetailViewProps {
  policy: PolicyItem;
  allPolicies: PolicyItem[];
  versions: PolicyVersionItem[];
  selectedVersion: PolicyVersionDetail | null;
  decisions: PolicyDecisionItem[];
  isGovernance: boolean;
  currentUserId: string;
}

export function PolicyDetailView({
  policy,
  allPolicies,
  versions,
  selectedVersion,
  decisions,
  isGovernance,
  currentUserId,
}: PolicyDetailViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  // Dialog States
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isSubmitOpen, setIsSubmitOpen] = useState(false);
  const [isApproveOpen, setIsApproveOpen] = useState(false);
  const [isWithdrawOpen, setIsWithdrawOpen] = useState(false);

  // Comment State
  const [commentBody, setCommentBody] = useState("");
  const [commentError, setCommentError] = useState<string | null>(null);

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedVersion) return;
    setCommentError(null);

    if (!commentBody.trim()) {
      setCommentError("Comment body cannot be empty.");
      return;
    }

    startTransition(async () => {
      const result = await addPolicyVersionComment({
        versionId: selectedVersion.id,
        body: commentBody.trim(),
      });

      if (!result.success) {
        setCommentError(result.error ?? "Failed to record comment.");
      } else {
        setCommentBody("");
        router.refresh();
      }
    });
  };

  const associatedDecisions = AUTHORIZED_DECISION_RESOLUTIONS[policy.key] ?? [];

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb & Policy Title Card */}
      <div className="rounded-2xl border border-border/80 bg-card p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Link
                href="/settings/policies"
                className="flex items-center gap-1 hover:text-purple-700"
              >
                <ArrowLeft className="h-3 w-3" />
                <span>Policies</span>
              </Link>
              <span>/</span>
              <span className="font-mono font-medium text-purple-700">
                {policy.key}
              </span>
            </div>

            <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">
              {policy.title}
            </h1>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-muted-foreground">
              {policy.description ||
                "Policy rules, rubric weights, and lifecycle boundaries."}
            </p>
          </div>

          {/* Action button */}
          <div className="flex items-center gap-3">
            {isGovernance ? (
              <Button
                type="button"
                size="sm"
                onClick={() => setIsCreateOpen(true)}
                className="flex items-center gap-1.5 bg-primary text-xs font-semibold text-white shadow-xs hover:bg-primary/90"
              >
                <PlusCircle className="h-4 w-4" />
                <span>Draft New Version</span>
              </Button>
            ) : null}
          </div>
        </div>

        {/* Associated Decision Notice */}
        {associatedDecisions.length > 0 && (
          <div className="mt-4 flex items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">
              Authoritative Resolutions:
            </span>
            <span className="font-mono text-purple-700">
              {associatedDecisions.join(", ")}
            </span>
            <span className="text-muted-foreground">
              (This policy is authorized to resolve these Feature Book launch
              decisions)
            </span>
          </div>
        )}
      </div>

      {/* Version Selector Pill Bar */}
      <div className="rounded-2xl border border-border/80 bg-card p-4 shadow-xs">
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-purple-700" />
            <h2 className="text-sm font-bold text-foreground">
              Version History
            </h2>
            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-muted-foreground">
              {versions.length} {versions.length === 1 ? "version" : "versions"}
            </span>
          </div>
        </div>

        {versions.length === 0 ? (
          <p className="mt-3 text-xs text-muted-foreground italic">
            No versions have been drafted for this policy yet.
          </p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-2">
            {versions.map((v) => {
              const isSelected = selectedVersion?.id === v.id;
              return (
                <Link
                  key={v.id}
                  href={`/settings/policies/${policy.id}?version=${v.id}`}
                  className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs transition-all ${
                    isSelected
                      ? "border-2 border-purple-600 bg-purple-50/70 font-bold text-purple-950 shadow-xs"
                      : "border border-border bg-muted/50 text-foreground hover:bg-gray-100"
                  }`}
                >
                  <span className="font-mono">v{v.version_number}</span>
                  <PolicyStatusBadge status={v.status} />
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Version Detail Card */}
      {selectedVersion ? (
        <div className="space-y-6">
          <div className="space-y-6 rounded-2xl border border-border/80 bg-card p-6 shadow-xs">
            {/* Version Header & Lifecycle Badges */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-purple-100 bg-purple-50 text-purple-700">
                  <Shield className="h-5 w-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-mono text-lg font-bold text-foreground">
                      Version {selectedVersion.version_number}
                    </h2>
                    <PolicyStatusBadge status={selectedVersion.status} />
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    ID: <span className="font-mono">{selectedVersion.id}</span>
                  </p>
                </div>
              </div>

              {/* Action Buttons for this Version */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Edit Button */}
                {selectedVersion.canEdit && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsEditOpen(true)}
                    className="flex items-center gap-1.5 text-xs text-purple-700 hover:bg-purple-50"
                  >
                    <FileEdit className="h-3.5 w-3.5" />
                    <span>Edit Draft</span>
                  </Button>
                )}

                {/* Submit for Review Button */}
                {selectedVersion.canSubmit && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsSubmitOpen(true)}
                    className="flex items-center gap-1.5 bg-amber-600 text-xs font-semibold text-white hover:bg-amber-700"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Submit for Review</span>
                  </Button>
                )}

                {/* Approve Button */}
                {selectedVersion.canApprove && (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setIsApproveOpen(true)}
                    className="flex items-center gap-1.5 bg-emerald-600 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Approve Version</span>
                  </Button>
                )}

                {/* Withdraw Button */}
                {selectedVersion.canWithdraw && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsWithdrawOpen(true)}
                    className="flex items-center gap-1.5 border-rose-200 text-xs text-rose-700 hover:bg-rose-50"
                  >
                    <Ban className="h-3.5 w-3.5 text-rose-600" />
                    <span>Withdraw</span>
                  </Button>
                )}
              </div>
            </div>

            {/* Separation of Duties Callout if Current User is the Drafter */}
            {selectedVersion.isDrafter &&
              (selectedVersion.status === "draft" ||
                selectedVersion.status === "in_review") && (
                <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-4 text-xs text-purple-900">
                  <div className="flex items-start gap-2.5">
                    <User className="mt-0.5 h-4 w-4 shrink-0 text-purple-700" />
                    <div>
                      <p className="font-semibold">
                        Separation of Duties Policy
                      </p>
                      <p className="mt-0.5 leading-relaxed text-purple-800">
                        You drafted this policy version. Per governance rules,
                        you can edit and submit it, but cannot execute the final
                        approval. An independent member of the Governance
                        Council must review and approve it.
                      </p>
                    </div>
                  </div>
                </div>
              )}

            {/* Immutable Version Notices */}
            {selectedVersion.status === "approved" && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-900">
                <div className="flex items-start gap-2.5">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <div>
                    <p className="font-semibold">Approved &amp; Immutable</p>
                    <p className="mt-0.5 leading-relaxed text-emerald-800">
                      This version is approved and actively governing cohort
                      operations. Historical awards and verifications remain
                      bound to this version. Rule adjustments require drafting a
                      new version.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {selectedVersion.status === "superseded" && (
              <div className="rounded-xl border border-border bg-muted/80 p-4 text-xs text-foreground">
                <div className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div>
                    <p className="font-semibold">Superseded Version</p>
                    <p className="mt-0.5 leading-relaxed text-muted-foreground">
                      This version was previously approved but has been
                      superseded by a newer version. It remains preserved for
                      immutable audit and historical reference.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {selectedVersion.status === "withdrawn" && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-xs text-rose-900">
                <div className="flex items-start gap-2.5">
                  <Ban className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <div>
                    <p className="font-semibold">Withdrawn Draft</p>
                    <p className="mt-0.5 leading-relaxed text-rose-800">
                      This version was withdrawn before approval. It cannot be
                      modified or approved.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Metadata Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-border bg-muted/60 p-3.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Drafter
                </span>
                <p className="mt-1 text-xs font-semibold text-foreground">
                  {selectedVersion.drafter_name || (
                    <span className="font-mono text-muted-foreground">
                      {selectedVersion.drafted_by.slice(0, 8)}…
                    </span>
                  )}
                </p>
                <span className="text-[10px] text-muted-foreground">
                  {new Date(selectedVersion.created_at).toLocaleDateString()}
                </span>
              </div>

              <div className="rounded-xl border border-border bg-muted/60 p-3.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Approver
                </span>
                <p className="mt-1 text-xs font-semibold text-foreground">
                  {selectedVersion.approver_name || (
                    <span className="text-muted-foreground italic">None</span>
                  )}
                </p>
                {selectedVersion.approved_at && (
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(selectedVersion.approved_at).toLocaleDateString()}
                  </span>
                )}
              </div>

              <div className="rounded-xl border border-border bg-muted/60 p-3.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Effective From
                </span>
                <p className="mt-1 text-xs font-semibold text-foreground">
                  {selectedVersion.effective_from ? (
                    new Date(
                      selectedVersion.effective_from,
                    ).toLocaleDateString()
                  ) : (
                    <span className="text-muted-foreground italic">
                      Pending approval
                    </span>
                  )}
                </p>
                {selectedVersion.effective_from && (
                  <span className="text-[10px] text-muted-foreground">
                    {new Date(
                      selectedVersion.effective_from,
                    ).toLocaleTimeString()}
                  </span>
                )}
              </div>

              <div className="rounded-xl border border-border bg-muted/60 p-3.5">
                <span className="text-[11px] font-medium text-muted-foreground">
                  Effective To
                </span>
                <p className="mt-1 text-xs font-semibold text-foreground">
                  {selectedVersion.effective_to ? (
                    new Date(selectedVersion.effective_to).toLocaleDateString()
                  ) : (
                    <span className="font-medium text-emerald-700">
                      Active (Indefinite)
                    </span>
                  )}
                </p>
              </div>
            </div>

            {/* Public Summary */}
            <div>
              <h3 className="text-xs font-bold tracking-wide text-foreground uppercase">
                Public Summary
              </h3>
              <p className="mt-1.5 rounded-xl border border-border bg-muted/70 p-3.5 text-xs leading-relaxed text-foreground">
                {selectedVersion.public_summary || (
                  <span className="text-muted-foreground italic">
                    No public summary provided for this version.
                  </span>
                )}
              </p>
            </div>

            {/* Unresolved Keys Callout */}
            {selectedVersion.unresolved_keys &&
              selectedVersion.unresolved_keys.length > 0 && (
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-amber-900 uppercase">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                    <span>Disputed / Unresolved Config Paths</span>
                  </h3>
                  <div className="mt-1.5 rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 text-xs text-amber-900">
                    <p className="leading-relaxed">
                      The following paths are explicitly marked as disputed in
                      this version:
                    </p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {selectedVersion.unresolved_keys.map((k) => (
                        <span
                          key={k}
                          className="rounded-md bg-amber-100 px-2 py-0.5 font-mono text-xs font-semibold text-amber-900"
                        >
                          {k}
                        </span>
                      ))}
                    </div>
                    <p className="mt-2 text-[11px] text-amber-800">
                      Operations attempting to read these paths via{" "}
                      <code>private.policy_value()</code> will fail closed with
                      a blocking error.
                    </p>
                  </div>
                </div>
              )}

            {/* Resolved Decisions Callout */}
            {selectedVersion.resolvedDecisions &&
              selectedVersion.resolvedDecisions.length > 0 && (
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-bold tracking-wide text-emerald-900 uppercase">
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Resolved Launch Decisions</span>
                  </h3>
                  <div className="mt-1.5 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs text-emerald-900">
                    {selectedVersion.resolvedDecisions.map((d) => (
                      <div
                        key={d.code}
                        className="flex items-start justify-between gap-3 border-b border-emerald-100/60 pb-2 last:border-0 last:pb-0"
                      >
                        <div>
                          <span className="font-mono font-bold">{d.code}:</span>{" "}
                          <span className="font-semibold">{d.title}</span>
                          <p className="mt-0.5 text-[11px] text-emerald-800">
                            {d.description}
                          </p>
                        </div>
                        <span className="shrink-0 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Resolved
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            {/* Policy Version Comparison / Diff Viewer */}
            <PolicyVersionDiff
              key={selectedVersion.id}
              targetVersion={selectedVersion}
              allVersions={versions}
            />

            {/* Machine-Readable Configuration Viewer */}
            <div>
              <h3 className="mb-2 text-xs font-bold tracking-wide text-foreground uppercase">
                Machine-Readable Policy Configuration
              </h3>
              <JsonPayloadViewer
                payload={selectedVersion.config}
                title="Policy Configuration"
              />
            </div>
          </div>

          {/* Comments & Audit Trail */}
          <div className="space-y-4 rounded-2xl border border-border/80 bg-card p-6 shadow-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-purple-700" />
                <h3 className="text-sm font-bold text-foreground">
                  Review &amp; Discussion Comments
                </h3>
                <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-muted-foreground">
                  {selectedVersion.comments.length}
                </span>
              </div>
            </div>

            {/* Comments List */}
            {selectedVersion.comments.length === 0 ? (
              <p className="py-2 text-xs text-muted-foreground italic">
                No comments or review notes recorded for this version yet.
              </p>
            ) : (
              <div className="space-y-3">
                {selectedVersion.comments.map((comment) => (
                  <div
                    key={comment.id}
                    className="rounded-xl border border-border bg-muted/50 p-3.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">
                        {comment.author_name || (
                          <span className="font-mono text-muted-foreground">
                            {comment.author_id.slice(0, 8)}…
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-muted-foreground">
                        {new Date(comment.created_at).toLocaleString()}
                      </span>
                    </div>
                    <p className="mt-1.5 leading-relaxed whitespace-pre-wrap text-foreground">
                      {comment.body}
                    </p>
                  </div>
                ))}
              </div>
            )}

            {/* Add Comment Form (for governance members) */}
            {isGovernance && (
              <form
                onSubmit={handleAddComment}
                className="space-y-3 border-t border-border pt-3"
              >
                <label
                  htmlFor="new-comment-body"
                  className="block text-xs font-semibold text-foreground"
                >
                  Add Review Note / Governance Comment
                </label>
                <textarea
                  id="new-comment-body"
                  rows={3}
                  maxLength={5000}
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  disabled={isPending}
                  placeholder="Record review feedback, council discussion notes, or justification..."
                  className="block w-full rounded-xl border border-border bg-card p-3 text-xs text-foreground shadow-xs focus:border-purple-600 focus:ring-1 focus:ring-purple-600 focus:outline-hidden"
                />
                {commentError && (
                  <p className="text-xs text-destructive">{commentError}</p>
                )}

                <div className="flex justify-end">
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isPending || !commentBody.trim()}
                    className="bg-primary text-xs font-semibold text-white hover:bg-primary/90"
                  >
                    {isPending ? (
                      <>
                        <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                        <span>Posting...</span>
                      </>
                    ) : (
                      <span>Post Comment</span>
                    )}
                  </Button>
                </div>
              </form>
            )}
          </div>

          {/* Dialogs */}
          <EditPolicyDraftDialog
            isOpen={isEditOpen}
            onClose={() => setIsEditOpen(false)}
            version={selectedVersion}
          />

          <SubmitForReviewDialog
            isOpen={isSubmitOpen}
            onClose={() => setIsSubmitOpen(false)}
            version={selectedVersion}
          />

          <ApprovePolicyVersionDialog
            isOpen={isApproveOpen}
            onClose={() => setIsApproveOpen(false)}
            version={selectedVersion}
            decisions={decisions}
            currentUserId={currentUserId}
          />

          <WithdrawPolicyVersionDialog
            isOpen={isWithdrawOpen}
            onClose={() => setIsWithdrawOpen(false)}
            version={selectedVersion}
          />
        </div>
      ) : (
        <div className="rounded-2xl border border-border/80 bg-card p-12 text-center shadow-xs">
          <p className="text-sm font-semibold text-foreground">
            No version selected
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Select a version above to inspect its parameters, configuration, and
            review history.
          </p>
        </div>
      )}

      {/* Create Draft Modal */}
      <CreatePolicyDraftDialog
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        policies={allPolicies}
        defaultPolicyId={policy.id}
      />
    </div>
  );
}
