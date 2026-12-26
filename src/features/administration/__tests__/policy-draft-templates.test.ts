import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { AUTHORIZED_DECISION_RESOLUTIONS } from "../types/policies";
import { POLICY_DRAFT_TEMPLATES } from "../utils/policy-draft-templates";

describe("Programme policy draft templates", () => {
  it("covers all established decision and operational policy keys", () => {
    for (const key of [
      ...Object.keys(AUTHORIZED_DECISION_RESOLUTIONS),
      "issue_claims",
      "quality_rubric",
    ]) {
      assert.ok(POLICY_DRAFT_TEMPLATES[key], key);
      assert.ok(POLICY_DRAFT_TEMPLATES[key].unresolvedKeys.length > 0, key);
    }
  });
  it("does not propose policy values and uses the canonical award and GitHub paths", () => {
    const visit = (value: unknown): void => {
      if (value !== null && typeof value === "object") {
        for (const field of Object.values(value)) visit(field);
      } else {
        assert.equal(value, null);
      }
    };
    for (const template of Object.values(POLICY_DRAFT_TEMPLATES))
      visit(template.config);
    const awards = POLICY_DRAFT_TEMPLATES.contribution_awards;
    assert.deepEqual(awards.config.first_merge_bonus, {
      vc: null,
      coauthors_eligible: null,
    });
    assert.ok(awards.unresolvedKeys.includes("tiers.B1.vc"));
    assert.deepEqual(POLICY_DRAFT_TEMPLATES.github_access.unresolvedKeys, [
      "connect_mode",
      "token_handling",
    ]);
  });
});
