"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ShieldCheck,
  FileCheck,
  ChevronDown,
  ChevronUp,
  Search,
  Calendar,
  Lock,
  ArrowRight,
  HelpCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type {
  PublicPolicyItem,
  PublicFaqItem,
} from "@/features/public-content/types/content-publishing";

interface PublicPoliciesWorkspaceProps {
  policies: PublicPolicyItem[];
}

const CANONICAL_FAQS: PublicFaqItem[] = [
  {
    category: "admissions",
    question: "Who is eligible to apply for the Vedam 180-Day Software Cohort?",
    answer:
      "Applications are open to first and second-year undergraduate engineering students. Candidates must complete initial GitHub profile linking and foundational diagnostics. Cohort placement occurs across Days 1–28.",
  },
  {
    category: "contributions",
    question:
      "How are open-source pull requests verified for rewards and credits?",
    answer:
      "PRs merged into eligible open-source repositories are evaluated using our 5-criteria quality rubric (Technical Complexity, Code Quality, Impact, PR Hygiene, Community Collaboration). Tier B3/B4 claims require two independent reviews, and mentors recuse themselves from claims submitted by their own mentees.",
  },
  {
    category: "curriculum",
    question:
      "What is the difference between Contribution XP and Vedam Credits (VC)?",
    answer:
      "Per core PRD invariant IA04, XP is persistent, immutable, and non-spendable; it reflects academic contribution volume. VC is an internal catalogue redemption reference used to claim hardware and learning perks. Spending VC never reduces your XP.",
  },
  {
    category: "hardware",
    question: "How do hardware stipends and reward fulfillment work?",
    answer:
      "When redeeming a physical reward or voucher, VC is placed on an active hold alongside variant inventory stock. The permanent debit only occurs upon confirmed physical handover or voucher receipt. Cancellations immediately release both holds.",
  },
  {
    category: "appeals",
    question: "Can I appeal a rejected contribution claim or score?",
    answer:
      "Yes. If you believe an evaluation missed key context or technical evidence, you may submit a formal appeal. Appeals are evaluated by an independent review panel with mandatory recusal of the original scorer.",
  },
];

type CategoryFilter =
  | "all"
  | "contributions"
  | "admissions"
  | "curriculum"
  | "hardware"
  | "appeals";

export function PublicPoliciesWorkspace({
  policies,
}: PublicPoliciesWorkspaceProps) {
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedFaqIndex, setExpandedFaqIndex] = useState<number | null>(null);

  const toggleFaq = (idx: number) => {
    setExpandedFaqIndex(expandedFaqIndex === idx ? null : idx);
  };

  const filteredFaqs = CANONICAL_FAQS.filter((faq) => {
    if (activeCategory !== "all" && faq.category !== activeCategory)
      return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        faq.question.toLowerCase().includes(q) ||
        faq.answer.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const filteredPolicies = policies.filter((p) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return (
        p.title.toLowerCase().includes(q) ||
        p.key.toLowerCase().includes(q) ||
        (p.publicSummary && p.publicSummary.toLowerCase().includes(q)) ||
        (p.description && p.description.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="flex flex-col">
      {/* Banner */}
      <section className="relative overflow-hidden border-b border-border bg-gradient-to-b from-[#8A18FF]/[0.08] via-card to-background py-12 sm:py-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-10 bg-grid-pattern [mask-image:linear-gradient(to_bottom,white_40%,transparent)] opacity-40"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -z-10 h-64 w-[600px] -translate-x-1/2 opacity-70 blur-3xl hero-glow"
        />
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="text-xs font-semibold tracking-wider text-primary uppercase">
              P05 Governance &amp; Provenance
            </span>
            <h1 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Cohort Policies &amp; Governance
            </h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              Official, version-controlled governance policies and operational
              rules approved by programme leadership. Every policy reflects
              traceable effective dates, quality rubrics, and student privacy
              boundaries.
            </p>

            {/* Search Input */}
            <div className="relative mt-6 max-w-md">
              <Search className="absolute top-3 left-3.5 size-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search policies, rubrics, or FAQs..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-border bg-card/80 py-2.5 pr-4 pl-10 text-xs text-foreground shadow-2xs placeholder:text-muted-foreground focus:border-primary focus:outline-hidden"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Sections */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl space-y-16 px-4 sm:px-6 lg:px-8">
          {/* Approved Policies Catalog */}
          <div className="space-y-6">
            <div className="flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
                  Ratified Policy Versions
                </h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Active policy versions with published provenance, independent
                  reviewer approvals, and version numbers.
                </p>
              </div>
              <span className="text-xs font-semibold text-muted-foreground">
                Showing {filteredPolicies.length} Ratified{" "}
                {filteredPolicies.length === 1 ? "Policy" : "Policies"}
              </span>
            </div>

            {filteredPolicies.length === 0 ? (
              searchQuery.trim() ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-8 text-center">
                  <p className="text-sm font-medium text-foreground">
                    No ratified policies match &ldquo;{searchQuery.trim()}
                    &rdquo;
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Try a different keyword or clear the search filter to view
                    all ratified policies.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSearchQuery("")}
                    className="mt-4"
                  >
                    Clear search
                  </Button>
                </div>
              ) : (
                <div className="grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
                  {/* Fallback Static Cards if database policy versions are being initialized */}
                  <div className="group rounded-xl border border-[#0B6B7E]/25 bg-gradient-to-br from-[#0B6B7E]/[0.08] via-card to-[#1F7A44]/[0.06] p-6 shadow-xs">
                    <div className="mb-4 inline-flex size-10 items-center justify-center rounded-lg border border-[#0B6B7E]/20 bg-[#0B6B7E]/10 text-[#0B6B7E]">
                      <ShieldCheck className="size-5" aria-hidden="true" />
                    </div>
                    <h3 className="font-heading text-lg font-semibold text-foreground">
                      Contribution Quality Rubric (v1.0)
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      Eligible merged pull requests are evaluated across 5
                      weighted criteria: Technical Complexity (30%), Code
                      Quality &amp; Testing (25%), Repository Impact (20%),
                      Documentation &amp; PR Hygiene (15%), and Community
                      Collaboration (10%). Requires ≥75 points for award
                      approval.
                    </p>
                  </div>

                  <div className="group rounded-xl border border-[#F97D03]/25 bg-gradient-to-br from-[#F97D03]/[0.08] via-card to-[#D97706]/[0.06] p-6 shadow-xs">
                    <div className="mb-4 inline-flex size-10 items-center justify-center rounded-lg border border-[#F97D03]/20 bg-[#F97D03]/10 text-[#F97D03]">
                      <FileCheck className="size-5" aria-hidden="true" />
                    </div>
                    <h3 className="font-heading text-lg font-semibold text-foreground">
                      Separation of Duties &amp; Appeals (v1.0)
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      Mentors cannot approve their own students&apos;
                      contribution claims. Reviews require two independent
                      checks for tiers B3 and B4. Appeals are judged by an
                      independent appeals panel with original decision-maker
                      recusal.
                    </p>
                  </div>
                </div>
              )
            ) : (
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {filteredPolicies.map((policy) => (
                  <div
                    key={policy.id}
                    className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-xs transition-all hover:border-primary/40 hover:shadow-card"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-bold text-primary">
                          {policy.key}
                        </span>
                        <span className="rounded-full bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                          v{policy.versionNumber}.0 · Active
                        </span>
                      </div>

                      <h3 className="font-heading text-base font-bold text-foreground">
                        {policy.title}
                      </h3>

                      <p className="line-clamp-4 text-xs leading-relaxed text-muted-foreground">
                        {policy.publicSummary ||
                          policy.description ||
                          "No public summary recorded."}
                      </p>
                    </div>

                    <div className="mt-5 flex items-center justify-between border-t border-border/50 pt-3 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Calendar className="size-3 text-muted-foreground" />
                        Effective:{" "}
                        {policy.effectiveFrom
                          ? new Date(policy.effectiveFrom).toLocaleDateString(
                              "en-IN",
                              {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                                timeZone: "Asia/Kolkata",
                              },
                            )
                          : "Active"}
                      </span>
                      <span className="flex items-center gap-1 font-medium text-emerald-600">
                        <ShieldCheck className="size-3" />
                        Ratified
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Searchable FAQ Accordion Section */}
          <div className="space-y-6">
            <div className="flex flex-col gap-3 border-b border-border/60 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2.5">
                <HelpCircle className="size-5 text-primary" />
                <h2 className="font-heading text-2xl font-bold tracking-tight text-foreground">
                  Governance &amp; Programme FAQs
                </h2>
              </div>

              {/* Category Pills */}
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "contributions", label: "Contributions" },
                    { id: "curriculum", label: "Curriculum & XP" },
                    { id: "hardware", label: "Rewards & Hardware" },
                    { id: "appeals", label: "Appeals" },
                  ] as const
                ).map((cat) => (
                  <button
                    key={cat.id}
                    onClick={() => setActiveCategory(cat.id)}
                    className={cn(
                      "rounded-lg px-2.5 py-1 text-xs font-medium transition-colors",
                      activeCategory === cat.id
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground hover:bg-muted/80 hover:text-foreground",
                    )}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-w-4xl space-y-3">
              {filteredFaqs.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border bg-muted/20 p-6 text-center text-xs text-muted-foreground">
                  No FAQs match your current filter.
                </div>
              ) : (
                filteredFaqs.map((faq, idx) => {
                  const isExpanded = expandedFaqIndex === idx;
                  return (
                    <div
                      key={idx}
                      className="overflow-hidden rounded-xl border border-border bg-card shadow-2xs transition-colors"
                    >
                      <button
                        onClick={() => toggleFaq(idx)}
                        className="flex w-full items-center justify-between p-4 text-left font-medium text-foreground transition-colors hover:bg-muted/30"
                      >
                        <span className="text-sm font-semibold">
                          {faq.question}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="size-4 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
                        )}
                      </button>
                      {isExpanded && (
                        <div className="border-t border-border/40 bg-muted/10 px-4 pt-1 pb-4 text-xs leading-relaxed text-muted-foreground">
                          {faq.answer}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Privacy & Safe Deep Links Notice */}
          <div className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-border bg-muted/20 p-6 sm:flex-row sm:items-center sm:p-8">
            <div className="space-y-1">
              <h3 className="flex items-center gap-2 font-heading text-sm font-bold text-foreground">
                <Lock className="size-4 text-primary" />
                Student Privacy &amp; Public Boundary (F28)
              </h3>
              <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
                Public policy documents never expose individual student records,
                confidential reviewer conflict declarations, or financial ledger
                amounts. Internal audit trails remain strictly isolated within
                governance desks.
              </p>
            </div>
            <Button
              asChild
              size="sm"
              variant="outline"
              className="shrink-0 gap-1.5"
            >
              <Link href="/programme">
                Explore Curriculum Roadmap
                <ArrowRight className="size-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
