"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FilePlus, X, AlertCircle, Loader2, Code, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createPolicyDraft } from "../actions/create-policy-draft";
import type { PolicyItem } from "../types/policies";

interface CreatePolicyDraftDialogProps {
  isOpen: boolean;
  onClose: () => void;
  policies: PolicyItem[];
  defaultPolicyId?: string;
}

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

  const handleInsertTemplate = () => {
    const selectedPolicy = policies.find((p) => p.id === policyId);
    if (!selectedPolicy) return;

    if (selectedPolicy.key === "contribution_awards") {
      setConfigText(
        JSON.stringify(
          {
            tiers: {
              B1: { xp: 100 },
              B2: { xp: 250 },
              B3: { xp: 500 },
              B4: { xp: 1000 },
            },
            bonus: {
              first_merge_bonus_xp: 50,
            },
          },
          null,
          2,
        ),
      );
      setUnresolvedKeysText("tiers.B1.xp");
      setPublicSummary(
        "Contribution award XP tiers (B1-B4) and first-merge bonus rates for verified open-source PRs.",
      );
    } else if (selectedPolicy.key === "consent") {
      setConfigText(
        JSON.stringify(
          {
            data_retention_days: 365,
            allow_portfolio_showcase: true,
            evidence_withdrawal_notice_days: 14,
          },
          null,
          2,
        ),
      );
      setUnresolvedKeysText("");
      setPublicSummary(
        "Student data retention rules, consent withdrawal guidelines, and portfolio showcase terms.",
      );
    } else if (selectedPolicy.key === "issue_claims") {
      setConfigText(
        JSON.stringify(
          {
            claim_days: 7,
          },
          null,
          2,
        ),
      );
      setUnresolvedKeysText("claim_days");
      setPublicSummary(
        "Duration in days (positive integer) that an open-source issue claim remains active before expiring.",
      );
    } else {
      setConfigText(
        JSON.stringify(
          {
            rules: {},
          },
          null,
          2,
        ),
      );
    }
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
          "Invalid JSON syntax in configuration. Please check your JSON formatting.",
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
      <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-8">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-4">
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

        {/* General Error Alert */}
        {generalError && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-xs text-destructive"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <div className="flex-1 font-medium">{generalError}</div>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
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
            <div className="flex items-center justify-between">
              <label
                htmlFor="config-editor"
                className="block text-xs font-semibold text-foreground"
              >
                Machine-Readable Configuration (JSON){" "}
                <span className="text-destructive">*</span>
              </label>
              <button
                type="button"
                onClick={handleInsertTemplate}
                className="flex items-center gap-1 text-[11px] font-medium text-purple-700 hover:text-purple-800"
              >
                <Code className="h-3 w-3" />
                <span>Load Sample Template</span>
              </button>
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Define rule thresholds, rubric weights, or terms as a valid JSON
              object.
            </p>
            <textarea
              id="config-editor"
              rows={8}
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

          {/* Modal Actions */}
          <div className="mt-6 flex items-center justify-end gap-3 border-t border-border pt-4">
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
        </form>
      </div>
    </div>
  );
}
