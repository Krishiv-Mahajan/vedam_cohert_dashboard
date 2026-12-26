interface PolicyDraftTemplate {
  config: Record<string, unknown>;
  unresolvedKeys: string[];
}

const tiers = ["B1", "B2", "B3", "B4"] as const;

// Catalogue keys mirror the approved-decision and runtime policy contracts.
// Null values are deliberately unresolved placeholders for the policy owner.
export const POLICY_DRAFT_TEMPLATES: Record<string, PolicyDraftTemplate> = {
  contribution_awards: {
    config: {
      tiers: Object.fromEntries(
        tiers.map((tier) => [tier, { xp: null, vc: null }]),
      ),
      first_merge_bonus: { vc: null, coauthors_eligible: null },
    },
    unresolvedKeys: [
      ...tiers.flatMap((tier) => [`tiers.${tier}.xp`, `tiers.${tier}.vc`]),
      "first_merge_bonus.vc",
      "first_merge_bonus.coauthors_eligible",
    ],
  },
  consent: {
    config: {
      consent: { mode: null, withdrawal: null },
      retention: {
        private_evidence_months_after_programme: null,
        export_expiry_days: null,
      },
      confidential_access: null,
    },
    unresolvedKeys: ["consent", "retention", "confidential_access"],
  },
  graduate_terms: {
    config: {
      benefit_eligibility_months: null,
      redemption_window_days: null,
      early_exit: { end_new_eligibility: null, redemption_window_days: null },
      directory_opt_in: null,
    },
    unresolvedKeys: [
      "graduate_terms",
      "benefit_eligibility_months",
      "redemption_window_days",
      "early_exit",
      "directory_opt_in",
    ],
  },
  inventory_planning: {
    config: { planning_stock: { redeemable_after_qc: null } },
    unresolvedKeys: ["planning_stock.redeemable_after_qc"],
  },
  reservation_terms: {
    config: { collection_window_days: null },
    unresolvedKeys: ["collection_window_days"],
  },
  github_access: {
    config: { connect_mode: null, token_handling: null },
    unresolvedKeys: ["connect_mode", "token_handling"],
  },
  repository_eligibility: {
    config: { eligibility_judged_at: null },
    unresolvedKeys: ["eligibility_judged_at"],
  },
  quality_rubric: {
    config: { criteria: null, pass_threshold: null },
    unresolvedKeys: ["criteria", "pass_threshold"],
  },
  issue_claims: {
    config: { claim_days: null },
    unresolvedKeys: ["claim_days"],
  },
};
