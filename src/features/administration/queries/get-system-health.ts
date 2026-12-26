import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserAuthorization } from "@/features/identity";
import { canAccessSystemAdmin } from "../utils/admin-authorization";
import type { SystemHealthReport } from "../types/system";

/**
 * Performs a live health check across database, authentication, storage, and policy governance.
 */
export async function getSystemHealth(): Promise<SystemHealthReport> {
  const startTime = Date.now();
  let isDatabaseConnected = false;
  let databaseLatencyMs = 0;
  let isAuthHealthy = false;
  let storageBucketsStatus: "healthy" | "degraded" | "unavailable" =
    "unavailable";

  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      isDatabaseConnected: false,
      databaseLatencyMs: 0,
      isAuthHealthy: false,
      storageBucketsStatus: "unavailable",
      governanceStatus: {
        totalDecisions: null,
        resolvedCount: null,
        openCount: null,
      },
      timestamp: new Date().toISOString(),
    };
  }

  const authResult = await getUserAuthorization(supabase, user.id);
  if (!canAccessSystemAdmin(authResult)) {
    return {
      isDatabaseConnected: false,
      databaseLatencyMs: 0,
      isAuthHealthy: false,
      storageBucketsStatus: "unavailable",
      governanceStatus: {
        totalDecisions: null,
        resolvedCount: null,
        openCount: null,
      },
      timestamp: new Date().toISOString(),
    };
  }

  // 1. Check database connectivity & latency
  try {
    const { count, error: dbError } = await supabase
      .from("policy_decisions")
      .select("*", { count: "exact", head: true });

    if (!dbError && count !== null) {
      isDatabaseConnected = true;
      databaseLatencyMs = Date.now() - startTime;
    }
  } catch (err) {
    console.error("[HEALTH_CHECK_DB_ERROR]", err);
    isDatabaseConnected = false;
  }

  // 2. Check Auth service reachability
  try {
    const { data, error: authError } = await supabase.auth.getUser();
    isAuthHealthy = !authError && !!data.user;
  } catch (err) {
    console.error("[HEALTH_CHECK_AUTH_ERROR]", err);
    isAuthHealthy = false;
  }

  // 3. Check Storage buckets (requires service role to list private buckets under storage.buckets RLS;
  // falls back to probing the public avatars bucket when SUPABASE_SERVICE_ROLE_KEY is absent)
  try {
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const adminClient = createAdminClient();
      const { data: buckets, error: storageError } =
        await adminClient.storage.listBuckets();
      if (storageError) {
        storageBucketsStatus = "degraded";
      } else if (buckets && buckets.length > 0) {
        storageBucketsStatus = "healthy";
      }
    } else {
      const { data: buckets, error: storageError } =
        await supabase.storage.listBuckets();
      if (!storageError && buckets && buckets.length > 0) {
        storageBucketsStatus = "healthy";
      } else {
        const { error: probeError } = await supabase.storage
          .from("avatars")
          .list("", { limit: 1 });
        storageBucketsStatus = probeError ? "degraded" : "healthy";
      }
    }
  } catch {
    storageBucketsStatus = "unavailable";
  }

  // 4. Check Governance decisions D01-D12
  let totalDecisions: number | null = null;
  let resolvedCount: number | null = null;
  let openCount: number | null = null;

  try {
    const { data: decisions } = await supabase
      .from("policy_decisions")
      .select("code, status");

    if (decisions) {
      totalDecisions = decisions.length;
      resolvedCount = decisions.filter((d) => d.status === "resolved").length;
      openCount = decisions.filter((d) => d.status !== "resolved").length;
    }
  } catch (err) {
    console.error("[HEALTH_CHECK_GOVERNANCE_ERROR]", err);
  }

  return {
    isDatabaseConnected,
    databaseLatencyMs,
    isAuthHealthy,
    storageBucketsStatus,
    governanceStatus: {
      totalDecisions,
      resolvedCount,
      openCount,
    },
    timestamp: new Date().toISOString(),
  };
}
