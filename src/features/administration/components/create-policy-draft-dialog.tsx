"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  FilePlus,
  X,
  AlertCircle,
  Loader2,
  Code,
  Info,
  Download,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { createPolicyDraft } from "../actions/create-policy-draft";
import { POLICY_DRAFT_TEMPLATES } from "../utils/policy-draft-templates";
import type { PolicyItem } from "../types/policies";

interface CreatePolicyDraftDialogProps {
  isOpen: boolean;
  onClose: () => void;
  policies: PolicyItem[];
  defaultPolicyId?: string;
}

const POLICY_FIELD_NOTES: Record<
  string,
  Array<{ path: string; type: string; description: string }>
> = {
  contribution_awards: [
    {
      path: "tiers.B1.xp / B2 / B3 / B4",
      type: "number",
      description: "XP awarded per tier",
    },
    {
      path: "tiers.B1.vc / B2 / B3 / B4",
      type: "number",
      description: "VC credits awarded per tier",
    },
    {
      path: "first_merge_bonus.vc",
      type: "number",
      description: "Bonus VC for first merged PR",
    },
    {
      path: "first_merge_bonus.coauthors_eligible",
      type: "boolean",
      description: "Whether co-authors get the bonus",
    },
  ],
  consent: [
    {
      path: "consent.mode / withdrawal",
      type: "text",
      description: "How portfolio consent and withdrawal work",
    },
    {
      path: "retention.private_evidence_months_after_programme",
      type: "number",
      description: "Months to keep private evidence",
    },
    {
      path: "retention.export_expiry_days",
      type: "number",
      description: "Days before data export links expire",
    },
    {
      path: "confidential_access",
      type: "text",
      description: "Who may view confidential records",
    },
  ],
  graduate_terms: [
    {
      path: "benefit_eligibility_months",
      type: "number",
      description: "Months graduates remain eligible",
    },
    {
      path: "redemption_window_days",
      type: "number",
      description: "Days to redeem approved benefits",
    },
    {
      path: "early_exit",
      type: "object",
      description: "Rules when leaving the cohort early",
    },
    {
      path: "directory_opt_in",
      type: "boolean",
      description: "Whether alumni directory is opt-in",
    },
  ],
  inventory_planning: [
    {
      path: "planning_stock.redeemable_after_qc",
      type: "boolean",
      description: "Require quality check before stock is redeemable",
    },
  ],
  reservation_terms: [
    {
      path: "collection_window_days",
      type: "number",
      description: "Days a student has to collect a reserved reward",
    },
  ],
  github_access: [
    {
      path: "connect_mode",
      type: "text",
      description: "GitHub OAuth / App connection mode",
    },
    {
      path: "token_handling",
      type: "text",
      description: "How GitHub tokens are stored and refreshed",
    },
  ],
  repository_eligibility: [
    {
      path: "eligibility_judged_at",
      type: "text",
      description: "Timestamp used to judge repo eligibility (e.g. merge_time)",
    },
  ],
  quality_rubric: [
    {
      path: "criteria",
      type: "array/object",
      description: "Scoring criteria for contribution reviews",
    },
    {
      path: "pass_threshold",
      type: "number",
      description: "Minimum score required to pass",
    },
  ],
  issue_claims: [
    {
      path: "claim_days",
      type: "number",
      description: "Days before an inactive issue claim expires",
    },
  ],
};

export function CreatePolicyDraftDialog({
  isOpen,
  onClose,
  policies,
  defaultPolicyId,
}: CreatePolicyDraftDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const [policyId, setPolicyId] = useState(
    defaultPolicyId || (policies.length > 0 ? policies[0].id : ""),
  );
  const [configText, setConfigText] = useState("{\n  \n}");
  const [unresolvedKeysText, setUnresolvedKeysText] = useState("");
  const [publicSummary, setPublicSummary] = useState("");

  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  if (!isOpen) return null;

  const selectedPolicy = policies.find((p) => p.id === policyId);
  const selectedFieldNotes = selectedPolicy
    ? (POLICY_FIELD_NOTES[selectedPolicy.key] ?? [])
    : [];

  const handleDownloadTemplate = () => {
    if (!selectedPolicy) return;
    const template = Object.hasOwn(POLICY_DRAFT_TEMPLATES, selectedPolicy.key)
      ? POLICY_DRAFT_TEMPLATES[selectedPolicy.key]
      : undefined;
    const content = JSON.stringify(template?.config ?? {}, null, 2);
    const blob = new Blob([content], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${selectedPolicy.key}_policy_template.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleInsertTemplate = () => {
    if (!selectedPolicy) return;

    const template = Object.hasOwn(POLICY_DRAFT_TEMPLATES, selectedPolicy.key)
      ? POLICY_DRAFT_TEMPLATES[selectedPolicy.key]
      : undefined;
    setConfigText(JSON.stringify(template?.config ?? {}, null, 2));
    setUnresolvedKeysText(template?.unresolvedKeys.join(", ") ?? "");
    setPublicSummary("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFieldErrors({});
    setGeneralError(null);

    // Parse configuration JSON
    let parsedConfig: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(configText);
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        setFieldErrors({
          config: [
            "Configuration must be a valid JSON object (key-value pairs).",
          ],
        });
        return;
      }
      parsedConfig = parsed;
    } catch {
      setFieldErrors({
        config: [
          "Check your JSON formatting — keys and text values need double quotes, with no trailing comma.",
        ],
      });
      return;
    }

    // Parse unresolved keys
    const unresolvedKeys = unresolvedKeysText
      .split(/[\n,]/)
      .map((k) => k.trim())
      .filter((k) => k.length > 0);

    startTransition(async () => {
      const result = await createPolicyDraft({
        policyId,
        config: parsedConfig,
        unresolvedKeys,
        publicSummary: publicSummary.trim() || null,
      });

      if (!result.success) {
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        setGeneralError(
          result.error ??
            "Failed to create policy draft. Please verify the parameters.",
        );
      } else {
        onClose();
        router.refresh();
        if (result.versionId) {
          router.push(
            `/settings/policies/${policyId}?version=${result.versionId}`,
          );
        }
      }
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-policy-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={() => !isPending && onClose()}
      />

      {/* Modal Container */}
      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-xl">
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-border px-6 py-4 sm:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-purple-100 bg-purple-50 text-purple-700">
              <FilePlus className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="create-policy-title"
                className="text-lg font-bold text-foreground"
              >
                Draft New Policy Version
              </h2>
              <p className="text-xs text-muted-foreground">
                Author a versioned draft with machine-readable configuration.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="rounded-lg p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Form */}
        <form
          id="create-policy-draft-form"
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto px-6 py-5 sm:px-8"
        >
          {/* General Error Alert */}
          {generalError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-xs text-destructive"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="flex-1 font-medium">{generalError}</div>
            </div>
          )}
          {/* Policy Selector */}
          <div>
            <label
              htmlFor="policy-select"
              className="block text-xs font-semibold text-foreground"
            >
              Target Policy <span className="text-destructive">*</span>
            </label>
            <select
              id="policy-select"
              value={policyId}
              onChange={(e) => setPolicyId(e.target.value)}
              disabled={isPending}
              className="mt-1.5 block w-full rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs text-foreground shadow-xs focus:border-primary focus:ring-1 focus:ring-primary focus:outline-hidden"
            >
              {policies.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title} ({p.key})
                </option>
              ))}
            </select>
            {fieldErrors.policyId && (
              <p className="mt-1 text-xs text-destructive">
                {fieldErrors.policyId.join(", ")}
              </p>
            )}
          </div>

          {/* Configuration JSON */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="config-editor"
                className="block text-xs font-semibold text-foreground"
              >
                Configuration (JSON) <span className="text-destructive">*</span>
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                >
                  <Download className="h-3 w-3" />
                  <span>Download JSON</span>
                </button>
                <button
                  type="button"
                  onClick={handleInsertTemplate}
                  className="flex items-center gap-1 text-[11px] font-medium text-purple-700 hover:text-purple-800"
                >
                  <Code className="h-3 w-3" />
                  <span>Load Sample Template</span>
                </button>
              </div>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Define rule thresholds, rubric weights, or terms as a valid JSON
              object.
            </p>
            <textarea
              id="config-editor"
              rows={7}
              value={configText}
              onChange={(e) => setConfigText(e.target.value)}
              disabled={isPending}
              className="mt-1.5 block w-full rounded-xl border border-border bg-background p-3 font-mono text-xs text-foreground shadow-xs focus:border-primary focus:ring-1 focus:ring-primary focus:outline-hidden"
              placeholder='{\n  "key": "value"\n}'
              required
            />
            {fieldErrors.config && (
              <p className="mt-1 text-xs text-destructive">
                {fieldErrors.config.join(", ")}
              </p>
            )}

            {selectedFieldNotes.length > 0 && (
              <div className="mt-2 rounded-xl border border-border bg-muted/40 p-3">
                <p className="mb-1.5 text-[11px] font-semibold text-foreground">
                  Fields for {selectedPolicy?.title}
                </p>
                <div className="space-y-1 text-[11px]">
                  {selectedFieldNotes.map((f) => (
                    <div key={f.path} className="flex flex-wrap gap-x-2">
                      <code className="font-mono font-semibold text-foreground">
                        {f.path}
                      </code>
                      <span className="text-muted-foreground">({f.type})</span>
                      <span className="text-muted-foreground">
                        — {f.description}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Unresolved Keys */}
          <div>
            <label
              htmlFor="unresolved-keys"
              className="block text-xs font-semibold text-foreground"
            >
              Disputed / Unresolved Config Paths (Optional)
            </label>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Comma or newline-separated dotted paths that remain disputed (e.g.{" "}
              <code className="font-mono text-purple-700">tiers.B1.xp</code>).
              Operations requiring them will block rather than using hidden
              defaults.
            </p>
            <input
              id="unresolved-keys"
              type="text"
              value={unresolvedKeysText}
              onChange={(e) => setUnresolvedKeysText(e.target.value)}
              disabled={isPending}
              placeholder="e.g. tiers.B1.xp, bonus.first_merge"
              className="mt-1.5 block w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-foreground shadow-xs focus:border-primary focus:ring-1 focus:ring-primary focus:outline-hidden"
            />
            {fieldErrors.unresolvedKeys && (
              <p className="mt-1 text-xs text-destructive">
                {fieldErrors.unresolvedKeys.join(", ")}
              </p>
            )}
          </div>

          {/* Public Summary */}
          <div>
            <div className="flex items-center justify-between">
              <label
                htmlFor="public-summary"
                className="block text-xs font-semibold text-foreground"
              >
                Public Summary
              </label>
              <span className="text-[11px] text-muted-foreground">
                {publicSummary.length} / 2000
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Human-readable summary of this version visible on public and
              student surfaces once approved.
            </p>
            <textarea
              id="public-summary"
              rows={3}
              maxLength={2000}
              value={publicSummary}
              onChange={(e) => setPublicSummary(e.target.value)}
              disabled={isPending}
              placeholder="Explain the changes, thresholds, and scope of this policy version..."
              className="mt-1.5 block w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground shadow-xs focus:border-primary focus:ring-1 focus:ring-primary focus:outline-hidden"
            />
            {fieldErrors.publicSummary && (
              <p className="mt-1 text-xs text-destructive">
                {fieldErrors.publicSummary.join(", ")}
              </p>
            )}
          </div>

          {/* Governance Notice */}
          <div className="flex items-start gap-2 rounded-xl border border-purple-100 bg-purple-50/60 p-3 text-[11px] text-purple-900">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-purple-700" />
            <p>
              New versions are created in <strong>draft</strong> status with the
              actor set as drafter. Under separation of duties, you will not be
              permitted to self-approve this draft.
            </p>
          </div>
        </form>

        {/* Pinned Modal Actions */}
        <div className="flex shrink-0 items-center justify-end gap-3 border-t border-border bg-card px-6 py-4 sm:px-8">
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
            form="create-policy-draft-form"
            size="sm"
            disabled={isPending}
            className="bg-primary font-semibold hover:bg-primary/90"
          >
            {isPending ? (
              <>
                <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                <span>Drafting...</span>
              </>
            ) : (
              <span>Create Draft Version</span>
            )}
          </Button>
        </div>
      </div>
    </div>
  );
}
