import { z } from "zod";
import {
  updateSystemSettingSchema,
  type IntegrationTestResult,
} from "../types/system";

const configurationSchemas = {
  "integrations.github_api_config": z.strictObject({
    rate_limit_buffer: z.number().int().min(50).max(2000),
    webhook_timeout_seconds: z.number().int().min(5).max(60),
    mock_mode: z.boolean().optional(),
  }),
  "integrations.email_gateway_config": z.strictObject({
    rate_limit_per_hour: z.number().int().min(10).max(10000),
    provider: z.string().min(1).max(100).optional(),
    d09_gate_enforced: z.literal(true).optional(),
  }),
  "app.session_policy": z.strictObject({
    timeout_minutes: z.number().int().min(15).max(1440),
    max_concurrent_sessions: z.number().int().positive().optional(),
    require_mfa_for_staff: z.boolean().optional(),
  }),
};

export function validateSystemConfiguration(
  key: string,
  value: unknown,
): { success: boolean; message: string } {
  const generic = updateSystemSettingSchema.safeParse({ key, value });
  if (!generic.success) {
    return {
      success: false,
      message: "Configuration failed security or schema validation.",
    };
  }
  const schema = Object.hasOwn(configurationSchemas, key)
    ? configurationSchemas[key as keyof typeof configurationSchemas]
    : undefined;
  if (schema && !schema.safeParse(value).success) {
    return {
      success: false,
      message: "Configuration fields or numeric limits are invalid.",
    };
  }
  return { success: true, message: "Configuration schema is valid." };
}

/** Pure schema diagnostics; this makes no claim about external service reachability. */
export function inspectSystemConfiguration(
  key: string,
  value: unknown,
): IntegrationTestResult {
  const testedAt = new Date().toISOString();
  const validation = validateSystemConfiguration(key, value);
  if (!validation.success) return { ...validation, targetKey: key, testedAt };
  if (!Object.hasOwn(configurationSchemas, key)) {
    return {
      success: false,
      targetKey: key,
      testedAt,
      message: "No configuration diagnostic is available for this setting.",
    };
  }
  return {
    success: true,
    targetKey: key,
    testedAt,
    message:
      "Configuration validation passed. External service connectivity was not tested.",
    diagnostics: { status: "schema_valid", connectivityTested: false },
  };
}
