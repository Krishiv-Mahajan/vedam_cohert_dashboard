import { z } from "zod";

export interface SystemSettingItem {
  key: string;
  value: Record<string, unknown> | unknown;
  description: string | null;
  updatedBy: string | null;
  updatedByName?: string | null;
  updatedAt: string;
  revisionCount?: number;
}

export interface SystemSettingRevisionItem {
  id: string;
  settingKey: string;
  previousValue: unknown | null;
  newValue: unknown;
  changedBy: string | null;
  changedByName?: string | null;
  createdAt: string;
}

export interface SystemHealthReport {
  isDatabaseConnected: boolean;
  databaseLatencyMs: number;
  isAuthHealthy: boolean;
  storageBucketsStatus: "healthy" | "degraded" | "unavailable";
  governanceStatus: {
    totalDecisions: number;
    resolvedCount: number;
    openCount: number;
  };
  timestamp: string;
}

export interface IntegrationTestResult {
  success: boolean;
  targetKey: string;
  message: string;
  testedAt: string;
  latencyMs?: number;
  diagnostics?: Record<string, unknown>;
}

// Secret detection pattern - keys or values with these words are forbidden
export const SECRET_KEY_PATTERN =
  /(secret|password|token|private_key|service_role|api_key)/i;
export const SECRET_VALUE_PATTERN =
  /(service_role|bearer\s+[a-z0-9_-]{20,}|BEGIN (RSA|OPENSSH|EC) PRIVATE KEY)/i;

/**
 * Validates system setting key and jsonb value against schema & security constraints.
 */
export const updateSystemSettingSchema = z.object({
  key: z
    .string()
    .min(3)
    .max(100)
    .regex(
      /^[a-z][a-z0-9_.]{2,100}$/,
      "Key must be lowercase alphanumeric with dots/underscores.",
    )
    .refine((val) => !SECRET_KEY_PATTERN.test(val), {
      message:
        "Security violation: setting key cannot contain secret, token, or api_key.",
    }),
  value: z.record(z.string(), z.unknown()).refine(
    (val) => {
      const jsonStr = JSON.stringify(val);
      return !SECRET_VALUE_PATTERN.test(jsonStr);
    },
    {
      message:
        "Security violation: secret credentials or private keys cannot be stored in system settings.",
    },
  ),
  description: z.string().max(500).optional().nullable(),
  runTestBeforeSave: z.boolean().default(false),
});

export type UpdateSystemSettingInput = z.infer<
  typeof updateSystemSettingSchema
>;
