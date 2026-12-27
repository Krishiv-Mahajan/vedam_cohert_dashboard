import { appealFailureMessage } from "../utils/appeal-failure-message";
import {
  decideAppealFailureMessage,
  parseDecideAppealFormData,
} from "../utils/appeal-decision";

let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`PASS: ${message}`);
  } else {
    failed++;
    console.error(`FAIL: ${message}`);
  }
}

function testFailureMessages() {
  assert(
    appealFailureMessage("This decision already has your appeal") ===
      "You have already appealed this decision.",
    "a duplicate appeal is reported as one already filed",
  );
  assert(
    appealFailureMessage("The 14 day filing window closed on 2026-12-20") ===
      "The window for appealing this decision has closed.",
    "a closed window is reported as closed, not as a database error",
  );
  assert(
    appealFailureMessage(
      "Only the member whose claim it is can appeal this decision",
    ) === "That decision is not yours to appeal.",
    "someone else's decision is refused in plain words",
  );
  assert(
    appealFailureMessage("Give the grounds for the appeal") ===
      "Give the grounds for the appeal.",
    "blank grounds are asked for again",
  );
  assert(
    appealFailureMessage(
      "Blocked: the contribution appeals policy names no filing window",
    ) ===
      "Appeals are not open yet: the programme has not set a filing window.",
    "a missing policy window is reported as appeals not being open",
  );
  assert(
    appealFailureMessage("connection reset") ===
      "Could not file the appeal. Try again in a moment.",
    "an unknown failure falls back to a retry sentence",
  );
  assert(
    !appealFailureMessage("connection reset").includes("error"),
    "no failure sentence leaks the word error at the member",
  );
}

function buildFormData(values: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [key, value] of Object.entries(values)) {
    formData.set(key, value);
  }
  return formData;
}

function testDecideAppealHelpers() {
  const missingCorrection = parseDecideAppealFormData(
    buildFormData({
      appealId: "appeal-1",
      outcome: "changed",
      reason: "Meets B3 criteria",
      remedySummary: "Upgrade to B3",
      hasExistingAward: "true",
      awardCorrection: "",
    }),
  );
  assert(
    !missingCorrection.ok && missingCorrection.message.includes("award"),
    "changed decision with existing award requires selecting a correction",
  );

  const retier = parseDecideAppealFormData(
    buildFormData({
      appealId: "appeal-1",
      outcome: "changed",
      reason: "Meets B3 criteria",
      remedySummary: "Upgrade to B3",
      hasExistingAward: "true",
      awardCorrection: "B3",
    }),
  );
  assert(
    retier.ok && retier.outcome === "changed" && retier.newTier === "B3",
    "changed decision with B3 passes B3 through",
  );

  const reverse = parseDecideAppealFormData(
    buildFormData({
      appealId: "appeal-1",
      outcome: "changed",
      reason: "Ineligible PR",
      remedySummary: "Reverse award",
      hasExistingAward: "true",
      awardCorrection: "reverse",
    }),
  );
  assert(
    reverse.ok && reverse.outcome === "changed" && reverse.newTier === null,
    "changed decision with reverse maps to null tier",
  );

  const upheld = parseDecideAppealFormData(
    buildFormData({
      appealId: "appeal-1",
      outcome: "upheld",
      reason: "Original decision stands",
      hasExistingAward: "true",
      awardCorrection: "B4",
    }),
  );
  assert(
    upheld.ok && upheld.outcome === "upheld" && upheld.newTier === null,
    "upheld decision never forwards a new tier",
  );

  const noAward = parseDecideAppealFormData(
    buildFormData({
      appealId: "appeal-2",
      outcome: "changed",
      reason: "Overturned decline",
      remedySummary: "Review separately",
      hasExistingAward: "false",
    }),
  );
  assert(
    noAward.ok && noAward.newTier === null && !noAward.hasExistingAward,
    "changed decision without existing award succeeds with null tier",
  );

  assert(
    decideAppealFailureMessage("Blocked by unresolved decision D01").includes(
      "D01",
    ) &&
      decideAppealFailureMessage("already been applied").includes(
        "already been applied",
      ) &&
      decideAppealFailureMessage("no issued award").includes("no issued award"),
    "decideAppealFailureMessage maps D01, duplicate correction, and no-award errors cleanly",
  );
}

testFailureMessages();
testDecideAppealHelpers();

console.log(
  `\n=== F16 APPEAL FILING UNIT TEST SUMMARY: ${passed} passed, ${failed} failed ===`,
);
if (failed > 0) {
  process.exit(1);
}
