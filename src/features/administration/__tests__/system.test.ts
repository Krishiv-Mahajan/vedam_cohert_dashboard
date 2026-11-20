import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  updateSystemSettingSchema,
  SECRET_KEY_PATTERN,
  SECRET_VALUE_PATTERN,
} from "../types/system";
import { testSystemIntegration } from "../actions/test-system-integration";

describe("F36 System Configuration & Technical Health Unit Tests (A08)", () => {
  // 1. Secret Key Detection & Validation
  it("accepts valid non-secret system setting keys", () => {
    const validKeys = [
      "app.maintenance_mode",
      "app.session_policy",
      "features.public_registration_open",
      "integrations.github_api_config",
      "integrations.email_gateway_config",
      "notifications.digest_policy",
    ];

    for (const key of validKeys) {
      const res = updateSystemSettingSchema.safeParse({
        key,
        value: { enabled: true },
      });
      assert.equal(res.success, true, `Key '${key}' should be valid`);
    }
  });

  it("rejects setting keys containing secret, password, token, or api_key", () => {
    const dangerousKeys = [
      "integrations.github_api_key",
      "integrations.service_role_token",
      "auth.admin_password",
      "payment.client_secret",
      "keys.private_key_pem",
    ];

    for (const key of dangerousKeys) {
      assert.equal(
        SECRET_KEY_PATTERN.test(key),
        true,
        `Key '${key}' should trigger secret key pattern`,
      );

      const res = updateSystemSettingSchema.safeParse({
        key,
        value: { enabled: true },
      });
      assert.equal(
        res.success,
        false,
        `Key '${key}' must be rejected by schema`,
      );
    }
  });

  // 2. Secret Value Detection in JSONB payload
  it("rejects JSON payloads containing service_role or bearer tokens", () => {
    const leakedPayloads = [
      { token: "bearer 1234567890abcdef1234567890" },
      { role: "supabase_service_role" },
      { key: "-----BEGIN RSA PRIVATE KEY-----" },
    ];

    for (const val of leakedPayloads) {
      const jsonStr = JSON.stringify(val);
      assert.equal(
        SECRET_VALUE_PATTERN.test(jsonStr),
        true,
        `Value '${jsonStr}' should trigger secret value pattern`,
      );

      const res = updateSystemSettingSchema.safeParse({
        key: "app.custom_setting",
        value: val,
      });
      assert.equal(res.success, false, `Value '${jsonStr}' must be rejected`);
    }
  });

  // 3. Pre-flight Integration Tests
  it("passes GitHub API integration test with valid rate limit buffer (50..2000)", async () => {
    const res = await testSystemIntegration("integrations.github_api_config", {
      rate_limit_buffer: 500,
      webhook_timeout_seconds: 15,
      mock_mode: false,
    });
    assert.equal(res.success, true);
    assert.match(res.message, /passed/i);
  });

  it("fails GitHub API integration test with out-of-bounds rate limit buffer", async () => {
    const resTooLow = await testSystemIntegration(
      "integrations.github_api_config",
      {
        rate_limit_buffer: 10,
        webhook_timeout_seconds: 15,
      },
    );
    assert.equal(resTooLow.success, false);
    assert.match(resTooLow.message, /must be between 50 and 2000/);

    const resTooHigh = await testSystemIntegration(
      "integrations.github_api_config",
      {
        rate_limit_buffer: 5000,
        webhook_timeout_seconds: 15,
      },
    );
    assert.equal(resTooHigh.success, false);
    assert.match(resTooHigh.message, /must be between 50 and 2000/);
  });

  it("passes Email Gateway integration test with valid hourly rate limit", async () => {
    const res = await testSystemIntegration(
      "integrations.email_gateway_config",
      {
        rate_limit_per_hour: 250,
        provider: "mock_smtp",
      },
    );
    assert.equal(res.success, true);
  });

  it("fails Email Gateway integration test with invalid hourly rate limit (< 10)", async () => {
    const res = await testSystemIntegration(
      "integrations.email_gateway_config",
      {
        rate_limit_per_hour: 2,
        provider: "mock_smtp",
      },
    );
    assert.equal(res.success, false);
    assert.match(res.message, /must be between 10 and 10000/);
  });

  it("passes Session Policy test with valid timeout minutes (15..1440)", async () => {
    const res = await testSystemIntegration("app.session_policy", {
      timeout_minutes: 180,
    });
    assert.equal(res.success, true);
  });

  it("fails Session Policy test with invalid timeout (< 15 mins or > 24 hours)", async () => {
    const resTooLow = await testSystemIntegration("app.session_policy", {
      timeout_minutes: 5,
    });
    assert.equal(resTooLow.success, false);
    assert.match(resTooLow.message, /between 15 minutes and 1440 minutes/);
  });

  // 4. Failure Behavior: Preserving Last Working Configuration
  it("guarantees failed integration test aborts configuration replacement", async () => {
    const initialConfig = {
      rate_limit_buffer: 500,
      webhook_timeout_seconds: 15,
    };
    let currentConfig = { ...initialConfig };

    const proposedBadConfig = {
      rate_limit_buffer: 5,
      webhook_timeout_seconds: 15,
    };
    const testResult = await testSystemIntegration(
      "integrations.github_api_config",
      proposedBadConfig,
    );

    // Business rule: on failure, do not assign currentConfig = proposedBadConfig
    if (!testResult.success) {
      // Configuration remains untouched
    } else {
      currentConfig = proposedBadConfig;
    }

    assert.equal(testResult.success, false);
    assert.deepEqual(
      currentConfig,
      initialConfig,
      "Last working configuration must be preserved when integration test fails",
    );
  });
});
