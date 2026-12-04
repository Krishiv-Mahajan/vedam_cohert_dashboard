import React from "react";
import type { Metadata } from "next";
import { getPublicPolicies } from "@/features/public-content/content-publishing-queries";
import { PublicPoliciesWorkspace } from "@/features/public-content/components/public-policies-workspace";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Policies & Governance (P05) | Vedam School of Technology",
  description:
    "Approved governance policies, contribution quality rubrics, separation of duties, and verified FAQs for the Vedam Cohort.",
};

export default async function PoliciesPage() {
  const { policies } = await getPublicPolicies();

  return <PublicPoliciesWorkspace policies={policies} />;
}
