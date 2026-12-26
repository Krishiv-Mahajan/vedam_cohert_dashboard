import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Assessment Evaluation Queue | Vedam School of Technology",
  description:
    "Review assigned learner assessment submissions and sign competency outcomes.",
};

export { EvaluatorAssessmentsPage as default } from "@/features/projects/assessments/evaluator-page";
