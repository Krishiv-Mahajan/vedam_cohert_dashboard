import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Assessment Rubrics | Vedam School of Technology",
  description:
    "Author assessment rubrics, inspect submitted learner evidence, and assign evaluators.",
};

export { StaffAssessmentsPage as default } from "@/features/projects/assessments/staff-page";
