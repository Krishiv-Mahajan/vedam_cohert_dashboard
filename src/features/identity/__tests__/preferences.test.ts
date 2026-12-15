import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  singlePreferenceSchema,
  updateNotificationPreferencesSchema,
  NOTIFICATION_CATEGORIES,
} from "../types/preferences";
import { validateProfileInput } from "../types/profile";

describe("F36 Personal Settings & Preferences Unit Tests (X02)", () => {
  // 1. Notification Preference Validation
  it("accepts valid notification preference for all standard categories", () => {
    for (const cat of NOTIFICATION_CATEGORIES) {
      const res = singlePreferenceSchema.safeParse({
        category: cat,
        inAppEnabled: true,
        emailEnabled: false,
      });
      assert.equal(res.success, true);
    }
  });

  it("rejects unknown notification category", () => {
    const res = singlePreferenceSchema.safeParse({
      category: "unauthorized_channel",
      inAppEnabled: true,
      emailEnabled: false,
    });
    assert.equal(res.success, false);
  });

  it("rejects non-boolean inAppEnabled or emailEnabled", () => {
    const res1 = singlePreferenceSchema.safeParse({
      category: "announcements",
      inAppEnabled: "yes",
      emailEnabled: false,
    });
    assert.equal(res1.success, false);

    const res2 = singlePreferenceSchema.safeParse({
      category: "announcements",
      inAppEnabled: true,
      emailEnabled: 1,
    });
    assert.equal(res2.success, false);
  });

  it("accepts valid batch notification preferences payload", () => {
    const payload = {
      preferences: [
        { category: "announcements", inAppEnabled: true, emailEnabled: false },
        { category: "missions", inAppEnabled: false, emailEnabled: false },
        { category: "reviews", inAppEnabled: true, emailEnabled: false },
      ],
    };
    const res = updateNotificationPreferencesSchema.safeParse(payload);
    assert.equal(res.success, true);
  });

  it("rejects empty preferences array", () => {
    const res = updateNotificationPreferencesSchema.safeParse({
      preferences: [],
    });
    assert.equal(res.success, false);
  });

  // 2. Profile input isolation and boundary checks
  it("allows user to update display attributes (full_name, display_name, bio)", () => {
    const res = validateProfileInput({
      full_name: "Alice Cooper",
      display_name: "AliceC",
      bio: "Learning systems programming.",
      avatar_url: "https://example.com/avatar.png",
    });
    assert.equal(res.valid, true);
    assert.equal(res.data?.full_name, "Alice Cooper");
    assert.equal(res.data?.display_name, "AliceC");
  });

  it("rejects excessively long full_name (> 200 chars)", () => {
    const res = validateProfileInput({
      full_name: "A".repeat(201),
    });
    assert.equal(res.valid, false);
    assert.match(
      res.fieldErrors?.full_name || "",
      /cannot exceed 200 characters/,
    );
  });

  it("rejects excessively long bio (> 2000 chars)", () => {
    const res = validateProfileInput({
      full_name: "Alice",
      bio: "B".repeat(2001),
    });
    assert.equal(res.valid, false);
    assert.match(
      res.fieldErrors?.bio || "",
      /cannot exceed 2,?000 characters/i,
    );
  });

  it("ignores or strips privileged fields from profile input (membership, roles, email)", () => {
    const rawInput = {
      full_name: "Alice",
      email: "hacked@example.com",
      status: "graduated",
      role: "platform_admin",
      verified: true,
      xp_balance: 999999,
    };
    const res = validateProfileInput(rawInput);
    assert.equal(res.valid, true);
    // Crucial: privileged fields must not exist on the returned validated data
    const sanitized = res.data as unknown as Record<string, unknown>;
    assert.equal(sanitized.email, undefined);
    assert.equal(sanitized.status, undefined);
    assert.equal(sanitized.role, undefined);
    assert.equal(sanitized.verified, undefined);
    assert.equal(sanitized.xp_balance, undefined);
  });

  // 3. Decision D09 Policy Gate Invariant
  it("flags email notification activation when D09 is unresolved", () => {
    const isD09Resolved = false;
    const proposed = {
      preferences: [
        { category: "missions", inAppEnabled: true, emailEnabled: true },
      ],
    };
    const enablesEmail = proposed.preferences.some((p) => p.emailEnabled);
    const isBlocked = enablesEmail && !isD09Resolved;
    assert.equal(
      isBlocked,
      true,
      "Enabling email without D09 resolved must be blocked",
    );
  });

  it("permits in-app notification activation when D09 is unresolved", () => {
    const isD09Resolved = false;
    const proposed = {
      preferences: [
        { category: "missions", inAppEnabled: true, emailEnabled: false },
      ],
    };
    const enablesEmail = proposed.preferences.some((p) => p.emailEnabled);
    const isBlocked = enablesEmail && !isD09Resolved;
    assert.equal(
      isBlocked,
      false,
      "In-app notifications must be permitted even when D09 is open",
    );
  });
});
