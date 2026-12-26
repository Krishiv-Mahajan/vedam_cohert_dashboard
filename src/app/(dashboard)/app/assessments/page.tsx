import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "My Assessments | Vedam School of Technology",
  description:
    "Review published milestone rubrics, submit assessment evidence, and track evaluation outcomes.",
};

export { LearnerAssessmentsPage as default } from "@/features/projects/assessments/learner-page";
