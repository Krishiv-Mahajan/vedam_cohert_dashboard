let passed = 0;
let failed = 0;

function assert(condition: boolean, message: string) {
  if (condition) {
    passed++;
    console.log(`✓ PASS: ${message}`);
  } else {
    failed++;
    console.error(`✗ FAIL: ${message}`);
  }
}

console.log("=== STARTING F35 ALUMNI & GRADUATION UI LOGIC UNIT TESTS ===");

// ---------------------------------------------------------------------------
// 1. Status Badge Classification Styles
// ---------------------------------------------------------------------------

function formatMembershipBadge(status: string) {
  switch (status) {
    case "graduated":
      return {
        label: "Graduated",
        bg: "bg-purple-100",
        text: "text-purple-900",
      };
    case "active":
      return { label: "Active", bg: "bg-emerald-50", text: "text-emerald-700" };
    case "paused":
      return { label: "Paused", bg: "bg-amber-50", text: "text-amber-700" };
    default:
      return { label: status, bg: "bg-gray-100", text: "text-gray-600" };
  }
}

assert(
  formatMembershipBadge("graduated").text === "text-purple-900",
  "Test 1: Graduated status receives purple badge",
);
assert(
  formatMembershipBadge("active").text === "text-emerald-700",
  "Test 2: Active status receives emerald badge",
);
assert(
  formatMembershipBadge("paused").text === "text-amber-700",
  "Test 3: Paused status receives amber badge",
);

// ---------------------------------------------------------------------------
// 2. Member Roster Filtering
// ---------------------------------------------------------------------------

interface MockMember {
  id: string;
  fullName: string;
  displayName: string | null;
  status: string;
}

const mockMembers: MockMember[] = [
  {
    id: "1",
    fullName: "Alice Smith",
    displayName: "asmith",
    status: "graduated",
  },
  { id: "2", fullName: "Bob Jones", displayName: "bjones", status: "active" },
  { id: "3", fullName: "Charlie Brown", displayName: null, status: "active" },
  {
    id: "4",
    fullName: "Diana Prince",
    displayName: "wonder",
    status: "paused",
  },
];

function filterMembers(members: MockMember[], status: string, query: string) {
  return members.filter((m) => {
    const matchesStatus = status === "all" ? true : m.status === status;
    const matchesSearch =
      query.trim() === ""
        ? true
        : m.fullName.toLowerCase().includes(query.toLowerCase()) ||
          (m.displayName &&
            m.displayName.toLowerCase().includes(query.toLowerCase()));
    return matchesStatus && matchesSearch;
  });
}

assert(
  filterMembers(mockMembers, "all", "").length === 4,
  "Test 4: Status 'all' returns all 4 members",
);
assert(
  filterMembers(mockMembers, "graduated", "").length === 1,
  "Test 5: Status 'graduated' returns 1 member",
);
assert(
  filterMembers(mockMembers, "active", "").length === 2,
  "Test 6: Status 'active' returns 2 members",
);
assert(
  filterMembers(mockMembers, "all", "alice").length === 1,
  "Test 7: Search by name 'alice' finds 1 member",
);
assert(
  filterMembers(mockMembers, "all", "wonder").length === 1,
  "Test 8: Search by displayName 'wonder' finds 1 member",
);

// ---------------------------------------------------------------------------
// 3. Directory Opt-in Visibility Logic
// ---------------------------------------------------------------------------

function isDiscoverableInDirectory(
  isAlumnus: boolean,
  optIn: boolean,
): boolean {
  return isAlumnus && optIn;
}

assert(
  !isDiscoverableInDirectory(false, true),
  "Test 9: Non-alumnus is never discoverable in alumni directory even if optIn is true",
);
assert(
  !isDiscoverableInDirectory(true, false),
  "Test 10: Graduated alumnus with directoryOptIn = false is not discoverable",
);
assert(
  isDiscoverableInDirectory(true, true),
  "Test 11: Graduated alumnus with directoryOptIn = true is discoverable",
);

// ---------------------------------------------------------------------------
// 4. Redemption Window Notice Formatter
// ---------------------------------------------------------------------------

function formatRedemptionNotice(redemptionDays: number, isGraduated: boolean) {
  if (!isGraduated) {
    return `Enrolled student. A ${redemptionDays}-day redemption window applies after graduation.`;
  }
  return `Graduated alumnus. Active ${redemptionDays}-day redemption window for physical merchandise collection.`;
}

assert(
  formatRedemptionNotice(90, false).includes("applies after graduation"),
  "Test 12: Notice explains future terms to currently enrolled students",
);
assert(
  formatRedemptionNotice(90, true).includes("Active 90-day redemption window"),
  "Test 13: Notice explains active terms to graduated alumni",
);

console.log(
  `\nF35 ALUMNI UI LOGIC TEST SUMMARY: ${passed} passed, ${failed} failed`,
);
if (failed > 0) process.exit(1);
