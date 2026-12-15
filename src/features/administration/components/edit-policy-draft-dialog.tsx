"use client";

import React, { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { FileEdit, X, AlertCircle, Loader2, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { updatePolicyDraft } from "../actions/update-policy-draft";
import type { PolicyVersionDetail } from "../types/policies";

interface EditPolicyDraftDialogProps {
  isOpen: boolean;
  onClose: () => void;
  version: PolicyVersionDetail;
}

export function EditPolicyDraftDialog({
  isOpen,
  onClose,
  version,
}: EditPolicyDraftDialogProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  const isEditable =
    version.status === "draft" || version.status === "in_review";

  const [configText, setConfigText] = useState(
    JSON.stringify(version.config ?? {}, null, 2),
  );
  const [unresolvedKeysText, setUnresolvedKeysText] = useState(
    (version.unresolved_keys ?? []).join(", "),
  );
  const [publicSummary, setPublicSummary] = useState(
    version.public_summary ?? "",
  );

  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isEditable) return;

    setFieldErrors({});
    setGeneralError(null);

    let parsedConfig: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(configText);
      if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
      ) {
        setFieldErrors({
          config: ["Configuration must be a valid JSON object."],
        });
        return;
      }
      parsedConfig = parsed;
    } catch {
      setFieldErrors({
        config: ["Invalid JSON syntax in configuration."],
      });
      return;
    }

    const unresolvedKeys = unresolvedKeysText
      .split(/[\n,]/)
      .map((k) => k.trim())
      .filter((k) => k.length > 0);

    startTransition(async () => {
      const result = await updatePolicyDraft({
        versionId: version.id,
        config: parsedConfig,
        unresolvedKeys,
        publicSummary: publicSummary.trim() || null,
      });

      if (!result.success) {
        if (result.fieldErrors) {
          setFieldErrors(result.fieldErrors);
        }
        setGeneralError(
          result.error ?? "Failed to update policy draft. Please try again.",
        );
      } else {
        onClose();
        router.refresh();
      }
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-policy-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity"
        onClick={() => !isPending && onClose()}
      />

      <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl sm:p-8">
        <div className="flex items-center justify-between border-b border-border pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-purple-100 bg-purple-50 text-purple-700">
              <FileEdit className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="edit-policy-title"
                className="text-lg font-bold text-foreground"
              >
                Edit Draft — v{version.version_number}
              </h2>
              <p className="text-xs text-muted-foreground">
                {version.policy_title} ({version.policy_key})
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

        {!isEditable ? (
          <div className="mt-6 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs text-amber-800">
            <Lock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
            <div>
              <p className="font-semibold">Version is Immutable</p>
              <p className="mt-1 leading-relaxed">
                Policy version {version.version_number} is currently{" "}
                <strong>{version.status}</strong>. Approved, superseded, and
                withdrawn versions cannot be modified to preserve audit and
                decision integrity. To change policy rules, please draft a new
                version.
              </p>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {generalError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-destructive/20 bg-destructive/5 p-4 text-xs text-destructive"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="flex-1 font-medium">{generalError}</div>
              </div>
            )}

            <div>
              <label
                htmlFor="edit-config-editor"
                className="block text-xs font-semibold text-foreground"
              >
                Configuration (JSON) <span className="text-destructive">*</span>
              </label>
              <textarea
                id="edit-config-editor"
                rows={8}
                value={configText}
                onChange={(e) => setConfigText(e.target.value)}
                disabled={isPending}
                className="mt-1.5 block w-full rounded-xl border border-border bg-background p-3 font-mono text-xs text-foreground shadow-xs focus:border-primary focus:ring-1 focus:ring-primary focus:outline-hidden"
                required
              />
              {fieldErrors.config && (
                <p className="mt-1 text-xs text-destructive">
                  {fieldErrors.config.join(", ")}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="edit-unresolved-keys"
                className="block text-xs font-semibold text-foreground"
              >
                Disputed / Unresolved Config Paths
              </label>
              <input
                id="edit-unresolved-keys"
                type="text"
                value={unresolvedKeysText}
                onChange={(e) => setUnresolvedKeysText(e.target.value)}
                disabled={isPending}
                placeholder="e.g. tiers.B1.xp"
                className="mt-1.5 block w-full rounded-xl border border-border bg-background px-3.5 py-2 text-xs text-foreground shadow-xs focus:border-primary focus:ring-1 focus:ring-primary focus:outline-hidden"
              />
              {fieldErrors.unresolvedKeys && (
                <p className="mt-1 text-xs text-destructive">
                  {fieldErrors.unresolvedKeys.join(", ")}
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label
                  htmlFor="edit-public-summary"
                  className="block text-xs font-semibold text-foreground"
                >
                  Public Summary
                </label>
                <span className="text-[11px] text-muted-foreground">
                  {publicSummary.length} / 2000
                </span>
              </div>
              <textarea
                id="edit-public-summary"
                rows={3}
                maxLength={2000}
                value={publicSummary}
                onChange={(e) => setPublicSummary(e.target.value)}
                disabled={isPending}
                className="mt-1.5 block w-full rounded-xl border border-border bg-background p-3 text-xs text-foreground shadow-xs focus:border-primary focus:ring-1 focus:ring-primary focus:outline-hidden"
              />
              {fieldErrors.publicSummary && (
                <p className="mt-1 text-xs text-destructive">
                  {fieldErrors.publicSummary.join(", ")}
                </p>
              )}
            </div>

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
                    <span>Saving...</span>
                  </>
                ) : (
                  <span>Save Changes</span>
                )}
              </Button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
