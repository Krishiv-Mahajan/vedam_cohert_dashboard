// Out-of-order repository classification history responses (F11 issue #19).
//
// A slow request must not apply its response after a newer request for the same
// repository has started, and one repository's reload must not discard another
// repository's request. The component drives its state through this guard.

import { createHistoryRequestGuard } from "../utils/history-request-guard";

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

function testOutOfOrderCompletion() {
  const guard = createHistoryRequestGuard();

  // Page one starts, then a page-zero reload starts before page one answers.
  const firstPage = guard.begin("repo-a");
  const reload = guard.begin("repo-a");

  assert(
    guard.isCurrent("repo-a", reload),
    "the newer request owns the repository",
  );
  assert(
    !guard.isCurrent("repo-a", firstPage),
    "the older in-flight request is stale once the reload starts",
  );

  // The reload answers first, then the stale page arrives late.
  assert(
    guard.isCurrent("repo-a", reload),
    "the reload's own response is applied",
  );
  assert(
    !guard.isCurrent("repo-a", firstPage),
    "the late response cannot overwrite the reload's state",
  );
}

function testPageZeroReloadInvalidatesEveryPage() {
  const guard = createHistoryRequestGuard();

  const pageOne = guard.begin("repo-a");
  const pageTwo = guard.begin("repo-a");
  const reload = guard.begin("repo-a");

  assert(
    !guard.isCurrent("repo-a", pageOne) && !guard.isCurrent("repo-a", pageTwo),
    "a page-zero reload invalidates every older request for that repository",
  );
  assert(
    guard.isCurrent("repo-a", reload),
    "only the reload may write after it starts",
  );
}

function testRepositoriesAreIndependent() {
  const guard = createHistoryRequestGuard();

  const repoAPage = guard.begin("repo-a");
  guard.begin("repo-b");

  assert(
    guard.isCurrent("repo-a", repoAPage),
    "another repository's request does not stale this one",
  );

  guard.begin("repo-a");

  assert(
    guard.current("repo-b") === 1,
    "a reload in one repository leaves the other's token alone",
  );
  assert(
    guard.isCurrent("repo-b", 1),
    "the other repository's in-flight page still applies",
  );
}

function testSuccessivePagesAppendInOrder() {
  const guard = createHistoryRequestGuard();

  const first = guard.begin("repo-a");
  assert(guard.isCurrent("repo-a", first), "the first page applies");

  const second = guard.begin("repo-a");
  assert(
    !guard.isCurrent("repo-a", first),
    "a later page takes over once it starts",
  );
  assert(guard.isCurrent("repo-a", second), "the later page applies");
}

function main() {
  testOutOfOrderCompletion();
  testPageZeroReloadInvalidatesEveryPage();
  testRepositoriesAreIndependent();
  testSuccessivePagesAppendInOrder();

  console.log(`\n${passed} passed, ${failed} failed`);
  if (failed > 0) {
    process.exit(1);
  }
}

main();
