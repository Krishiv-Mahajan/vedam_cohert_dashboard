import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Projects | Vedam Cohort",
  description:
    "Browse cohort projects, submit project drafts, and track verification status.",
};

export { ProjectDraftsPage as default } from "@/features/projects/project-drafts-page";
