import {
  MAX_REPOSITORIES_PER_IMPORT,
  normaliseRepositoryName,
  parseRepositoryList,
} from "../integrations/github/parse-repository-list";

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

function testNormalisation() {
  assert(
    normaliseRepositoryName("vedam/dashboard") === "vedam/dashboard",
    "owner/repo is accepted as it stands",
  );
  assert(
    normaliseRepositoryName("  vedam/dashboard  ") === "vedam/dashboard",
    "surrounding whitespace is trimmed",
  );
  assert(
    normaliseRepositoryName("https://github.com/vedam/dashboard") ===
      "vedam/dashboard",
    "a github.com link is reduced to owner/repo",
  );
  assert(
    normaliseRepositoryName("https://github.com/vedam/dashboard.git") ===
      "vedam/dashboard",
    "a .git suffix is dropped",
  );
  assert(
    normaliseRepositoryName("https://github.com/vedam/dashboard/") ===
      "vedam/dashboard",
    "a trailing slash is dropped",
  );
  assert(
    normaliseRepositoryName("https://github.com/vedam/dashboard/pull/7") ===
      "vedam/dashboard",
    "a pull request link resolves to its repository",
  );
  assert(
    normaliseRepositoryName("git@github.com:vedam/dashboard.git") === null,
    "an ssh remote is refused rather than guessed at",
  );
  assert(normaliseRepositoryName("vedam") === null, "a bare owner is refused");
  assert(
    normaliseRepositoryName("vedam/dash board") === null,
    "a name with a space is refused",
  );
  assert(normaliseRepositoryName("") === null, "an empty value is refused");
}

function testListParsing() {
  const parsed = parseRepositoryList(
    "vedam/one\nhttps://github.com/vedam/two\nvedam/one\n\nnot a repo\nvedam/three,",
  );

  assert(
    parsed.names.length === 3 &&
      parsed.names[0] === "vedam/one" &&
      parsed.names[1] === "vedam/two" &&
      parsed.names[2] === "vedam/three",
    "lines, links and duplicates resolve to three unique repositories",
  );
  assert(
    parsed.rejected.length === 1 && parsed.rejected[0] === "not a repo",
    "what cannot be read is reported instead of imported",
  );
  assert(parsed.truncated === false, "a short list is not truncated");

  const many = Array.from(
    { length: MAX_REPOSITORIES_PER_IMPORT + 5 },
    (_, index) => `vedam/repo-${index}`,
  ).join("\n");
  const capped = parseRepositoryList(many);

  assert(
    capped.names.length === MAX_REPOSITORIES_PER_IMPORT && capped.truncated,
    "a list past the cap is truncated and says so",
  );
}

testNormalisation();
testListParsing();

console.log(
  `\n=== F33 REPOSITORY LIST UNIT TEST SUMMARY: ${passed} passed, ${failed} failed ===`,
);
if (failed > 0) {
  process.exit(1);
}
