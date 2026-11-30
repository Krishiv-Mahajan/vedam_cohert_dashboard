import { describe, it } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WalletView } from "../components/wallet-view";
import type { WalletData } from "../types/wallet";

const empty: WalletData = {
  input: { ledger: "vc" },
  balance: null,
  entries: [],
  nextCursor: null,
  holds: [],
  moreHolds: false,
  pendingBonus: false,
  detail: null,
  entryUnavailable: false,
};
const time = "2026-11-30T10:00:00.123456+00:00";
const entry = {
  id: "30000000-0000-4000-8000-000000000001",
  amount: -30,
  kind: "redemption_debit" as const,
  created_at: time,
  award_id: null,
  correction_id: null,
  reverses_transaction_id: null,
  policy_version_id: null,
  reason: null,
  reservation_id: "50000000-0000-4000-8000-000000000001",
};
const render = (data: WalletData) =>
  renderToStaticMarkup(React.createElement(WalletView, { data }));

describe("F17 rendered wallet", () => {
  it("shows a genuine empty wallet with no fake awards", () => {
    const html = render(empty);
    assert.match(html, /ready for its first award/);
    assert.match(html, /No VC transactions yet/);
    assert.match(html, /No active holds/);
    assert.doesNotMatch(html, /View entry/);
  });
  it("keeps persistent XP distinct from posted, held and available VC", () => {
    const html = render({
      ...empty,
      balance: {
        walletId: "wallet",
        xp: 200,
        posted: 100,
        held: 30,
        available: 70,
      },
      pendingBonus: true,
    });
    for (const label of [
      "Contribution XP",
      "Posted VC",
      "Active holds",
      "Available VC",
      "First-merge bonus on hold",
      "Never spent on rewards",
      "cannot be transferred",
    ])
      assert.ok(html.includes(label));
    assert.match(html, /Pending awards do not increase/);
  });
  it("renders real entry links and redemption details without leaking raw private records", () => {
    const html = render({
      ...empty,
      entries: [entry],
      detail: {
        entry,
        award: null,
        reservation: {
          id: entry.reservation_id,
          request_id: "member-request",
          status: "fulfilled",
          vc_price: 30,
          created_at: time,
          fulfilled_at: time,
        },
      },
    });
    assert.match(html, /View entry/);
    assert.match(html, /Entry details/);
    assert.match(html, /Reward fulfillment/);
    assert.match(html, /-30 VC/);
    assert.match(html, /member-request/);
    assert.match(html, /Fulfilled at/);
    assert.match(html, /30 Nov 2026/);
    assert.match(html, /3:30 pm/);
  });
  it("escapes ledger text and keeps correction/reversal references visible", () => {
    const malicious = {
      ...entry,
      kind: "reversal" as const,
      amount: 30,
      reverses_transaction_id: entry.id,
      reason: "<script>alert('x')</script>",
    };
    const html = render({
      ...empty,
      entries: [malicious],
      detail: { entry: malicious, award: null, reservation: null },
    });
    assert.match(html, /Reverses entry/);
    assert.match(html, /Linked reversal/);
    assert.doesNotMatch(html, /<script>/);
    assert.match(html, /&lt;script&gt;/);
  });
  it("exposes bounded-hold disclosure and semantic table/navigation labels", () => {
    const html = render({
      ...empty,
      entries: [entry],
      moreHolds: true,
      nextCursor: `${time}~${entry.id}`,
    });
    assert.match(html, /Showing the latest 10 active holds/);
    assert.match(html, /All active holds are included/);
    assert.match(html, /aria-label="Choose wallet ledger"/);
    assert.match(html, /aria-label="Wallet history pages"/);
    assert.match(html, /<caption class="sr-only">VC ledger entries/);
    assert.match(html, /Older entries/);
  });
  it("does not disclose foreign IDs when a requested entry is unavailable", () => {
    const html = render({
      ...empty,
      input: { ledger: "xp", entry: entry.id },
      entryUnavailable: true,
    });
    assert.match(html, /entry is unavailable/);
    assert.doesNotMatch(html, new RegExp(entry.id));
    assert.match(html, /No XP transactions yet/);
  });
});
