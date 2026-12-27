export const APPEAL_CORRECTION_TIERS = ["B1", "B2", "B3", "B4"] as const;
export type AppealCorrectionTier = (typeof APPEAL_CORRECTION_TIERS)[number];
export const APPEAL_REVOKE_AWARD_VALUE = "reverse";

export type ParsedDecideAppealForm =
  | { ok: false; message: string }
  | {
      ok: true;
      appealId: string;
      outcome: "upheld" | "changed";
      reason: string;
      remedySummary: string | null;
      hasExistingAward: boolean;
      newTier: AppealCorrectionTier | null;
    };

function isAppealCorrectionTier(value: string): value is AppealCorrectionTier {
  return (APPEAL_CORRECTION_TIERS as readonly string[]).includes(value);
}

export function parseDecideAppealFormData(
  formData: FormData,
): ParsedDecideAppealForm {
  const appealId = String(formData.get("appealId") ?? "").trim();
  const outcome = String(formData.get("outcome") ?? "").trim();
  const reason = String(formData.get("reason") ?? "").trim();
  const remedySummary = String(formData.get("remedySummary") ?? "").trim();
  const hasExistingAward =
    String(formData.get("hasExistingAward") ?? "") === "true";
  const awardCorrection = String(formData.get("awardCorrection") ?? "").trim();

  if (!appealId) {
    return { ok: false, message: "Choose the appeal you are deciding." };
  }

  if (outcome !== "upheld" && outcome !== "changed") {
    return { ok: false, message: "Choose upheld or changed." };
  }

  if (reason.length === 0) {
    return { ok: false, message: "Give the reason for the decision." };
  }

  if (outcome === "upheld") {
    return {
      ok: true,
      appealId,
      outcome,
      reason,
      remedySummary: remedySummary.length > 0 ? remedySummary : null,
      hasExistingAward,
      newTier: null,
    };
  }

  if (remedySummary.length === 0) {
    return {
      ok: false,
      message: "A changed decision needs a summary of the remedy.",
    };
  }

  if (hasExistingAward) {
    if (awardCorrection === APPEAL_REVOKE_AWARD_VALUE) {
      return {
        ok: true,
        appealId,
        outcome,
        reason,
        remedySummary,
        hasExistingAward,
        newTier: null,
      };
    }

    if (isAppealCorrectionTier(awardCorrection)) {
      return {
        ok: true,
        appealId,
        outcome,
        reason,
        remedySummary,
        hasExistingAward,
        newTier: awardCorrection,
      };
    }

    return {
      ok: false,
      message:
        "Choose how to correct the issued award (select a new tier or reverse the award).",
    };
  }

  return {
    ok: true,
    appealId,
    outcome,
    reason,
    remedySummary,
    hasExistingAward: false,
    newTier: null,
  };
}

export function decideAppealFailureMessage(message: string): string {
  if (message.includes("only an eligible, independent panelist")) {
    return "You are not an eligible panelist for this appeal.";
  }

  if (message.includes("not ready for a decision")) {
    return "This appeal is not open for a decision yet.";
  }

  if (message.includes("D01")) {
    return "A B1 award correction is blocked until decision D01 is resolved.";
  }

  if (message.includes("Separation of duties")) {
    return "You cannot correct an award on a claim you are an author of.";
  }

  if (message.includes("already been applied")) {
    return "This appeal decision has already been applied as an award correction.";
  }

  if (message.includes("no issued award")) {
    return "This claim has no issued award, so a new tier cannot be applied here.";
  }

  return "Could not record the decision. Try again in a moment.";
}
