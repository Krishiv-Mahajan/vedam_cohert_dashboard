"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  AlertCircle,
  Loader2,
  X,
  Shield,
  DollarSign,
  Package,
  FileText,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { submitApprovalRequest } from "../actions/submit-approval-request";
import type { ApprovalKind } from "../types/approvals";

interface SubmitApprovalDialogProps {
  cohortId?: string;
}

const KIND_ROUTING_INFO: Record<
  ApprovalKind,
  { role: string; desk: string; description: string }
> = {
  budget: {
    role: "finance_lead",
    desk: "W11 Procurement & Budget Desk",
    description:
      "Proposed budget allocations requiring finance signoff before expenditure authorization.",
  },
  quote: {
    role: "finance_lead",
    desk: "W11 Procurement & Budget Desk",
    description:
      "Supplier quotes and pricing estimates evaluated for cost reasonableness.",
  },
  commitment: {
    role: "finance_lead",
    desk: "W11 Procurement & Budget Desk",
    description:
      "Over-budget purchase commitments or vendor contracts requiring explicit financial approval.",
  },
  stock_exception: {
    role: "rewards_custodian",
    desk: "W09 Inventory & Stock Desk",
    description:
      "Physical merchandise inventory variances, write-offs, or damaged goods reconciliations.",
  },
  policy_exception: {
    role: "governance",
    desk: "A04 Governance Approvals Desk",
    description:
      "Formal dispensation from published cohort rules, academic criteria, or policy terms.",
  },
  emergency_exception: {
    role: "governance",
    desk: "A04 Governance Approvals Desk",
    description:
      "Urgent operational exceptions requiring immediate ratification and audit capture.",
  },
};

export function SubmitApprovalDialog({ cohortId }: SubmitApprovalDialogProps) {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Form State
  const [kind, setKind] = useState<ApprovalKind>("budget");
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [targetCohortId, setTargetCohortId] = useState(cohortId || "");
  const [subjectTable, setSubjectTable] = useState("");
  const [subjectId, setSubjectId] = useState("");

  // Kind-Specific Payload Fields
  const [financialAmount, setFinancialAmount] = useState<string>("");
  const [financialCurrency, setFinancialCurrency] = useState<string>("INR");
  const [financialCategory, setFinancialCategory] = useState<string>("events");
  const [vendorName, setVendorName] = useState<string>("");

  const [variantSku, setVariantSku] = useState<string>("");
  const [stockQuantity, setStockQuantity] = useState<string>("");
  const [stockAdjustmentType, setStockAdjustmentType] = useState<string>(
    "write_off_quarantined",
  );

  const routing = KIND_ROUTING_INFO[kind];

  const resetForm = () => {
    setTitle("");
    setSummary("");
    setTargetCohortId(cohortId || "");
    setSubjectTable("");
    setSubjectId("");
    setFinancialAmount("");
    setFinancialCurrency("INR");
    setFinancialCategory("events");
    setVendorName("");
    setVariantSku("");
    setStockQuantity("");
    setStockAdjustmentType("write_off_quarantined");
    setError(null);
    setFieldErrors({});
  };

  const handleOpen = () => {
    resetForm();
    setIsOpen(true);
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setIsOpen(false);
    resetForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setFieldErrors({});

    // Build structured payload per kind
    const payload: Record<string, unknown> = {};

    if (["budget", "quote", "commitment"].includes(kind)) {
      const parsedAmount = parseFloat(financialAmount);
      if (isNaN(parsedAmount) || parsedAmount <= 0) {
        setFieldErrors((prev) => ({
          ...prev,
          amount: "Please specify a positive monetary amount.",
        }));
        setIsSubmitting(false);
        return;
      }
      payload.amount = parsedAmount;
      payload.currency = financialCurrency.toUpperCase().trim();
      payload.category = financialCategory.trim();
      if (vendorName.trim()) {
        payload.vendor = vendorName.trim();
      }
    } else if (kind === "stock_exception") {
      const parsedQty = parseInt(stockQuantity, 10);
      if (isNaN(parsedQty) || parsedQty <= 0) {
        setFieldErrors((prev) => ({
          ...prev,
          quantity: "Please specify a positive item quantity.",
        }));
        setIsSubmitting(false);
        return;
      }
      if (!variantSku.trim()) {
        setFieldErrors((prev) => ({
          ...prev,
          variantSku: "Variant SKU is mandatory for stock exceptions.",
        }));
        setIsSubmitting(false);
        return;
      }
      payload.variant_sku = variantSku.trim().toUpperCase();
      payload.quantity = parsedQty;
      payload.type = stockAdjustmentType;
    }

    try {
      const res = await submitApprovalRequest({
        kind,
        title: title.trim(),
        summary: summary.trim() || undefined,
        cohortId: targetCohortId.trim() || undefined,
        payload,
        subjectTable: subjectTable.trim() || undefined,
        subjectId: subjectId.trim() || undefined,
      });

      if (!res.success) {
        if (res.fieldErrors) {
          setFieldErrors(res.fieldErrors);
        }
        setError(res.error || "Failed to submit approval request.");
        setIsSubmitting(false);
        return;
      }

      setIsOpen(false);
      resetForm();
      router.refresh();
      if (res.data?.id) {
        router.push(`/approvals/${res.data.id}`);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "An unexpected error occurred.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Button onClick={handleOpen} size="sm" className="gap-1.5 shadow-sm">
        <Plus className="h-4 w-4" />
        New Approval Request
      </Button>

      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="relative max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-card p-6 shadow-xl">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-foreground">
                  Submit Operational Approval Request
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Feature F38 • Governed multi-desk approval workflow
                </p>
              </div>
              <button
                type="button"
                onClick={handleClose}
                disabled={isSubmitting}
                className="rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {error && (
              <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-destructive/20 bg-destructive/10 p-3 text-xs text-destructive">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <div className="flex-1">
                  <p className="font-semibold">Submission Blocked</p>
                  <p className="mt-0.5">{error}</p>
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {/* Kind Selector */}
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Approval Request Kind{" "}
                  <span className="text-destructive">*</span>
                </label>
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value as ApprovalKind)}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                >
                  <option value="budget">Budget Allocation (W11)</option>
                  <option value="quote">Supplier Quote Review (W11)</option>
                  <option value="commitment">
                    Over-Budget Commitment (W11)
                  </option>
                  <option value="stock_exception">
                    Stock & Inventory Exception (W09)
                  </option>
                  <option value="policy_exception">
                    Policy Exception (A04)
                  </option>
                  <option value="emergency_exception">
                    Emergency Exception (A04)
                  </option>
                </select>
              </div>

              {/* Dynamic Routing Notice */}
              <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs">
                <div className="flex items-center gap-1.5 font-medium text-primary">
                  <Shield className="h-3.5 w-3.5" />
                  <span>Authority Routing: {routing.desk}</span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Requires signoff by an active{" "}
                  <span className="font-mono font-semibold text-foreground">
                    {routing.role}
                  </span>
                  . {routing.description}
                </p>
              </div>

              {/* Title */}
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Request Title <span className="text-destructive">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Q1 Hardware Workshop Parts Procurement"
                  maxLength={200}
                  required
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
                {fieldErrors.title && (
                  <p className="mt-1 text-[11px] text-destructive">
                    {fieldErrors.title}
                  </p>
                )}
              </div>

              {/* Summary */}
              <div>
                <label className="mb-1 block text-xs font-medium text-foreground">
                  Justification & Summary
                </label>
                <textarea
                  rows={2}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Provide operational context and necessity for this approval..."
                  maxLength={1000}
                  className="w-full rounded-md border border-input bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                />
                <span className="text-[10px] text-muted-foreground">
                  {summary.length}/1,000 characters
                </span>
              </div>

              {/* Kind-Specific Details */}
              {["budget", "quote", "commitment"].includes(kind) && (
                <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <DollarSign className="h-4 w-4 text-emerald-600" />
                    <span>Financial Parameters</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-foreground">
                        Proposed Amount{" "}
                        <span className="text-destructive">*</span>
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={financialAmount}
                        onChange={(e) => setFinancialAmount(e.target.value)}
                        placeholder="0.00"
                        required
                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                      />
                      {fieldErrors.amount && (
                        <p className="mt-0.5 text-[10px] text-destructive">
                          {fieldErrors.amount}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-foreground">
                        Currency
                      </label>
                      <input
                        type="text"
                        value={financialCurrency}
                        onChange={(e) => setFinancialCurrency(e.target.value)}
                        placeholder="INR"
                        maxLength={10}
                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-foreground">
                        Budget Category
                      </label>
                      <input
                        type="text"
                        value={financialCategory}
                        onChange={(e) => setFinancialCategory(e.target.value)}
                        placeholder="events, hardware, etc."
                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-foreground">
                        Vendor / Beneficiary
                      </label>
                      <input
                        type="text"
                        value={vendorName}
                        onChange={(e) => setVendorName(e.target.value)}
                        placeholder="Optional supplier name"
                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {kind === "stock_exception" && (
                <div className="space-y-3 rounded-lg border border-border bg-muted/20 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                    <Package className="h-4 w-4 text-amber-600" />
                    <span>Inventory Exception Parameters</span>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-foreground">
                        Variant SKU <span className="text-destructive">*</span>
                      </label>
                      <input
                        type="text"
                        value={variantSku}
                        onChange={(e) => setVariantSku(e.target.value)}
                        placeholder="e.g. TSHIRT-L"
                        required
                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                      />
                      {fieldErrors.variantSku && (
                        <p className="mt-0.5 text-[10px] text-destructive">
                          {fieldErrors.variantSku}
                        </p>
                      )}
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-foreground">
                        Quantity <span className="text-destructive">*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        value={stockQuantity}
                        onChange={(e) => setStockQuantity(e.target.value)}
                        placeholder="e.g. 5"
                        required
                        className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                      />
                      {fieldErrors.quantity && (
                        <p className="mt-0.5 text-[10px] text-destructive">
                          {fieldErrors.quantity}
                        </p>
                      )}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-foreground">
                      Adjustment Type
                    </label>
                    <select
                      value={stockAdjustmentType}
                      onChange={(e) => setStockAdjustmentType(e.target.value)}
                      className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                    >
                      <option value="write_off_quarantined">
                        Write Off Quarantined
                      </option>
                      <option value="damaged_write_off">
                        Damaged Goods Write-off
                      </option>
                      <option value="count_discrepancy">
                        Stock Count Discrepancy
                      </option>
                      <option value="sample_distribution">
                        Staff/Sample Distribution
                      </option>
                    </select>
                  </div>
                </div>
              )}

              {/* Optional Subject Reference */}
              <div className="space-y-2 rounded-lg border border-border bg-muted/10 p-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  <span>Subject Association (Optional)</span>
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Attach this request directly to an underlying entity (e.g.
                  budget_lines). If specifying one, both table and UUID are
                  required.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <input
                      type="text"
                      value={subjectTable}
                      onChange={(e) => setSubjectTable(e.target.value)}
                      placeholder="Table (e.g. budget_lines)"
                      className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                    />
                  </div>
                  <div>
                    <input
                      type="text"
                      value={subjectId}
                      onChange={(e) => setSubjectId(e.target.value)}
                      placeholder="Subject UUID"
                      className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:ring-2 focus:ring-primary/20 focus:outline-none"
                    />
                  </div>
                </div>
                {fieldErrors.subjectId && (
                  <p className="text-[10px] text-destructive">
                    {fieldErrors.subjectId}
                  </p>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-2 border-t border-border pt-4">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleClose}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                      Submitting Request...
                    </>
                  ) : (
                    "Submit for Approval"
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
