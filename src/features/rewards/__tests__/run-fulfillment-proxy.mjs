// Exercise the actual Next.js proxy against the local app, without auth bypasses.
import assert from "node:assert/strict";
const base = process.env.PR4_APP_URL ?? "http://127.0.0.1:3006";
const origin = new URL(base);
assert.ok(["127.0.0.1", "localhost"].includes(origin.hostname));
const reservation = "19100000-0000-4000-8000-000000000001";
const cursor = `2026-12-01T00:00:00Z~${reservation}`;
const formContext = {
  variant: reservation,
  after: "SKU & 50",
  before: "9007199254740993",
  receipts: reservation,
};
const cases = [
  ["/rewards/procurement", { before: cursor }],
  ["/rewards/procurement/reconciliation", { month: "2026-12" }],
  [
    `/rewards/procurement/${reservation}`,
    {
      before: cursor,
      budgetsBefore: cursor,
      commitmentsBefore: cursor,
      actualBefore: cursor,
      quote: reservation,
    },
  ],
  [
    "/rewards/inventory/reconcile",
    { variant: reservation, countsBefore: cursor, adjustmentsBefore: cursor },
  ],
  [
    "/rewards/inventory/reconcile/record",
    {
      variant: reservation,
      kind: "count",
      request: reservation,
      countsBefore: cursor,
      adjustmentsBefore: cursor,
    },
  ],
  [
    "/rewards/inventory/reconcile/record",
    {
      variant: reservation,
      kind: "adjustment",
      request: reservation,
      countsBefore: cursor,
      adjustmentsBefore: cursor,
    },
  ],
  [
    "/rewards/inventory",
    {
      variant: reservation,
      after: "SKU-M",
      before: "9223372036854775807",
      receipts: reservation,
    },
  ],
  [
    "/rewards/inventory/draft",
    { ...formContext, item: reservation, request: reservation },
  ],
  [
    "/rewards/inventory/record",
    { ...formContext, kind: "delivery", request: reservation },
  ],
  [
    "/rewards/inventory/record",
    { ...formContext, kind: "plan", request: reservation },
  ],
  ["/rewards/reservations/manage", { reservation, variantsBefore: cursor }],
  ...["open", "overdue", "closed"].map((state) => [
    "/rewards/fulfillment",
    { reservation, state, before: cursor },
  ]),
];
for (const [path, query] of cases) {
  const response = await fetch(`${base}${path}?${new URLSearchParams(query)}`, {
    redirect: "manual",
  });
  assert.equal(response.status, 307);
  const login = new URL(response.headers.get("location"), base);
  assert.equal(login.origin, origin.origin);
  assert.equal(login.pathname, "/login");
  assert.deepEqual([...login.searchParams.keys()], ["returnTo"]);
  const destination = new URL(login.searchParams.get("returnTo"), base);
  assert.equal(destination.pathname, path);
  for (const [key, value] of Object.entries(query))
    assert.equal(destination.searchParams.get(key), value);
}
for (const query of [
  "reservation=invalid",
  `reservation=${reservation}&returnTo=https://evil.test`,
  `reservation=${reservation}&reservation=${reservation}`,
  `reservation=${reservation}&variantsBefore=invalid`,
]) {
  const response = await fetch(`${base}/rewards/reservations/manage?${query}`, {
    redirect: "manual",
  });
  const login = new URL(response.headers.get("location"), base);
  assert.deepEqual([...login.searchParams.keys()], ["returnTo"]);
  assert.equal(
    login.searchParams.get("returnTo"),
    "/rewards/reservations/manage",
  );
}
for (const path of [
  "/rewards/inventory/reconcile",
  "/rewards/inventory/reconcile/record",
  "/rewards/inventory",
  "/rewards/inventory/draft",
  "/rewards/inventory/record",
]) {
  for (const query of [
    "variant=invalid",
    `variant=${reservation}&variant=${reservation}`,
    "returnTo=https://evil.test",
    "before=9223372036854775808",
    "kind=unknown",
    "request=invalid",
  ]) {
    const response = await fetch(`${base}${path}?${query}`, {
      redirect: "manual",
    });
    assert.equal(response.status, 307);
    const login = new URL(response.headers.get("location"), base);
    assert.deepEqual([...login.searchParams.keys()], ["returnTo"]);
    assert.equal(login.searchParams.get("returnTo"), path);
  }
}
for (const query of [
  "budgetsBefore=invalid",
  "actualBefore=invalid",
  "quote=invalid",
  `quote=${reservation}&quote=${reservation}`,
  "commitmentsBefore=invalid",
  `budgetsBefore=${encodeURIComponent(cursor)}&budgetsBefore=${encodeURIComponent(cursor)}`,
  "returnTo=https://example.invalid",
]) {
  const path = `/rewards/procurement/${reservation}`;
  const response = await fetch(`${base}${path}?${query}`, {
    redirect: "manual",
  });
  assert.equal(response.status, 307);
  const login = new URL(response.headers.get("location"), base);
  assert.equal(login.searchParams.get("returnTo"), path);
}
for (const query of [
  "month=2026-13",
  "month=2026-12&month=2026-11",
  "month=https://example.invalid",
]) {
  const path = "/rewards/procurement/reconciliation";
  const response = await fetch(`${base}${path}?${query}`, {
    redirect: "manual",
  });
  assert.equal(response.status, 307);
  const login = new URL(response.headers.get("location"), base);
  assert.equal(login.searchParams.get("returnTo"), path);
}
console.log(
  "PASS: real proxy redirects preserve validated context and discard malformed/injected input",
);
