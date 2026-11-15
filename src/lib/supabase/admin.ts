import "server-only";

import { createClient } from "@supabase/supabase-js";

import { getSupabaseEnv, requireEnv } from "@/config/env";
import type { Database } from "@/types/database";

// Uses the service role key, which bypasses Row Level Security.
// Only call this from trusted server code (Route Handlers, Server Actions).
export function createAdminClient() {
  const { url } = getSupabaseEnv();
  const serviceRoleKey = requireEnv(
    "SUPABASE_SERVICE_ROLE_KEY",
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );

  return createClient<Database>(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
