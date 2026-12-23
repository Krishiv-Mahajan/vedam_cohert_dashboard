import { appealFailureMessage } from "../utils/appeal-failure-message";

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

testFailureMessages();

console.log(
  `\n=== F16 APPEAL FILING UNIT TEST SUMMARY: ${passed} passed, ${failed} failed ===`,
);
if (failed > 0) {
  process.exit(1);
}
