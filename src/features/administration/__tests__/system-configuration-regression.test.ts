import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  inspectSystemConfiguration,
  validateSystemConfiguration,
} from "../utils/system-configuration";
import { testSystemIntegration } from "../actions/test-system-integration";

describe("Configuration authorization and truthful validation", () => {
  it("fails closed outside an authorized request", async () => {
    const result = await testSystemIntegration(
      "integrations.github_api_config",
      { rate_limit_buffer: 500, webhook_timeout_seconds: 15 },
    );
    assert.equal(result.success, false);
  });
  it("does not claim external connectivity or unknown diagnostics", () => {
    assert.equal(
      inspectSystemConfiguration("unrecognized.config", { enabled: true })
        .success,
      false,
    );
    const result = inspectSystemConfiguration(
      "integrations.github_api_config",
      { rate_limit_buffer: 500, webhook_timeout_seconds: 15 },
    );
    assert.equal(result.success, true);
    assert.equal(result.diagnostics?.connectivityTested, false);
  });
  it("rejects secrets nested in objects and arrays", () => {
    for (const value of [
      { nested: { password: "hidden" } },
      { list: [{ access_token: "hidden" }] },
    ]) {
      assert.equal(
        validateSystemConfiguration("app.custom_setting", value).success,
        false,
      );
    }
  });
  it("requires finite integer values and rejects unknown fields and disabled policy gates", () => {
    for (const rate_limit_buffer of ["500", true, null, Infinity, 500.5, 0]) {
      assert.equal(
        validateSystemConfiguration("integrations.github_api_config", {
          rate_limit_buffer,
          webhook_timeout_seconds: 15,
        }).success,
        false,
      );
    }
    assert.equal(
      validateSystemConfiguration("integrations.github_api_config", {
        rate_limit_buffer: 500,
        webhook_timeout_seconds: 15,
        unrecognized: true,
      }).success,
      false,
    );
    assert.equal(
      validateSystemConfiguration("integrations.email_gateway_config", {
        rate_limit_per_hour: 100,
        d09_gate_enforced: false,
      }).success,
      false,
    );
  });
});
