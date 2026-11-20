import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { FutureBenefitItem, BenefitVariantItem } from "../types/benefits";

describe("F37 Future Benefits UI Logic Unit Tests", () => {
  const mockVariant: BenefitVariantItem = {
    id: "42000000-0000-0000-0000-000000000001",
    itemId: "41000000-0000-0000-0000-000000000001",
    sku: "BEN-CONF-01",
    label: "General Pass",
    vcPrice: 50,
    status: "published",
    receivedQty: 10,
    reservedQty: 3,
    fulfilledQty: 2,
    quarantinedQty: 0,
    availableQty: 5,
    createdAt: new Date().toISOString(),
  };

  const mockBenefit: FutureBenefitItem = {
    id: "41000000-0000-0000-0000-000000000001",
    name: "Open Source Summit Pass",
    description: "Annual summit 3-day pass",
    kind: "benefit",
    status: "published",
    offerTermsId: "40000000-0000-0000-0000-000000000001",
    terms: {
      id: "40000000-0000-0000-0000-000000000001",
      versionNumber: 1,
      status: "approved",
      holdDuration: "7 days",
      collectionWindow: "48 hours digital key",
      cancellationTerms: "Full refund on provider cancellation",
      exchangeRules: "Non-transferable",
      draftedByName: "Staff Member",
      approvedByName: "Finance Lead",
      approvedAt: new Date().toISOString(),
    },
    providerConfirmedBy: "00000000-0000-0000-0000-0000000000c4",
    providerConfirmedByName: "Partnerships Custodian",
    providerConfirmedAt: new Date().toISOString(),
    createdBy: "00000000-0000-0000-0000-0000000000c4",
    createdByName: "Partnerships Custodian",
    createdAt: new Date().toISOString(),
    variants: [mockVariant],
  };

  it("calculates available seats correctly from variant counters", () => {
    const calculatedAvailable =
      mockVariant.receivedQty -
      mockVariant.reservedQty -
      mockVariant.fulfilledQty -
      mockVariant.quarantinedQty;

    assert.equal(calculatedAvailable, 5);
    assert.equal(calculatedAvailable, mockVariant.availableQty);
  });

  it("detects sold-out state when available quantity reaches 0", () => {
    const soldOutVariant: BenefitVariantItem = {
      ...mockVariant,
      reservedQty: 8,
      availableQty: 0,
    };

    const isSoldOut = soldOutVariant.availableQty <= 0;
    assert.equal(isSoldOut, true);
  });

  it("verifies affordability against member available VC", () => {
    const memberAvailableVc = 40;
    const canAfford =
      mockVariant.vcPrice !== null && memberAvailableVc >= mockVariant.vcPrice;

    assert.equal(canAfford, false);

    const richerMemberVc = 100;
    const canAffordRicher =
      mockVariant.vcPrice !== null && richerMemberVc >= mockVariant.vcPrice;

    assert.equal(canAffordRicher, true);
  });

  it("filters published benefits by search query matching name or description", () => {
    const list: FutureBenefitItem[] = [
      mockBenefit,
      {
        ...mockBenefit,
        id: "41000000-0000-0000-0000-000000000002",
        name: "Kubernetes Cloud Workshop",
        description: "Hands-on container orchestration masterclass",
      },
    ];

    const matchName = list.filter((b) =>
      b.name.toLowerCase().includes("summit"),
    );
    assert.equal(matchName.length, 1);
    assert.equal(matchName[0].id, mockBenefit.id);

    const matchDesc = list.filter((b) =>
      b.description?.toLowerCase().includes("container"),
    );
    assert.equal(matchDesc.length, 1);
    assert.equal(matchDesc[0].name, "Kubernetes Cloud Workshop");
  });

  it("validates provider rights confirmed badge condition", () => {
    assert.notEqual(mockBenefit.providerConfirmedBy, null);
    assert.notEqual(mockBenefit.providerConfirmedAt, null);

    const unconfirmedBenefit: FutureBenefitItem = {
      ...mockBenefit,
      providerConfirmedBy: null,
      providerConfirmedAt: null,
      status: "proposed",
    };

    assert.equal(unconfirmedBenefit.providerConfirmedBy, null);
    assert.equal(unconfirmedBenefit.status, "proposed");
  });
});
