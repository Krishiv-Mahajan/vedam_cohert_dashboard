import React from "react";
import Link from "next/link";
import { ShieldCheck, FileCheck, Layers, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getActivePolicyVersions } from "@/features/administration";

export const metadata = {
  title: "Policies & Governance | Vedam Cohort Dashboard",
  description:
    "Approved governance policies, quality rubrics, code of conduct, and contribution verification rules for the Vedam Cohort.",
};

export default async function PoliciesPage() {
  const activeVersions = await getActivePolicyVersions();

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
              Governance &amp; Rules
            </span>
            <h1 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Cohort Policies &amp; Guidelines
            </h1>
            <p className="mt-3 text-base leading-relaxed text-muted-foreground">
              Transparent, versioned policies governing contribution
              verification, rubric scoring, hardware/stipend allowances, and
              student welfare.
            </p>
          </div>
        </div>
      </section>

      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Active Versioned Policies (if any approved in DB) */}
          {activeVersions.length > 0 && (
            <div className="mb-12">
              <h2 className="mb-4 font-heading text-xl font-bold tracking-tight text-foreground">
                Active Approved Policy Versions
              </h2>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {activeVersions.map((version) => (
                  <div
                    key={version.id}
                    className="group rounded-xl border border-purple-200/80 bg-white p-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-md border border-purple-100 bg-purple-50 px-2 py-0.5 font-mono text-xs font-semibold text-purple-700">
                        {version.policy_key}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 ring-1 ring-emerald-600/20 ring-inset">
                        v{version.version_number} Active
                      </span>
                    </div>

                    <h3 className="mt-3 font-heading text-base font-bold text-foreground">
                      {version.policy_title}
                    </h3>

                    <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-muted-foreground">
                      {version.public_summary ||
                        "Authoritative rule values and parameters approved by the Governance Council."}
                    </p>

                    {version.effective_from && (
                      <div className="mt-4 border-t border-gray-100 pt-3 text-[11px] text-gray-500">
                        Effective since:{" "}
                        {new Date(version.effective_from).toLocaleDateString()}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Foundational Core Governance Rules */}
          <h2 className="mb-4 font-heading text-xl font-bold tracking-tight text-foreground">
            Foundational Programme Rules
          </h2>
          <div className="grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
            <div className="group rounded-xl border border-[#0B6B7E]/25 bg-gradient-to-br from-[#0B6B7E]/[0.08] via-card to-[#1F7A44]/[0.06] p-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#0B6B7E]/50 hover:shadow-card">
              <div className="mb-4 inline-flex size-10 items-center justify-center rounded-lg border border-[#0B6B7E]/20 bg-[#0B6B7E]/10 text-[#0B6B7E]">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </div>
              <h3 className="font-heading text-lg font-semibold text-foreground">
                Contribution Quality Rubric
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Eligible merged pull requests are evaluated across 5 weighted
                criteria: Technical Complexity (30%), Code Quality &amp; Testing
                (25%), Repository Impact (20%), Documentation &amp; PR Hygiene
                (15%), and Community Collaboration (10%). Requires ≥75 points
                for award approval.
              </p>
            </div>

            <div className="group rounded-xl border border-[#F97D03]/25 bg-gradient-to-br from-[#F97D03]/[0.08] via-card to-[#D97706]/[0.06] p-6 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[#F97D03]/50 hover:shadow-card">
              <div className="mb-4 inline-flex size-10 items-center justify-center rounded-lg border border-[#F97D03]/20 bg-[#F97D03]/10 text-[#F97D03]">
                <FileCheck className="size-5" aria-hidden="true" />
              </div>
              <h3 className="font-heading text-lg font-semibold text-foreground">
                Separation of Duties &amp; Appeals
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Mentors cannot approve their own students&apos; contribution
                claims. Reviews require two independent checks for tiers B3 and
                B4. Appeals are judged by an independent appeals panel with
                original decision-maker recusal.
              </p>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-center gap-4 text-center">
            <Button asChild size="sm" variant="outline">
              <Link href="/">Back to Programme Overview</Link>
            </Button>
            <Button
              asChild
              size="sm"
              variant="ghost"
              className="text-xs text-purple-700 hover:text-purple-900"
            >
              <Link
                href="/settings/policies"
                className="flex items-center gap-1"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Governance &amp; Policy Desk (A04)</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
