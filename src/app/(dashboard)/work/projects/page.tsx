import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Project Verification | Vedam School of Technology",
  description:
    "Verify learner project proposals, repository readiness, and incubation milestones.",
};

export { ProjectVerificationPage as default } from "@/features/projects/project-verification-page";
