// The scoring form is built from the approved rubric, not from numbers of our
// own (F14 issue #114).
//
// The scoring command refuses scores that do not cover exactly the rubric's
// criteria, so the form must read the same config. These cases cover the parse
// of that config, including the shapes that must not become a score field.

import { parseRubricConfig } from "../queries/get-active-rubric";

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

function testFullRubric() {
  const parsed = parseRubricConfig({
    criteria: [
      { key: "c1", max: 30 },
      { key: "c2", max: 25 },
      { key: "c3", max: 20 },
      { key: "c4", max: 15 },
      { key: "c5", max: 10 },
    ],
    pass_threshold: 75,
  });

  assert(parsed.criteria.length === 5, "all five criteria are read");
  assert(
    parsed.criteria[0].key === "c1" && parsed.criteria[0].max === 30,
    "a criterion keeps its key and maximum",
  );
  assert(parsed.passThreshold === 75, "the pass threshold is read");
}

function testBrokenEntriesAreSkipped() {
  const parsed = parseRubricConfig({
    criteria: [
      { key: "c1", max: 30 },
      { key: 42, max: 10 },
      { key: "c3", max: "20" },
      { key: "c4", max: 0 },
      { key: "c5", max: -5 },
      null,
      "c6",
    ],
    pass_threshold: "75",
  });

  assert(
    parsed.criteria.length === 1,
    "entries without a key, a numeric maximum or a positive maximum are dropped",
  );
  assert(parsed.criteria[0].key === "c1", "the well-formed criterion survives");
  assert(
    parsed.passThreshold === null,
    "a threshold that is not a number is not passed on",
  );
}

function testMissingConfig() {
  const parsed = parseRubricConfig(null);

  assert(
    parsed.criteria.length === 0 && parsed.passThreshold === null,
    "no config yields no fields rather than a guess",
  );

  const empty = parseRubricConfig({});
  assert(
    empty.criteria.length === 0,
    "a config without criteria yields no fields",
  );

  const notAnArray = parseRubricConfig({ criteria: { c1: 30 } });
  assert(
    notAnArray.criteria.length === 0,
    "criteria that are not an array are refused rather than read loosely",
  );
}

function main() {
  testFullRubric();
  testBrokenEntriesAreSkipped();
  testMissingConfig();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

main();
