"use server";

import { createClient } from "@/lib/supabase/server";
import { getUserAuthorization } from "@/features/identity/queries/get-user-authorization";
import { canAccessSystemAdmin } from "../utils/admin-authorization";
import { inspectSystemConfiguration } from "../utils/system-configuration";
import type { IntegrationTestResult } from "../types/system";

export async function testSystemIntegration(
  key: string,
  proposedValue: unknown,
): Promise<IntegrationTestResult> {
  const denied = (message: string): IntegrationTestResult => ({
    success: false,
    targetKey: key,
    testedAt: new Date().toISOString(),
    message,
  });
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.getClaims();
    if (error || !data?.claims.sub)
      return denied(
        "Authentication required to run configuration diagnostics.",
      );
    const auth = await getUserAuthorization(supabase, data.claims.sub);
    if (!canAccessSystemAdmin(auth))
      return denied("You are not authorized to run configuration diagnostics.");
    return inspectSystemConfiguration(key, proposedValue);
  } catch {
    return denied(
      "Configuration diagnostics could not be authorized. Try again.",
    );
  }
}
