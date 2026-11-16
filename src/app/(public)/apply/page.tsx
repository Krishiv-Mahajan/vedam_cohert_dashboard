import React from "react";
import Link from "next/link";
import { UserCheck, Shield } from "lucide-react";
import { Button } from "@/components/ui/button";

export const metadata = {
  title: "Apply for Admission | Vedam Cohort Dashboard",
  description:
    "Submit your application for Vedam Cohort 01. Open to Year 1 and Year 2 university students.",
};

export default function ApplyPage() {
  return (
    <div className="flex flex-col items-center justify-center px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
      <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-8 text-center shadow-xs sm:p-10">
        <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <UserCheck className="size-6" aria-hidden="true" />
        </div>

        <span className="inline-flex rounded-full bg-secondary px-3 py-1 text-xs font-semibold text-secondary-foreground">
          Admission Page (P06)
        </span>

        <h1 className="mt-4 font-heading text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Apply to Vedam Cohort 01
        </h1>

        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
          The application portal is preparing for applicant submissions under
          Module 02 (Identity, Admissions & Onboarding).
        </p>

        <div className="mt-6 space-y-2 rounded-lg border border-border/80 bg-muted/30 p-4 text-left text-xs text-muted-foreground">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <Shield className="size-4 text-primary" aria-hidden="true" />
            <span>Admissions Requirements:</span>
          </div>
          <p>• Enrolled in Academic Year 1 or Year 2 (Cohort 01)</p>
          <p>• Verified institutional email address</p>
          <p>• Active GitHub profile with immutable ID linking</p>
        </div>

        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Button asChild className="w-full sm:w-auto">
            <Link href="/programme">Review Programme Syllabus</Link>
          </Button>
          <Button asChild variant="outline" className="w-full sm:w-auto">
            <Link href="/">Back to Overview</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
