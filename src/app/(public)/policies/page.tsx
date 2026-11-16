import React from "react";
import Link from "next/link";
import { ShieldCheck, FileCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Policies & Governance | Vedam Cohort Dashboard",
  description:
    "Approved governance policies, quality rubrics, code of conduct, and contribution verification rules for the Vedam Cohort.",
};

export default function PoliciesPage() {
  return (
    <div className="flex flex-col">
      <section className="border-b border-border bg-card/40 py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <span className="text-xs font-semibold tracking-wider text-primary uppercase">
              Governance & Rules (P05)
            </span>
            <h1 className="mt-2 font-heading text-3xl font-extrabold tracking-tight text-foreground sm:text-4xl">
              Cohort Policies & Guidelines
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
          <div className="grid max-w-4xl grid-cols-1 gap-6 md:grid-cols-2">
            <div className="rounded-xl border border-border bg-card p-6 shadow-xs">
              <div className="mb-3 inline-flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <ShieldCheck className="size-5" aria-hidden="true" />
              </div>
              <h3 className="font-heading text-lg font-semibold text-foreground">
                Contribution Quality Rubric
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Eligible merged pull requests are evaluated across 5 weighted
                criteria: Technical Complexity (30%), Code Quality & Testing
                (25%), Repository Impact (20%), Documentation & PR Hygiene
                (15%), and Community Collaboration (10%). Requires ≥75 points
                for award approval.
              </p>
            </div>

            <div className="rounded-xl border border-border bg-card p-6 shadow-xs">
              <div className="mb-3 inline-flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FileCheck className="size-5" aria-hidden="true" />
              </div>
              <h3 className="font-heading text-lg font-semibold text-foreground">
                Separation of Duties & Appeals
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                Mentors cannot approve their own students&apos; contribution
                claims. Reviews require two independent checks for tiers B3 and
                B4. Appeals are judged by an independent appeals panel with
                original decision-maker recusal.
              </p>
            </div>
          </div>

          <div className="mt-12 text-center">
            <Button asChild size="sm" variant="outline">
              <Link href="/">Back to Programme Overview</Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
