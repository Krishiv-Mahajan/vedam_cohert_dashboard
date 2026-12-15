import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  ProposeFutureBenefitSchema,
  ConfirmFutureBenefitSchema,
  PublishFutureBenefitSchema,
  ReserveBenefitSchema,
  ProviderFailureRefundSchema,
} from "../types/benefits";

describe("F37 Future Benefits Domain & Validation Unit Tests", () => {
  // ---------------------------------------------------------------------------
  // Propose Benefit Schema
  // ---------------------------------------------------------------------------
  it("accepts a valid proposed benefit payload", () => {
    const input = {
      name: "Global FOSS Summit 2027 Full Pass",
      description: "Sponsored 3-day pass with workshop admission",
      sku: "BEN-FOSS-2027",
      label: "Full Access Pass",
      vcPrice: 60,
      notes: "Sponsor agreement confirmed with conference organizers",
    };

    const res = ProposeFutureBenefitSchema.safeParse(input);
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.name, "Global FOSS Summit 2027 Full Pass");
      assert.equal(res.data.sku, "BEN-FOSS-2027");
      assert.equal(res.data.vcPrice, 60);
    }
  });

  it("rejects benefit proposal with empty name", () => {
    const res = ProposeFutureBenefitSchema.safeParse({
      name: "   ",
      sku: "BEN-PASS-01",
      label: "Pass",
      vcPrice: 50,
    });
    assert.equal(res.success, false);
  });

  it("rejects benefit proposal with name exceeding 200 characters", () => {
    const res = ProposeFutureBenefitSchema.safeParse({
      name: "A".repeat(201),
      sku: "BEN-PASS-01",
      label: "Pass",
      vcPrice: 50,
    });
    assert.equal(res.success, false);
  });

  it("rejects benefit proposal with invalid SKU characters", () => {
    const res = ProposeFutureBenefitSchema.safeParse({
      name: "Valid Name",
      sku: "BEN PASS WITH SPACES",
      label: "Pass",
      vcPrice: 50,
    });
    assert.equal(res.success, false);
  });

  it("rejects benefit proposal with non-positive or zero VC price", () => {
    const zeroPrice = ProposeFutureBenefitSchema.safeParse({
      name: "Free Pass Attempt",
      sku: "BEN-FREE",
      label: "Pass",
      vcPrice: 0,
    });
    assert.equal(zeroPrice.success, false);

    const negativePrice = ProposeFutureBenefitSchema.safeParse({
      name: "Negative Pass Attempt",
      sku: "BEN-NEG",
      label: "Pass",
      vcPrice: -10,
    });
    assert.equal(negativePrice.success, false);
  });

  // ---------------------------------------------------------------------------
  // Confirm Benefit Schema
  // ---------------------------------------------------------------------------
  it("accepts valid provider confirmation payload", () => {
    const input = {
      itemId: "41000000-0000-0000-0000-000000000001",
      variantId: "42000000-0000-0000-0000-000000000001",
      allotmentQty: 10,
      notes: "Organizer signed contract with 10 attendee codes provided",
    };

    const res = ConfirmFutureBenefitSchema.safeParse(input);
    assert.equal(res.success, true);
    if (res.success) {
      assert.equal(res.data.allotmentQty, 10);
    }
  });

  it("rejects provider confirmation with non-UUID itemId or variantId", () => {
    const res = ConfirmFutureBenefitSchema.safeParse({
      itemId: "not-a-uuid",
      variantId: "42000000-0000-0000-0000-000000000001",
      allotmentQty: 5,
      notes: "Valid notes",
    });
    assert.equal(res.success, false);
  });

  it("rejects provider confirmation with zero or negative allotment", () => {
    const res = ConfirmFutureBenefitSchema.safeParse({
      itemId: "41000000-0000-0000-0000-000000000001",
      variantId: "42000000-0000-0000-0000-000000000001",
      allotmentQty: 0,
      notes: "Zero allotment attempt",
    });
    assert.equal(res.success, false);
  });

  it("rejects provider confirmation with brief or empty verification notes", () => {
    const res = ConfirmFutureBenefitSchema.safeParse({
      itemId: "41000000-0000-0000-0000-000000000001",
      variantId: "42000000-0000-0000-0000-000000000001",
      allotmentQty: 5,
      notes: "ok", // < 3 chars
    });
    assert.equal(res.success, false);
  });

  // ---------------------------------------------------------------------------
  // Publish Benefit Schema
  // ---------------------------------------------------------------------------
  const expectedOptions = {
    "42000000-0000-4000-8000-000000000001": {
      sku: "PASS",
      label: "Full pass",
      vc_price: 50,
      available_qty: 2,
    },
  };
  it("accepts valid publish offer payload", () => {
    const res = PublishFutureBenefitSchema.safeParse({
      itemId: "41000000-0000-0000-0000-000000000001",
      offerTermsId: "40000000-0000-0000-0000-000000000001",
      expectedOptions,
    });
    assert.equal(res.success, true);
  });

  it("rejects publish offer payload with invalid UUID", () => {
    const res = PublishFutureBenefitSchema.safeParse({
      itemId: "41000000-0000-0000-0000-000000000001",
      offerTermsId: "invalid-terms-uuid",
      expectedOptions,
    });
    assert.equal(res.success, false);
  });

  // ---------------------------------------------------------------------------
  // Reserve Benefit Schema
  // ---------------------------------------------------------------------------
  const reviewedBenefit = {
    variantId: "42000000-0000-4000-8000-000000000001",
    requestId: "42000000-0000-4000-8000-000000000002",
    acceptedTerms: true,
    expectedSnapshot: {
      item: "Conference pass",
      variant: "Full pass",
      vc_price: 60,
      terms_version: 2,
      hold_duration: "1 day",
      collection_window: "Collection desk",
      cancellation_terms: "Release before collection",
      exchange_rules: "Explicit member agreement required",
    },
  };

  it("accepts an exact benefit snapshot and idempotency key", () => {
    assert.equal(ReserveBenefitSchema.safeParse(reviewedBenefit).success, true);
  });

  it("rejects legacy unchecked benefit requests", () => {
    assert.equal(
      ReserveBenefitSchema.safeParse({
        variantId: reviewedBenefit.variantId,
        requestId: "req-sess-2027-pass-001",
      }).success,
      false,
    );
  });

  it("requires explicit consent and complete terms", () => {
    assert.equal(
      ReserveBenefitSchema.safeParse({
        ...reviewedBenefit,
        acceptedTerms: false,
      }).success,
      false,
    );
    assert.equal(
      ReserveBenefitSchema.safeParse({
        ...reviewedBenefit,
        expectedSnapshot: {
          ...reviewedBenefit.expectedSnapshot,
          cancellation_terms: "",
        },
      }).success,
      false,
    );
  });

  // ---------------------------------------------------------------------------
  // Provider Failure Refund Schema
  // ---------------------------------------------------------------------------
  it("accepts valid provider failure explanation", () => {
    const res = ProviderFailureRefundSchema.safeParse({
      expectedStatus: "fulfilled",
      reservationId: "50000000-0000-0000-0000-000000000001",
      reason:
        "Conference organizers officially cancelled event; registration code revoked",
    });
    assert.equal(res.success, true);
  });

  it("rejects provider failure without substantive reason (< 5 chars)", () => {
    const res = ProviderFailureRefundSchema.safeParse({
      expectedStatus: "fulfilled",
      reservationId: "50000000-0000-0000-0000-000000000001",
      reason: "fail",
    });
    assert.equal(res.success, false);
  });
});
